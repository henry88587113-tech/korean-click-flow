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
  BEGINNER: "2글자 단어 · 10문제",
  ADVANCED_COMBINED: "3~4글자 단어 · 10문제",
};