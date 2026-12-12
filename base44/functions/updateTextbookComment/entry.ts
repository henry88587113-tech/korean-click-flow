import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";
import {
  validateTextbookCommentContent,
  toCommentDto,
  loadCommentAuthors,
} from "../../shared/textbookComments.ts";

/**
 * 교재 댓글 수정(Backend 권위).
 * - 로그인 사용자만 가능(게스트 401).
 * - 수정은 댓글 작성자 본인만 가능(관리자도 타인 댓글 수정 불가).
 * - owner_user_id는 클라이언트가 임의 지정할 수 없음(저장 레코드의 owner 기준 판정).
 * - 내용 검증은 작성과 동일(공백 제거 후 1~500자).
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
    const invalid = validateTextbookCommentContent(String(body?.content || ""));
    if (invalid) {
      return Response.json({ ok: false, error: invalid }, { status: 400 });
    }

    const service = base44.asServiceRole;
    const comment = await service.entities.TextbookComment.get(commentId);
    if (!comment) {
      return Response.json({ ok: false, error: "not_found" }, { status: 404 });
    }
    if (String(comment.owner_user_id) !== String(user.id)) {
      return Response.json({ ok: false, error: "forbidden" }, { status: 403 });
    }

    const updated = await service.entities.TextbookComment.update(commentId, {
      content: String(body.content).trim(),
      updated_at: new Date().toISOString(),
    });

    const authors = await loadCommentAuthors(service, [updated]);
    return Response.json({ ok: true, item: toCommentDto(updated, authors) });
  } catch (error) {
    return Response.json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      { status: 500 }
    );
  }
}