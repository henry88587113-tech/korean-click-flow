/**
 * 말문클릭 설문조사 질문 정의(공용).
 * SurveyPage(학생 응답)와 AdminSurveyResultsPage(통계/다운로드)가 공유.
 * 기존 설문 문항 + 기본정보 섹션을 모두 포함한다.
 */

import { ISO_COUNTRIES, OTHER_COUNTRY_CODE } from "@/lib/isoCountries";

// 설문 문항 스키마 버전 — 백엔드(base44/shared/surveyValidation.ts)와 동일 값.
// 2: V2 마케팅/투자자 검증 문항 포함. 미전송(구버전 번들)은 백엔드에서 1(legacy)로 해석.
export const SURVEY_CLIENT_SCHEMA_VERSION = 2;

// === 기본정보 옵션 ===
export const AGE_GROUPS = [
  "13세 이하",
  "14~17세",
  "18~24세",
  "25~34세",
  "35~44세",
  "45세 이상",
  "응답하고 싶지 않음",
];

export const KOREAN_LEVELS = [
  "한국어를 처음 배우는 단계",
  "초급",
  "중급",
  "고급",
  "원어민 수준",
];

export const LEARNING_PURPOSES = [
  "취업",
  "한국 유학",
  "한국에서 생활하기 위해",
  "K-POP",
  "한국 드라마 / 영화",
  "한국 여행",
  "한국인과 대화하기 위해",
  "TOPIK 등 시험 준비",
  "취미",
  "기타",
];

// === 한국어 학습 관련 ===
export const DIFFICULTY_POINTS = [
  "문법",
  "어휘",
  "발음",
  "듣기",
  "말하기",
  "읽기",
  "쓰기",
  "존댓말 / 높임말",
  "기타",
];

export const GAME_PLAY_COUNTS = ["3~5회", "6~10회", "11~20회", "20회 이상"];

/** 실제 누적 게임 이용 횟수 → 구간 라벨(관리자 필터/다운로드용) */
export function gamePlayCountBucket(count) {
  const n = Number(count);
  if (!Number.isFinite(n)) return "";
  if (n <= 5) return "3~5회";
  if (n <= 10) return "6~10회";
  if (n <= 20) return "11~20회";
  return "20회 이상";
}

// === 말문클릭 평가 ===
export const USAGE_REASONS = [
  "재미있게 배워서",
  "짧은 시간에 반복 연습",
  "게임처럼 몰입해서",
  "짜투리 시간 활용",
  "친구 추천",
  "무료라서",
  "기타",
];

export const FEATURES = [
  "타이핑게임",
  "빈칸 채우기",
  "문장 나열",
  "듣기 게임",
  "받아쓰기",
  "티키타카",
  "초성 AI 스무고개",
  "문장 연결 AI",
  "이미지 단어",
  "릴레이 학습",
  "랭킹",
  "학생증 / 수료증",
  "기타",
];

// === 가격 및 이용 의향 ===
export const WILLINGNESS_OPTIONS = [
  "적극 의향 있음",
  "약간 의향 있음",
  "잘 모르겠음",
  "별로 의향 없음",
];

// 배틀링고 참여 의향 전용 선택지(서비스 평가 일반 의향과 별도)
export const BATTLELINGO_OPTIONS = [
  "꼭 참여하고 싶다",
  "참여하고 싶다",
  "대회 방식과 상금을 보고 결정하겠다",
  "잘 모르겠다",
  "참여하고 싶지 않다",
];

// === V2 마케팅/투자자 검증 문항 ===
// 기존 문항은 그대로 보존하고, 아래 신규 문항만 추가한다.
// 과거 응답은 신규 필드가 null/미포함 → 통계 분모에서 제외.

// 한국어 향상 자체 평가(5-choice). 긍정 = 매우 향상되었다 + 향상되었다.
export const IMPROVEMENT_SELF_OPTIONS = [
  "매우 향상되었다",
  "향상되었다",
  "보통이다",
  "별로 향상되지 않았다",
  "전혀 향상되지 않았다",
];
export const IMPROVEMENT_SELF_POSITIVE = ["매우 향상되었다", "향상되었다"];

// 향상 영역(복수선택)
export const IMPROVEMENT_AREAS = [
  "한국어 단어",
  "문장 이해",
  "문법",
  "듣기",
  "읽기",
  "쓰기",
  "한국어 반응 속도",
  "한국어 자신감",
  "아직 잘 모르겠다",
];

// V2 선호 기능(단일선택)
export const FAVORITE_FEATURE_V2_OPTIONS = [
  "타이핑 게임",
  "문장 게임",
  "이미지 게임",
  "듣기 게임",
  "AI 게임",
  "점수/랭킹",
  "학습 기록",
  "배틀링고 연계",
  "기타",
];

// 유료 전환 가능성이 높은 기능(복수선택)
export const PAID_FEATURE_WILLINGNESS_OPTIONS = [
  "더 많은 한국어 게임",
  "AI 맞춤 학습",
  "개인 학습 분석",
  "오답 자동 복습",
  "랭킹/리그",
  "배틀링고 대회 참가",
  "수료증/인증",
  "선생님 피드백",
  "기타",
];

