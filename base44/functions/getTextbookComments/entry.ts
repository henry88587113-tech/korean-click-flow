import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";
import { toCommentDto, loadCommentAuthors } from "../../shared/textbookComments.ts";

/**
 * 교재 댓글 목록 조회(Backend 제공 — 게스트 포함 누구나 읽기 가능).
 * - 최신순 정렬, 10건 단위 커서 페이지네이션(전체 무제한 로딩 금지).
 * - 이 조회는 조회수를 절대 증가시키지 않는다.
 * - DTO에는 닉네임/프로필 이미지/작성일만 포함(이메일·전화번호 금지).
 */
export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") {
      return Response.json({ ok: false, error: "method_not_allowed" }, { status: 405 });
    }
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const textbookId = String(body?.textbook_id || "");
    if (!textbookId) {
      return Response.json({ ok: false, error: "textbook_id_required" }, { status: 400 });
    }
    const cursor = String(body?.cursor || "");

    const service = base44.asServiceRole;
    const page = await service.entities.TextbookComment.filter(
      { textbook_id: textbookId },
      { sort: "-created_date", limit: 10, cursor: cursor || undefined }
    );

    const authors = await loadCommentAuthors(service, page.items || []);
    const commentCount = await service.entities.TextbookComment.count({ textbook_id: textbookId });

    return Response.json({
      ok: true,
      items: (page.items || []).map((r: any) => toCommentDto(r, authors)),
      has_more: !!page.has_more,
      next_cursor: page.next_cursor || null,
      comment_count: commentCount,
    });
  } catch (error) {
    return Response.json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      { status: 500 }
    );
  }
}