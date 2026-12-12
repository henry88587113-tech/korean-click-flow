import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";
import {
  validateTextbookCommentContent,
  toCommentDto,
  loadCommentAuthors,
} from "../../shared/textbookComments.ts";

/**
 * 교재 댓글 작성(Backend 권위).
 * - 로그인 사용자만 가능(게스트 401).
 * - owner_user_id는 항상 auth.me() 사용자로 고정(클라이언트가 임의 지정할 수 없음).
 * - 내용 검증: 공백 제거 후 1~500자(빈 댓글·공백만·500자 초과 거부).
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
    const invalid = validateTextbookCommentContent(String(body?.content || ""));
    if (invalid) {
      return Response.json({ ok: false, error: invalid }, { status: 400 });
    }

    const service = base44.asServiceRole;
    const textbook = await service.entities.Textbook.get(textbookId);
    if (!textbook || !textbook.is_published) {
      return Response.json({ ok: false, error: "not_found" }, { status: 404 });
    }

    const now = new Date().toISOString();
    const created = await service.entities.TextbookComment.create({
      textbook_id: textbookId,
      owner_user_id: String(user.id),
      content: String(body.content).trim(),
      created_at: now,
      updated_at: now,
    });

    const authors = await loadCommentAuthors(service, [created]);
    const commentCount = await service.entities.TextbookComment.count({ textbook_id: textbookId });

    return Response.json({
      ok: true,
      item: toCommentDto(created, authors),
      comment_count: commentCount,
    });
  } catch (error) {
    return Response.json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      { status: 500 }
    );
  }
}