// 무료 대회 참가 의향(5-choice). 긍정 = 반드시 참가 + 참가할 가능성이 높다.
export const FREE_COMPETITION_ATTENDANCE_OPTIONS = [
  "반드시 참가",
  "참가할 가능성이 높다",
  "고민해볼 것이다",
  "참가 가능성이 낮다",
  "참가하지 않을 것이다",
];
export const FREE_COMPETITION_POSITIVE = ["반드시 참가", "참가할 가능성이 높다"];

export const PRICE_OPTIONS = ["$3", "$5", "$7", "$9", "$9 이상", "무료만 이용"];

export const ACQUISITION_CHANNELS = [
  "인스타그램",
  "틱톡",
  "유튜브",
  "페이스북",
  "네이버 카페",
  "커뮤니티",
  "친구 추천",
  "검색",
  "기타",
];

// === 국가 옵션(검색형) ===
export const COUNTRY_OPTIONS = [
  ...ISO_COUNTRIES.map((c) => ({ code: c.code, label: c.ko, en: c.name })),
  { code: OTHER_COUNTRY_CODE, label: "기타 국가", en: "Other" },
];

export function countryLabelByCode(code) {
  const c = COUNTRY_OPTIONS.find((x) => x.code === code);
  return c ? c.label : code || "";
}

