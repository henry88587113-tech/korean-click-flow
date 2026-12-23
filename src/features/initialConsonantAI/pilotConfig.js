// 초성 AI 게임 — 파일럿 클라이언트 설정(KILL SWITCH). v2.
// INITIAL_CONSONANT_AI_PILOT_ENABLED = false 이면 페이지가 게임 실행을 차단한다.

export const INITIAL_CONSONANT_AI_PILOT_ENABLED = true;
export const MAX_ASKS_PER_QUESTION = 10;
export const INITIAL_CONSONANT_AI_ROUTE = "/games/pilot/initial-consonant-ai";

// 2단계 난이도(기존 3단계 사용 X).
export const DIFFICULTY_LEVELS = ["BEGINNER", "ADVANCED_COMBINED"];
export const DIFFICULTY_LABELS = {
  BEGINNER: "초보자",
  ADVANCED_COMBINED: "중·고급자",
};
export const DIFFICULTY_DESC = {
  BEGINNER: "2글자 중심 단어 · 10문제",
  ADVANCED_COMBINED: "3~5글자 단어 · 10문제",
};

// 주제(테마) 선택 — 2026-12-23 이식한 구버전 InitialConsonantWord DB 의 테마 11종.
// 값은 단어 DB 의 theme 문자열과 정확히 일치해야 한다.
export const INITIAL_CONSONANT_THEME_ALL = "all";
export const INITIAL_CONSONANT_THEMES = [
  "음식과 요리",
  "집과 일상",
  "가족과 사람",
  "감정과 관계",
  "건강과 몸",
  "자연과 날씨",
  "교통과 여행",
  "쇼핑과 돈",
  "학교와 학습",
  "직업과 회사",
  "사회와 기술",
];