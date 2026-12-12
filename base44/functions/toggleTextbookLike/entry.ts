import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";

/**
 * 교재 좋아요 toggle(Backend 권위).
 * - 로그인 사용자만 가능(게스트 401).
 * - 같은 사용자 + 같은 교재 조합은 1개만 존재: 이미 있으면 삭제(좋아요 취소), 없으면 생성.
 * - owner_user_id는 항상 auth.me() 사용자로 고정(클라이언트가 임의 지정할 수 없음).
 * - like_count는 삭제/생성 후 TextbookLike 집계로 계산해 반환(클라이언트 숫자 미신뢰).
 */
export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") {
      return Response.json({ ok: false, error: "method_not_allowed" }, { status: 405 });
    }
    const base44 = createClientFromRequest(req);
    let user: any = null;
    try {
      user = await base44.auth.me();
    } catch {
      user = null;
    }
    if (!user || !user.id) {
      return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const textbookId = String(body?.textbook_id || "");
    if (!textbookId) {
      return Response.json({ ok: false, error: "textbook_id_required" }, { status: 400 });
    }

    const service = base44.asServiceRole;
    const textbook = await service.entities.Textbook.get(textbookId);
    if (!textbook || !textbook.is_published) {
      return Response.json({ ok: false, error: "not_found" }, { status: 404 });
    }

    const ownerUserId = String(user.id);
    const existing = await service.entities.TextbookLike.filter(
      { textbook_id: textbookId, owner_user_id: ownerUserId },
      "-created_date",
      1,
      0
    );

    let liked: boolean;
    if (existing.length > 0) {
      await service.entities.TextbookLike.delete(existing[0].id);
      liked = false;
    } else {
      await service.entities.TextbookLike.create({
        textbook_id: textbookId,
        owner_user_id: ownerUserId,
        created_at: new Date().toISOString(),
      });
      liked = true;
    }

    const likeCount = await service.entities.TextbookLike.count({ textbook_id: textbookId });
    return Response.json({ ok: true, liked, like_count: likeCount });
  } catch (error) {
    return Response.json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      { status: 500 }
    );
  }
}