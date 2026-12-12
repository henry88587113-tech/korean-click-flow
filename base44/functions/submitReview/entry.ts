import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import {
  isValidRating,
  validateReviewContent,
  validateReviewTitle,
  getReviewScope,
  hasSuspiciousContent,
} from "../../shared/reviewContract.ts";
import { filterByOwner } from "../../shared/ownerId.ts";

const json = (d: unknown, s = 200) => Response.json(d, { status: s });

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user?.id) return json({ ok: false, error: "unauthenticated" }, 401);

    const body = await req.json().catch(() => ({}));
    const scope = getReviewScope(body.review_scope);
    if (!scope) return json({ ok: false, error: "invalid_scope" }, 400);

    const rating = Number(body.rating);
    if (!isValidRating(rating)) return json({ ok: false, error: "invalid_rating" }, 400);

    const contentErr = validateReviewContent(body.content);
    if (contentErr) return json({ ok: false, error: contentErr }, 400);

    const titleErr = validateReviewTitle(body.title);
    if (titleErr) return json({ ok: false, error: titleErr }, 400);

    const content = String(body.content).trim();
    const title = body.title ? String(body.title).trim().slice(0, 80) : "";
    const gameType = scope === "game" ? String(body.game_type || "") : "";
    if (scope === "game" && !gameType) return json({ ok: false, error: "game_type_required" }, 400);

    // 자격 검증: 완료된 LearningSession 1건 이상
    // 소유자 스코프 dual-filter(legacy created_by_id + new owner_user_id).
    const mySessions = await filterByOwner(
      base44.asServiceRole.entities.LearningSession,
      user.id,
      { completion_status: "completed" },
      "-created_date", 500, 0,
      ["created_by_id", "owner_user_id", "game_types", "session_mode"]
    );
    if (mySessions.length === 0) return json({ ok: false, error: "no_learning_history" }, 403);

    // 게임 후기: 해당 게임 완료 이력 확인
    if (scope === "game") {
      const hasGame = mySessions.some((s: any) => {
        const types = Array.isArray(s.game_types) ? s.game_types : [];
        return types.includes(gameType);
      });
      if (!hasGame) return json({ ok: false, error: "game_not_played" }, 403);
    }

    // 중복 후기 방지: 같은 scope(+game_type)의 활성 후기 1개
    const existing = await base44.asServiceRole.entities.Review.filter(
      { owner_user_id: user.id, review_scope: scope, game_type: gameType },
      "-created_date", 10, 0,
      ["id", "status", "content", "rating", "title"]
    );
    const existingArr = Array.isArray(existing) ? existing : [];
    const activeReview = existingArr.find((r: any) => r.status === "pending" || r.status === "published");

    // 서버에서 snapshot 데이터 수집
    const profiles = await base44.asServiceRole.entities.UserProfile.filter(
      {}, "-created_date", 500, 0
    );
    const myProfile = (Array.isArray(profiles) ? profiles : []).find((p: any) => p.created_by_id === user.id);
    const countryCode = myProfile?.country_code || "";
    const levelCode = myProfile?.current_level || "";

    // 학습 통계 snapshot
    const learningSnapshot = JSON.stringify({
      total_sessions: mySessions.length,
      single_count: mySessions.filter((s: any) => s.session_mode !== "relay").length,
      relay_count: mySessions.filter((s: any) => s.session_mode === "relay").length,
    });

    // 스팸 의심 시 pending 유지 (자동 공개 금지)
    const suspicious = hasSuspiciousContent(content);
    const now = new Date().toISOString();

    if (activeReview) {
      // 기존 후기 수정
      const updated = await base44.asServiceRole.entities.Review.update(activeReview.id, {
        rating,
        title,
        content,
        country_code: countryCode,
        level_code: levelCode,
        learning_snapshot_json: learningSnapshot,
        status: "pending",
        moderated_at: null,
        moderated_by: null,
        moderation_note: "",
        published_at: null,
      });
      return json({ ok: true, review_id: activeReview.id, action: "updated" });
    }

    // 신규 생성
    const review = await base44.asServiceRole.entities.Review.create({
      owner_user_id: user.id,
      review_scope: scope,
      game_type: gameType,
      rating,
      title,
      content,
      country_code: countryCode,
      level_code: levelCode,
      learning_snapshot_json: learningSnapshot,
      status: "pending",
      is_featured: false,
      helpful_count: 0,
      report_count: 0,
      schema_version: 1,
    });

    return json({ ok: true, review_id: review.id, action: "created" });
  } catch (e) {
    return json({ ok: false, error: "internal_error" }, 500);
  }
}