// === 설문 단계 정의 ===
// field.type: "country" | "single" | "multi" | "scale" | "text" | "bool"
// field.other: true → "기타" 선택 시 직접 입력(key_other)
// field.scale: { min, max }
export const SURVEY_STEPS = [
  {
    id: "basic",
    title: "기본정보",
    subtitle: "더 정확한 서비스 개선과 학습자 분석을 위해 간단한 정보를 알려주세요.",
    fields: [
      { key: "country", type: "country", label: "현재 거주하고 있는 국가를 선택해주세요.", required: true },
      { key: "age_group", type: "single", label: "현재 연령대를 선택해주세요.", options: AGE_GROUPS, required: true },
      { key: "korean_level", type: "single", label: "현재 본인의 한국어 수준은 어느 정도인가요?", options: KOREAN_LEVELS, required: true },
      { key: "learning_purposes", type: "multi", label: "한국어를 배우는 가장 큰 이유는 무엇인가요?(복수 선택 가능)", options: LEARNING_PURPOSES, required: true, other: true },
    ],
  },
  {
    id: "korean_learning",
    title: "한국어 학습",
    subtitle: "한국어 학습 경험을 알려주세요.",
    fields: [
      { key: "difficulty_points", type: "multi", label: "한국어 공부에서 어려운 점은 무엇인가요?(복수 선택 가능)", options: DIFFICULTY_POINTS, required: true, other: true },
    ],
  },
  {
    id: "malmoon_eval",
    title: "말문클릭 이용 평가",
    subtitle: "말문클릭 이용 경험을 평가해주세요.",
    fields: [
      { key: "usage_reason", type: "multi", label: "말문클릭을 이용하는 이유는 무엇인가요?(복수 선택 가능)", options: USAGE_REASONS, required: true, other: true },
      { key: "learning_help_score", type: "scale", label: "한국어 학습에 얼마나 도움이 되었나요?", scale: { min: 1, max: 5 }, required: true, labels: { min: "전혀 도움 안 됨", max: "매우 도움 됨" } },
      { key: "fun_score", type: "scale", label: "기존 학습 방식보다 얼마나 재미있나요?", scale: { min: 1, max: 5 }, required: true, labels: { min: "전혀 재미없음", max: "매우 재미있음" } },
      { key: "overall_satisfaction", type: "scale", label: "전체 만족도는 어떻나요?", scale: { min: 1, max: 5 }, required: true, labels: { min: "매우 불만족", max: "매우 만족" } },
      { key: "continue_willingness", type: "single", label: "앞으로도 말문클릭을 계속 이용할 의향이 있나요?", options: WILLINGNESS_OPTIONS, required: true },
      { key: "miss_if_gone", type: "scale", label: "말문클릭이 사라진다면 얼마나 아쉬울까요?", scale: { min: 1, max: 5 }, required: true, labels: { min: "전혀 아쉽지 않음", max: "매우 아쉬움" } },
      { key: "nps_score", type: "scale", label: "말문클릭을 친구에게 추천할 의향은 0~10점 중 몇 점인가요?", scale: { min: 0, max: 10 }, required: true },
      { key: "favorite_feature", type: "multi", label: "가장 마음에 드는 기능을 선택해주세요.(복수 선택 가능)", options: FEATURES, other: true },
      { key: "improvement_feature", type: "multi", label: "개선이 필요한 기능을 선택해주세요.(복수 선택 가능)", options: FEATURES, other: true },
    ],
  },
  {
    id: "v2_improvement",
    title: "한국어 향상 효과 (V2)",
    subtitle: "말문클릭이 한국어 실력 향상에 미친 영향과 가치 있는 기능을 알려주세요.",
    fields: [
      { key: "improvement_self", type: "single", label: "말문클릭을 사용한 후 한국어 실력이 향상되었다고 느끼십니까?", options: IMPROVEMENT_SELF_OPTIONS, required: true },
      { key: "improvement_areas", type: "multi", label: "말문클릭을 통해 가장 향상되었다고 느끼는 영역은 무엇입니까?(복수 선택 가능)", options: IMPROVEMENT_AREAS, required: true },
      { key: "game_continue_help", type: "scale", label: "말문클릭의 게임 방식이 한국어 공부를 계속하는 데 도움이 됩니까?", scale: { min: 1, max: 5 }, required: true, labels: { min: "전혀 도움 안 됨", max: "매우 도움 됨" } },
      { key: "continue_usage_score", type: "scale", label: "앞으로도 말문클릭을 계속 사용할 의향이 있습니까?", scale: { min: 1, max: 5 }, required: true, labels: { min: "전혀 의향 없음", max: "매우 의향 있음" } },
      { key: "favorite_feature_v2", type: "single", label: "말문클릭에서 가장 마음에 드는 기능은 무엇입니까?", options: FAVORITE_FEATURE_V2_OPTIONS, required: true, other: true },
    ],
  },
  {
    id: "price",
    title: "가격 및 이용 의향",
    subtitle: "유료 이용 의향과 적정 가격을 알려주세요.",
    fields: [
      { key: "paid_willingness", type: "single", label: "말문클릭의 유료 서비스를 이용할 의향이 있나요?", options: WILLINGNESS_OPTIONS, required: true },
      { key: "preferred_price", type: "single", label: "월 이용료로 가장 적절하다고 생각하는 금액은?", options: PRICE_OPTIONS, required: true, note: "국가별 경제 수준 및 시장 환경에 따라 월 약 $3~$9 범위의 지역별 가격이 적용될 예정입니다." },
      { key: "paid_feature_willingness", type: "multi", label: "어떤 기능이 포함된다면 유료로 사용할 가능성이 높습니까?(복수 선택 가능)", options: PAID_FEATURE_WILLINGNESS_OPTIONS, required: true, other: true },
      { key: "acquisition_channel", type: "single", label: "말문클릭을 어떻게 알게 되셨나요?", options: ACQUISITION_CHANNELS, required: true, other: true },
    ],
  },
  {
    id: "review",
    title: "자유 후기",
    subtitle: "솔직한 후기를 남겨주세요.",
    fields: [
      { key: "free_review", type: "text", label: "말문클릭을 사용하면서 느낀 점, 바라는 점 등 자유 후기를 남겨주세요.", placeholder: "자유롭게 작성해주세요." },
      { key: "improvement_feedback", type: "text", label: "말문클릭에서 가장 개선되었으면 하는 점을 자유롭게 작성해주세요.", placeholder: "자유롭게 작성해주세요." },
      { key: "one_line_review", type: "text", label: "말문클릭을 한 문장으로 평가한다면 무엇이라고 말하고 싶습니까?", placeholder: "한 문장으로 남겨주세요." },
      { key: "promo_consent", type: "bool", label: "작성한 의견을 익명으로 말문클릭 홈페이지, SNS, 서비스 소개자료 및 홍보자료에 활용하는 것에 동의합니다.", required: false },
    ],
  },
  {
    id: "battlelingo",
    title: "배틀링고 참여 의향",
    subtitle: "한국어 실력을 게임으로 겨루고 순위에 따라 실제 상금을 받을 수 있는 온라인 한국어 게임 대회입니다.",
    fields: [
      { key: "battlelingo_willingness", type: "single", label: "참가비 없이 실제 상금을 걸고 진행되는 한국어 게임 대회 「배틀링고(BattleLingo)」가 열린다면 참여할 의향이 있나요?", options: BATTLELINGO_OPTIONS, required: true },
      { key: "competition_interest", type: "scale", label: "한국어 실력을 게임 대회 방식으로 다른 학습자와 겨뤄보고 싶습니까?", scale: { min: 1, max: 5 }, required: true, labels: { min: "전혀 그렇지 않다", max: "매우 그렇다" } },
      { key: "free_competition_attendance", type: "single", label: "무료 한국어 대회가 열린다면 참가할 의향이 있습니까?", options: FREE_COMPETITION_ATTENDANCE_OPTIONS, required: true },
      { key: "prize_competition_interest", type: "scale", label: "상금이 있는 글로벌 한국어 대회라면 참가 의향이 더 높아집니까?", scale: { min: 1, max: 5 }, required: true, labels: { min: "전혀 높아지지 않는다", max: "매우 높아진다" } },
    ],
  },
];

// 모든 답변 키(answers 객체 스키마 검증용)
export const ALL_ANSWER_KEYS = SURVEY_STEPS.flatMap((s) =>
  s.fields.flatMap((f) => (f.other ? [f.key, `${f.key}_other`] : [f.key]))
);

export function fieldOtherKey(key) {
  return `${key}_other`;
}

// country → {code, label} 매핑
export function countryValueToCode(value) {
  const found = COUNTRY_OPTIONS.find((c) => c.label === value || c.code === value);
  return found ? found.code : "";
}