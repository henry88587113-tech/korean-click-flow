import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";

const json = (d: unknown, s = 200) => Response.json(d, { status: s });

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const base44 = createClientFromRequest(req);

    // published 후기만 집계 (관리자 작성 후기도 포함)
    const allReviews = await base44.asServiceRole.entities.Review.filter(
      { status: "published" },
      "-created_date", 500, 0,
      ["owner_user_id", "rating", "review_scope", "game_type", "country_code", "level_code", "created_date", "helpful_count"]
    );
    const filtered = Array.isArray(allReviews) ? allReviews : [];

    const totalCount = filtered.length;
    // 유효 rating(1~5)만 집계, Number 변환
    const validReviews = filtered.filter((r: any) => {
      const v = Number(r.rating);
      return v >= 1 && v <= 5;
    });
    const validCount = validReviews.length;
    const avgRating = validCount > 0
      ? Math.round((validReviews.reduce((s: number, r: any) => s + Number(r.rating), 0) / validCount) * 10) / 10
      : 0;

    // 별점별 분포
    const ratingDistribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const r of validReviews) {
      const v = Number(r.rating);
      ratingDistribution[v] = (ratingDistribution[v] || 0) + 1;
    }

    // 서비스/게임 분류
    const serviceReviews = validReviews.filter((r: any) => r.review_scope === "service");
    const gameReviews = validReviews.filter((r: any) => r.review_scope === "game");

    // 게임별 평균
    const gameRatingMap = new Map<string, { sum: number; count: number }>();
    for (const r of gameReviews) {
      const g = r.game_type || "unknown";
      if (!gameRatingMap.has(g)) gameRatingMap.set(g, { sum: 0, count: 0 });
      const e = gameRatingMap.get(g)!;
      e.sum += Number(r.rating);
      e.count++;
    }
    const gameRatings: Record<string, { avg: number; count: number }> = {};
    for (const [g, e] of gameRatingMap) {
      gameRatings[g] = { avg: Math.round((e.sum / e.count) * 10) / 10, count: e.count };
    }

    // 국가별 평균
    const countryRatingMap = new Map<string, { sum: number; count: number }>();
    for (const r of validReviews) {
      const c = r.country_code || "";
      if (!c) continue;
      if (!countryRatingMap.has(c)) countryRatingMap.set(c, { sum: 0, count: 0 });
      const e = countryRatingMap.get(c)!;
      e.sum += Number(r.rating);
      e.count++;
    }
    const countryRatings: Record<string, { avg: number; count: number }> = {};
    for (const [c, e] of countryRatingMap) {
      countryRatings[c] = { avg: Math.round((e.sum / e.count) * 10) / 10, count: e.count };
    }

    // 최근 30일 후기 수
    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const recentCount = validReviews.filter((r: any) => {
      const d = r.created_date ? new Date(r.created_date).getTime() : 0;
      return d >= thirtyDaysAgo;
    }).length;

    return json({
      ok: true,
      summary: {
        avg_rating: avgRating,
        total_count: totalCount,
        service_count: serviceReviews.length,
        game_count: gameReviews.length,
        recent_30d_count: recentCount,
        rating_distribution: ratingDistribution,
        game_ratings: gameRatings,
        country_ratings: countryRatings,
      },
    });
  } catch (e) {
    return json({ ok: false, error: "internal_error" }, 500);
  }
}