/**
 * Q&A·AI 챗봇 시스템 지원 언어 및 공통 라벨.
 * 언어 코드는 단일 상수로 관리하며, 화면 표시명과 저장 코드를 분리한다.
 */

export const SUPPORTED_LANGUAGES = [
  { code: "ko", label: "한국어" },
  { code: "en", label: "English" },
  { code: "my", label: "မြန်မာ" },
  { code: "ar", label: "العربية" },
  { code: "hi", label: "हिन्दी" },
  { code: "vi", label: "Tiếng Việt" },
  { code: "zh-CN", label: "简体中文" },
  { code: "ja", label: "日本語" },
  { code: "th", label: "ไทย" },
  { code: "id", label: "Bahasa Indonesia" },
  { code: "fil", label: "Filipino" },
];

export const SUPPORTED_LANGUAGE_CODES = SUPPORTED_LANGUAGES.map((l) => l.code);

export const LANGUAGE_LABEL_MAP = SUPPORTED_LANGUAGES.reduce((acc, l) => {
  acc[l.code] = l.label;
  return acc;
}, {});

export function getLanguageLabel(code) {
  return LANGUAGE_LABEL_MAP[code] || code || "";
}

export const FAQ_CATEGORIES = [
  { value: "general", label: "일반" },
  { value: "student_card", label: "학생증" },
  { value: "game", label: "게임" },
  { value: "ranking", label: "랭킹" },
  { value: "payment", label: "결제" },
  { value: "pricing", label: "가격" },
  { value: "review", label: "후기·별점" },
  { value: "tournament", label: "대회" },
  { value: "battlelingo", label: "배틀링고" },
  { value: "account", label: "계정" },
  { value: "bug", label: "오류·버그" },
  { value: "privacy", label: "개인정보" },
];

export const FAQ_CATEGORY_LABELS = FAQ_CATEGORIES.reduce((acc, c) => {
  acc[c.value] = c.label;
  return acc;
}, {});

export function getFaqCategoryLabel(value) {
  return FAQ_CATEGORY_LABELS[value] || value || "";
}

export const FAQ_STATUS_OPTIONS = [
  { value: "active", label: "활성" },
  { value: "draft", label: "초안" },
  { value: "archived", label: "보관" },
];

export const FAQ_STATUS_LABELS = FAQ_STATUS_OPTIONS.reduce((acc, s) => {
  acc[s.value] = s.label;
  return acc;
}, {});

export function getFaqStatusLabel(value) {
  return FAQ_STATUS_LABELS[value] || value || "";
}

export const BUG_CATEGORIES = [
  { value: "game", label: "게임" },
  { value: "score", label: "점수" },
  { value: "login", label: "로그인" },
  { value: "payment", label: "결제" },
  { value: "student_card", label: "학생증" },
  { value: "ranking", label: "랭킹" },
  { value: "chatbot", label: "챗봇" },
  { value: "page_display", label: "화면 표시" },
  { value: "translation", label: "번역" },
  { value: "other", label: "기타" },
  { value: "screen", label: "화면 표시(구)" },
  { value: "account", label: "계정(구)" },
  { value: "tournament", label: "대회(구)" },
];

export const BUG_CATEGORY_LABELS = BUG_CATEGORIES.reduce((acc, c) => {
  acc[c.value] = c.label;
  return acc;
}, {});

export function getBugCategoryLabel(value) {
  return BUG_CATEGORY_LABELS[value] || value || "";
}

export const BUG_SEVERITY_OPTIONS = [
  { value: "low", label: "낮음" },
  { value: "medium", label: "보통" },
  { value: "high", label: "높음" },
  { value: "critical", label: "치명적" },
];

export const BUG_SEVERITY_LABELS = BUG_SEVERITY_OPTIONS.reduce((acc, s) => {
  acc[s.value] = s.label;
  return acc;
}, {});

export function getBugSeverityLabel(value) {
  return BUG_SEVERITY_LABELS[value] || value || "";
}

export const BUG_STATUS_OPTIONS = [
  { value: "pending", label: "접수됨" },
  { value: "in_progress", label: "처리 중" },
  { value: "resolved", label: "해결 완료" },
  { value: "closed", label: "종료" },
];

export const BUG_STATUS_LABELS = BUG_STATUS_OPTIONS.reduce((acc, s) => {
  acc[s.value] = s.label;
  return acc;
}, {});

export function getBugStatusLabel(value) {
  return BUG_STATUS_LABELS[value] || value || "";
}

export const INQUIRY_STATUS_LABELS = {
  pending: "미답변",
  in_progress: "처리 중",
  answered: "답변 완료",
  closed: "종료",
};

export const INQUIRY_STATUS_TONE = {
  pending: "bg-amber-100 text-amber-700",
  in_progress: "bg-blue-100 text-blue-700",
  answered: "bg-emerald-100 text-emerald-700",
  closed: "bg-slate-100 text-slate-600",
};

export const INQUIRY_SOURCE_LABELS = {
  faq_chatbot: "AI 상담봇",
  support_center: "고객지원센터",
  other: "일반 문의",
};

export function getInquirySourceLabel(value) {
  return INQUIRY_SOURCE_LABELS[value] || value || "";
}

export const INQUIRY_FILTER_OPTIONS = [
  { value: "all", label: "전체" },
  { value: "pending", label: "미답변" },
  { value: "in_progress", label: "처리 중" },
  { value: "answered", label: "답변 완료" },
  { value: "closed", label: "종료" },
];

export const INQUIRY_CATEGORY_LABELS = {
  account: "계정",
  payment: "결제",
  game: "게임",
  learning: "학습",
  certificate: "학생증·수료증",
  other: "기타",
};

/**
 * FAQ CSV 고정 컬럼 순서.
 */
export const FAQ_CSV_HEADERS = [
  "faq_group_id",
  "language_code",
  "category",
  "subcategory",
  "question",
  "keywords",
  "synonyms",
  "answer",
  "action_label",
  "action_path",
  "priority",
  "status",
  "version",
  "last_updated",
  "admin_note",
];