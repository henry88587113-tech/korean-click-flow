/**
 * 교재 댓글 공통 로직 (Backend 전용, SDK/DOM 의존 없는 순수 부분 + service helper).
 * getTextbookComments / createTextbookComment / updateTextbookComment / deleteTextbookComment 이 공유한다.
 * 댓글 DTO에는 이메일·전화번호 등 민감한 사용자 정보를 절대 포함하지 않는다.
 */

export const TEXTBOOK_COMMENT_MAX_LENGTH = 500;

/** 댓글 내용 검증: 공백 제거 후 1자 이상, 최대 500자. 오류 코드 또는 "" 반환. */
export function validateTextbookCommentContent(content: string): string {
  const value = String(content || "").trim();
  if (!value) return "empty_content";
  if (value.length > TEXTBOOK_COMMENT_MAX_LENGTH) return "content_too_long";
  return "";
}

/** Entity 레코드 → 클라이언트 댓글 DTO(작성자 표시 정보만 포함). */
export function toCommentDto(record: any, authors: Record<string, { name: string; image: string }>) {
  const owner = String(record?.owner_user_id || "");
  const author = authors[owner] || { name: "", image: "" };
  return {
    id: String(record.id),
    content: String(record.content || ""),
    created_at: String(record.created_at || ""),
    updated_at: String(record.updated_at || ""),
    author_user_id: owner,
    author_name: author.name,
    author_image_url: author.image,
  };
}

/**
 * 댓글 목록에 작성자 표시 정보(닉네임/프로필 이미지)를 붙인다.
 * UserProfile 닉네임을 우선하고 없으면 User.full_name을 사용한다. 이메일은 절대 반환하지 않는다.
 */
export async function loadCommentAuthors(service: any, records: any[]) {
  const ids = [...new Set((records || []).map((r: any) => String(r.owner_user_id || "")).filter(Boolean))];
  const authors: Record<string, { name: string; image: string }> = {};
  if (ids.length === 0) return authors;
  try {
    const profiles = await service.entities.UserProfile.filter({ created_by_id: { $in: ids } }, "", 200, 0);
    for (const p of profiles || []) {
      const key = String(p.created_by_id || "");
      if (!key || authors[key]) continue;
      authors[key] = { name: String(p.nickname || ""), image: String(p.profile_image_url || "") };
    }
  } catch {
    // 프로필 조회 실패 시 이름 없이 진행(클라이언트 fallback 표시).
  }
  try {
    const users = await service.entities.User.filter({ id: { $in: ids } }, "", 200, 0);
    for (const u of users || []) {
      const key = String(u.id || "");
      if (!key) continue;
      const name = String(u.full_name || "");
      if (!authors[key]) authors[key] = { name, image: "" };
      else if (!authors[key].name) authors[key].name = name;
    }
  } catch {
    // User 조회 실패 시 프로필 닉네임만 사용.
  }
  return authors;
}