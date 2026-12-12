// 시험 후기·별점 화면 규칙 (공용 규칙의 화면용 사본)
// 서버 검증(base44/shared/examCommunity.ts)과 값·문구를 동일하게 유지한다.

export const EXAM_REVIEW_MIN_LENGTH = 10;
export const EXAM_REVIEW_MAX_LENGTH = 1000;

export const EXAM_REVIEW_ERROR_MESSAGES = {
  unauthenticated: "로그인 후 후기를 작성할 수 있습니다.",
  invalid_rating: "별점을 1~5점으로 선택해 주세요.",
  content_too_short: `후기는 ${EXAM_REVIEW_MIN_LENGTH}자 이상 작성해 주세요.`,
  content_too_long: `후기는 ${EXAM_REVIEW_MAX_LENGTH}자까지 작성할 수 있습니다.`,
  content_must_be_string: "후기 내용을 입력해 주세요.",
  not_submitted: "이 시험을 정상 제출한 회원만 후기를 작성할 수 있습니다.",
  exam_not_published: "공개된 시험에만 후기를 작성할 수 있습니다.",
  level_test_not_reviewable: "레벨테스트에는 후기를 작성할 수 없습니다.",
  exam_not_found: "시험을 찾을 수 없습니다.",
  not_public: "공개된 시험에서만 후기를 확인할 수 있습니다.",
  already_reported: "이미 신고한 후기입니다.",
  cannot_report_own_review: "본인 후기는 신고할 수 없습니다.",
  review_not_found: "이미 처리된 후기입니다.",
  invalid_reason: "신고 사유를 선택해 주세요.",
  internal_error: "잠시 후 다시 시도해 주세요.",
};

export const REPORT_REASON_OPTIONS = [
  { value: "spam", label: "광고·스팸" },
  { value: "abuse", label: "욕설·비방" },
  { value: "false_information", label: "허위 정보" },
  { value: "privacy", label: "개인정보 노출" },
  { value: "other", label: "기타" },
];

export const EXAM_REVIEW_STATUS_LABELS = {
  pending: "검토 대기",
  published: "공개",
  hidden: "숨김",
  rejected: "반려",
};

export function reviewErrorMessage(code, fallback = "처리에 실패했습니다.") {
  return EXAM_REVIEW_ERROR_MESSAGES[code] || fallback;
}

/** 입력값 즉시 검증(서버 검증과 같은 규칙) */
export function validateExamReview({ rating, content }) {
  const score = Number(rating);
  if (!Number.isInteger(score) || score < 1 || score > 5) return "invalid_rating";
  const text = typeof content === "string" ? content.trim() : "";
  if (text.length < EXAM_REVIEW_MIN_LENGTH) return "content_too_short";
  if (text.length > EXAM_REVIEW_MAX_LENGTH) return "content_too_long";
  return null;
}

export function formatRating(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return "0.0";
  return n.toFixed(1);
}

export function formatReviewDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit" });
}