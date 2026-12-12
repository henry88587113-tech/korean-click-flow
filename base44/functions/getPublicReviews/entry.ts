import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import { REVIEW_PAGE_SIZE } from "../../shared/reviewContract.ts";

const json = (d: unknown, s = 200) => Response.json(d, { status: s });

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    const filter: Record<string, unknown> = { status: "published" };
    if (body.review_scope) filter.review_scope = String(body.review_scope);
    if (body.game_type) filter.game_type = String(body.game_type);
    if (body.rating) filter.rating = Number(body.rating);

    const page = Math.max(1, Number(body.page || 1));
    const limit = Math.min(50, Math.max(1, Number(body.limit || REVIEW_PAGE_SIZE)));
    const skip = (page - 1) * limit;

    let sortField = "-created_date";
    if (body.sort === "rating_high") sortField = "-rating";
    else if (body.sort === "rating_low") sortField = "rating";
    else if (body.sort === "helpful") sortField = "-helpful_count";

    // featured 우선 정렬을 위해 is_featured=true 먼저 조회
    let reviews = await base44.asServiceRole.entities.Review.filter(
      filter, sortField, 500, 0,
      ["id", "owner_user_id", "review_scope", "game_type", "rating", "title", "content",
       "country_code", "level_code", "is_featured", "helpful_count", "created_date", "updated_date", "published_at"]
    );
    reviews = Array.isArray(reviews) ? reviews : [];

    // 닉네임 맵
    const profiles = await base44.asServiceRole.entities.UserProfile.list(500);
    const profileMap = new Map<string, any>();
    for (const p of Array.isArray(profiles) ? profiles : []) {
      if (p.created_by_id && !profileMap.has(p.created_by_id)) profileMap.set(p.created_by_id, p);
    }

    // 검색
    if (body.search) {
      const q = String(body.search).toLowerCase();
      reviews = reviews.filter((r: any) =>
        (r.title || "").toLowerCase().includes(q) || r.content.toLowerCase().includes(q)
      );
    }

    // featured 우선
    if (body.sort === "featured" || !body.sort) {
      reviews.sort((a: any, b: any) => {
        if (a.is_featured !== b.is_featured) return b.is_featured ? 1 : -1;
        return new Date(b.created_date).getTime() - new Date(a.created_date).getTime();
      });
    }

    const total = reviews.length;
    const paged = reviews.slice(skip, skip + limit);

    // 공개 응답에는 소유자 식별자를 노출하지 않는다.
    // 로그인 사용자의 "내 후기" 판정만 서버에서 계산해 is_mine으로 전달한다.
    let viewerId: string | null = null;
    try {
      const me = await base44.auth.me();
      viewerId = me?.id || null;
    } catch {
      viewerId = null;
    }

    const items = paged.map((r: any) => {
      const profile = profileMap.get(r.owner_user_id);
      return {
        id: r.id,
        review_scope: r.review_scope,
        game_type: r.game_type || "",
        rating: r.rating,
        title: r.title || "",
        content: r.content,
        is_mine: !!viewerId && r.owner_user_id === viewerId,
        nickname: profile?.nickname || "학습자",
        country_code: r.country_code || "",
        level_code: r.level_code || "",
        is_featured: r.is_featured || false,
        helpful_count: r.helpful_count || 0,
        created_date: r.created_date,
        published_at: r.published_at || null,
      };
    });

    return json({ ok: true, items, total, page, limit, has_more: skip + limit < total });
  } catch (e) {
    return json({ ok: false, error: "internal_error" }, 500);
  }
}