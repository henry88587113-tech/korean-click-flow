/**
 * 후기 시스템 공용 검증 유틸 (shared 단일 원본)
 * 클라이언트와 Backend Function이 동일한 검증을 사용한다.
 */

export const VALID_RATINGS = [1, 2, 3, 4, 5];
export const MIN_CONTENT_LENGTH = 10;
export const MAX_CONTENT_LENGTH = 1000;
export const MAX_TITLE_LENGTH = 80;
export const VALID_SCOPES = ["service", "game"];
export const VALID_STATUSES = ["pending", "published", "hidden", "rejected"];
export const VALID_REPORT_REASONS = ["spam", "abuse", "false_information", "privacy", "other"];
export const VALID_MANAGE_ACTIONS = ["publish", "hide", "restore", "reject", "feature", "unfeature"];
export const REVIEW_PAGE_SIZE = 20;

export function isValidRating(rating: unknown): boolean {
  const n = Number(rating);
  return Number.isInteger(n) && n >= 1 && n <= 5;
}

export function validateReviewContent(content: unknown): string | null {
  if (typeof content !== "string") return "content_must_be_string";
  const trimmed = content.trim();
  if (trimmed.length < MIN_CONTENT_LENGTH) return "content_too_short";
  if (trimmed.length > MAX_CONTENT_LENGTH) return "content_too_long";
  return null;
}

export function validateReviewTitle(title: unknown): string | null {
  if (title == null || title === "") return null; // title is optional
  if (typeof title !== "string") return "title_must_be_string";
  if (title.trim().length > MAX_TITLE_LENGTH) return "title_too_long";
  return null;
}

/**
 * 기본 스팸/개인정보 의심 검사
 * - URL 다수 포함
 * - 같은 문자 반복
 * - 이메일/전화번호 패턴
 */
export function hasSuspiciousContent(content: string): boolean {
  // URL 3개 이상
  const urls = content.match(/https?:\/\/\S+/gi);
  if (urls && urls.length >= 3) return true;
  // 이메일 패턴
  if (/\b[\w.]+@[\w.]+\.\w+\b/.test(content)) return true;
  // 전화번호 패턴 (한국/국제)
  if (/\b\d{2,3}[-]?\d{3,4}[-]?\d{4}\b/.test(content)) return true;
  // 같은 문자 20회 이상 반복
  if (/(.)\1{19,}/.test(content)) return true;
  return false;
}

export function getReviewScope(scope: unknown): string | null {
  if (typeof scope !== "string") return null;
  if (!VALID_SCOPES.includes(scope)) return null;
  return scope;
}