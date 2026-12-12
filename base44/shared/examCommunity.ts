/**
 * 시험 후기·공유 공용 규칙 (서버 단일 원본)
 * - 후기 검증/상태/공개 형태
 * - 신고 사유
 * - 공유 이벤트 종류와 중복 제거 기준일(KST)
 * 클라이언트 화면은 src/lib/examCommunity.js 를 사용하고, 값은 여기와 동일하게 유지한다.
 */
import { hasSuspiciousContent } from "./reviewContract.ts";

export const EXAM_REVIEW_MIN_LENGTH = 10;
export const EXAM_REVIEW_MAX_LENGTH = 1000;
export const VALID_EXAM_REVIEW_STATUSES = ["pending", "published", "hidden", "rejected"];
export const MANAGEABLE_STATUSES = ["published", "hidden", "rejected"];
export const VALID_REPORT_REASONS = ["spam", "abuse", "false_information", "privacy", "other"];
export const VALID_SHARE_EVENTS = ["share_click", "link_visit"];
export const VALID_SHARE_CHANNELS = ["kakao", "copy", "native", "direct"];
export const PUBLIC_REVIEW_LIMIT = 50;

export function isValidRating(rating: unknown): boolean {
  const n = Number(rating);
  return Number.isInteger(n) && n >= 1 && n <= 5;
}

export function validateExamReviewContent(content: unknown): string | null {
  if (typeof content !== "string") return "content_must_be_string";
  const trimmed = content.trim();
  if (trimmed.length < EXAM_REVIEW_MIN_LENGTH) return "content_too_short";
  if (trimmed.length > EXAM_REVIEW_MAX_LENGTH) return "content_too_long";
  return null;
}

/** 스팸 의심(연락처·URL 다수·반복 문자)은 자동 공개하지 않고 pending 으로 둔다. */
export function isSuspiciousExamReview(content: string): boolean {
  return hasSuspiciousContent(content);
}

/** 한국 시간(KST) 기준 중복 제거 기준일 */
export function kstDayKey(date: Date = new Date()): string {
  const kst = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

export function normalizeShareChannel(channel: unknown): string {
  return typeof channel === "string" && VALID_SHARE_CHANNELS.includes(channel) ? channel : "direct";
}

/** 공개 후기 응답 형태 — 별점·내용·작성일만. 작성자 ID·점수·정답은 포함하지 않는다. */
export function toPublicExamReview(review: any) {
  return {
    id: review.id,
    rating: review.rating,
    content: review.content,
    created_date: review.created_date,
    author_label: "수강생",
  };
}

export function summarizeRatings(rows: any[]) {
  const list = Array.isArray(rows) ? rows : [];
  const count = list.length;
  const avg = count
    ? Math.round((list.reduce((sum, r) => sum + Number(r.rating || 0), 0) / count) * 10) / 10
    : 0;
  return { count, average_rating: avg };
}