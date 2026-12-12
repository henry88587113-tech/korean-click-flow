import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";
import { selectRelatedTextbooks } from "../../shared/textbookCatalog.ts";

/**
 * 교재 Engagement(좋아요 수·댓글 수·내 좋아요 여부·같은 시리즈 관련 교재) 조회.
 * - 게스트 포함 누구나 조회 가능(댓글 수·관련 교재는 공개 정보).
 * - 이 함수는 조회수를 절대 증가시키지 않는다(증가 권한은 recordTextbookView만 보유).
 * - like/comment count는 항상 Backend에서 집계해 반환(클라이언트 숫자 미신뢰).
 * - 관련 교재는 카탈로그 sanitize DTO(same series, published, 현재 교재 제외, sort_order 정렬, 최대 5개).
 */
export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") {
      return Response.json({ ok: false, error: "method_not_allowed" }, { status: 405 });
    }
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const slug = String(body?.slug || "").trim();
    if (!slug) {
      return Response.json({ ok: false, error: "slug_required" }, { status: 400 });
    }

    const service = base44.asServiceRole;
    const records = await service.entities.Textbook.filter({ slug }, "-created_date", 5, 0);
    const textbook = records[0];
    if (!textbook || !textbook.is_published) {
      return Response.json({ ok: false, error: "not_found" }, { status: 404 });
    }

    const [likeCount, commentCount] = await Promise.all([
      service.entities.TextbookLike.count({ textbook_id: textbook.id }),
      service.entities.TextbookComment.count({ textbook_id: textbook.id }),
    ]);

    let user: any = null;
    try {
      user = await base44.auth.me();
    } catch {
      user = null;
    }
    let liked = false;
    if (user && user.id) {
      const mine = await service.entities.TextbookLike.filter(
        { textbook_id: textbook.id, owner_user_id: String(user.id) },
        "-created_date",
        1,
        0
      );
      liked = mine.length > 0;
    }

    let related: any[] = [];
    const seriesName = String(textbook.series_name || "").trim();
    if (seriesName) {
      const seriesRecords = await service.entities.Textbook.filter(
        { series_name: seriesName, is_published: true },
        "-created_date",
        50,
        0
      );
      related = selectRelatedTextbooks(seriesRecords, textbook.id, 5);
    }

    return Response.json({
      ok: true,
      textbook_id: textbook.id,
      like_count: likeCount,
      comment_count: commentCount,
      liked,
      related,
    });
  } catch (error) {
    return Response.json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      { status: 500 }
    );
  }
}