// 한국어 시험 표기용 라벨/스타일 상수 (학습자·관리자 공통)

export const EXAM_TYPE_LABELS = {
  topik_i: "TOPIK I",
  topik_ii: "TOPIK II",
  mock: "모의고사",
  custom: "자체 시험",
};

export const EXAM_TYPE_OPTIONS = Object.entries(EXAM_TYPE_LABELS).map(([value, label]) => ({
  value,
  label,
}));

export const EXAM_STATUS_META = {
  draft: { label: "작성중", className: "border-slate-200 bg-slate-100 text-slate-600" },
  published: { label: "응시 가능", className: "border-emerald-200 bg-emerald-50 text-emerald-600" },
  closed: { label: "응시 마감", className: "border-amber-200 bg-amber-50 text-amber-600" },
  inactive: { label: "비공개", className: "border-slate-200 bg-slate-100 text-slate-500" },
};

export const EXAM_STATUS_OPTIONS = [
  { value: "draft", label: "작성중 (비공개)" },
  { value: "published", label: "공개 (응시 가능)" },
  { value: "closed", label: "응시 마감" },
  { value: "inactive", label: "비활성화 (비공개)" },
];

// 레벨테스트 세트 분류(공통 진단 1 + 왕초보·초보·중급·고급 A/B = 9세트)
export const LEVEL_TEST_CODE_OPTIONS = [
  { value: "diagnostic", label: "공통 진단" },
  { value: "absolute_beginner", label: "왕초보" },
  { value: "beginner", label: "초보" },
  { value: "intermediate", label: "중급" },
  { value: "advanced", label: "고급" },
];

export const LEVEL_TEST_SET_OPTIONS = [
  { value: "A", label: "A 세트" },
  { value: "B", label: "B 세트" },
];

export function levelTestLabel(code, setLabel) {
  const found = LEVEL_TEST_CODE_OPTIONS.find((o) => o.value === code);
  if (!found) return "레벨테스트";
  return setLabel ? `${found.label} ${setLabel}세트` : found.label;
}

export function examTypeLabel(type) {
  return EXAM_TYPE_LABELS[type] || "시험";
}

export function examStatusMeta(status) {
  return EXAM_STATUS_META[status] || EXAM_STATUS_META.draft;
}