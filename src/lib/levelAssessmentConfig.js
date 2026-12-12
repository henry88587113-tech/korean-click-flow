/**
 * 적응형 레벨테스트 공통 설정
 * 9단계 레벨, 6개 탐색 단계, 5가지 문제 유형, 기본 문제 수
 */

// 9단계 레벨 코드 + 라벨
export const LEVEL_CODES = [
  { code: "beginner_1", label: "초급자 1", group: "beginner", sublevel: 1 },
  { code: "beginner_2", label: "초급자 2", group: "beginner", sublevel: 2 },
  { code: "beginner_3", label: "초급자 3", group: "beginner", sublevel: 3 },
  { code: "intermediate_1", label: "중급자 1", group: "intermediate", sublevel: 1 },
  { code: "intermediate_2", label: "중급자 2", group: "intermediate", sublevel: 2 },
  { code: "intermediate_3", label: "중급자 3", group: "intermediate", sublevel: 3 },
  { code: "advanced_1", label: "고급자 1", group: "advanced", sublevel: 1 },
  { code: "advanced_2", label: "고급자 2", group: "advanced", sublevel: 2 },
  { code: "advanced_3", label: "고급자 3", group: "advanced", sublevel: 3 },
];

// 코드 → { group, sublevel } 빠른 조회
export const LEVEL_DETAIL_MAP = LEVEL_CODES.reduce((acc, item) => {
  acc[item.code] = { group: item.group, sublevel: item.sublevel, label: item.label };
  return acc;
}, {});

// 라벨 전체 (UI용 9단계 표시)
export const LEVEL_LABELS_9 = LEVEL_CODES.map((item) => item.label);

// 실제 문제를 출제해 확인하는 probe 단계 6개
export const PROBE_LEVEL_CODES = [
  "beginner_1",
  "beginner_2",
  "intermediate_1",
  "intermediate_2",
  "advanced_1",
  "advanced_2",
];

// 최초 시작 단계
export const START_LEVEL_CODE = "beginner_2";

// 지원 문제 유형 5가지
export const ASSESSMENT_GAME_TYPES = [
  "typing",
  "fill_blank",
  "sentence_order",
  "image_click",
  "listening",
];

// 각 probe 단계의 기본 문제 수
export const DEFAULT_QUESTIONS_PER_PROBE = 5;

// 단계별 기본 목표 응답 시간(초)
export const DEFAULT_TARGET_RESPONSE_SECONDS = 10;

// 판정 결과 코드
export const STAGE_RESULTS = ["difficult", "suitable", "excellent"];

// probe 단계 유효성 검사
export function isValidProbeLevel(code) {
  return PROBE_LEVEL_CODES.includes(code);
}

// 9단계 레벨 코드 유효성 검사
export function isValidFinalLevelCode(code) {
  return LEVEL_DETAIL_MAP.hasOwnProperty(code);
}