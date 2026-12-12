// 한국어 시험 난이도 분류 — 일반 시험 전용.
// 레벨테스트 세트의 단계(level_code: diagnostic/absolute_beginner/...)와는 완전히 별개로 관리한다.
// difficulty_level: 상위 레벨, difficulty_detail: 세부 레벨(하/중/상/입문).

export const DIFFICULTY_LEVELS = [
  {
    value: "beginner",
    label: "초급",
    // 표지 배지(진한 배경)
    coverClass: "bg-emerald-600 ring-emerald-200",
    // 정보 영역 배지(옅은 배경)
    softClass: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  {
    value: "intermediate",
    label: "중급",
    coverClass: "bg-blue-600 ring-blue-200",
    softClass: "border-blue-200 bg-blue-50 text-blue-700",
  },
  {
    value: "advanced",
    label: "고급",
    coverClass: "bg-violet-600 ring-violet-200",
    softClass: "border-violet-200 bg-violet-50 text-violet-700",
  },
];

export const DIFFICULTY_DETAILS = {
  beginner: [
    { value: "low", label: "하" },
    { value: "middle", label: "중" },
    { value: "high", label: "상" },
  ],
  intermediate: [
    { value: "intro", label: "입문" },
    { value: "low", label: "하" },
    { value: "middle", label: "중" },
    { value: "high", label: "상" },
  ],
  advanced: [
    { value: "low", label: "하" },
    { value: "middle", label: "중" },
    { value: "high", label: "상" },
  ],
};

export const DIFFICULTY_LEVEL_OPTIONS = [
  { value: "", label: "미지정" },
  ...DIFFICULTY_LEVELS.map((l) => ({ value: l.value, label: l.label })),
];

export function difficultyDetailOptions(level) {
  return DIFFICULTY_DETAILS[level] || [];
}

export function difficultyLevelMeta(level) {
  return DIFFICULTY_LEVELS.find((l) => l.value === level) || null;
}

// 세부 레벨이 해당 상위 레벨에 속하는지 검사(폼·표시 공통).
export function isDetailOfLevel(level, detail) {
  return difficultyDetailOptions(level).some((d) => d.value === detail);
}

// 표지용 짧은 라벨: '초급'
export function examDifficultyShort(exam) {
  return difficultyLevelMeta(exam?.difficulty_level)?.label || "";
}

// 정보 영역용 세부 라벨: '초급 하', '중급 입문' (세부 값이 없으면 '초급')
export function examDifficultyLabel(exam) {
  const level = difficultyLevelMeta(exam?.difficulty_level);
  if (!level) return "";
  if (!exam?.difficulty_detail) return level.label;
  const detail = difficultyDetailOptions(level.value).find((d) => d.value === exam.difficulty_detail);
  return detail ? `${level.label} ${detail.label}` : level.label;
}

export function examHasDifficulty(exam) {
  return !!difficultyLevelMeta(exam?.difficulty_level);
}

// 목록 필터: 전체 / 초급 / 중급 / 고급
export const DIFFICULTY_FILTER_OPTIONS = [
  { value: "all", label: "전체" },
  ...DIFFICULTY_LEVELS.map((l) => ({ value: l.value, label: l.label })),
];

export function matchesDifficulty(exam, filter) {
  if (!filter || filter === "all") return true;
  return exam?.difficulty_level === filter;
}