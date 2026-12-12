import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";

/**
 * 교재 댓글 삭제(Backend 권위).
 * - 로그인 사용자만 가능(게스트 401).
 * - 작성자 본인 또는 admin만 삭제 가능(다른 사용자는 403).
 * - 삭제 후 남은 댓글 수를 집계해 반환.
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
    const commentId = String(body?.comment_id || "");
    if (!commentId) {
      return Response.json({ ok: false, error: "comment_id_required" }, { status: 400 });
    }

    const service = base44.asServiceRole;
    const comment = await service.entities.TextbookComment.get(commentId);
    if (!comment) {
      return Response.json({ ok: false, error: "not_found" }, { status: 404 });
    }
    const isOwner = String(comment.owner_user_id) === String(user.id);
    const isAdmin = String(user.role) === "admin";
    if (!isOwner && !isAdmin) {
      return Response.json({ ok: false, error: "forbidden" }, { status: 403 });
    }

    await service.entities.TextbookComment.delete(commentId);
    const commentCount = await service.entities.TextbookComment.count({ textbook_id: comment.textbook_id });

    return Response.json({ ok: true, comment_count: commentCount });
  } catch (error) {
    return Response.json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      { status: 500 }
    );
  }
}