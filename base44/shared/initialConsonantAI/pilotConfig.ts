// =============================================================================
// 초성 AI 게임 — DISPOSABLE DRAWER PILOT 전용 서버 설정.
// =============================================================================

export const INITIAL_CONSONANT_AI_PILOT_ENABLED = true;
export const INITIAL_CONSONANT_AI_VERSION = 2; // v2: 2단계 난이도 + 글자수 규칙 + AI 속도 패치

// 파일럿 난이도는 2단계만 사용한다 (기존 3단계 구조 사용 X).
export const DIFFICULTY_LEVELS = ["BEGINNER", "ADVANCED_COMBINED"] as const;
export type InitialConsonantDifficulty = (typeof DIFFICULTY_LEVELS)[number];

// 파일럿 검증용 운영 상수
export const MAX_ASKS_PER_QUESTION = 10; // 문제당 AI 질문 상한(크레딧 통제)
export const MAX_QUESTION_LEN = 200; // 학생 자유 질문 길이 상한
export const MAX_ANSWER_LEN = 40; // 학생 정답 입력 길이 상한
export const AI_REPLY_MAX_LEN = 60; // AI 답변 길이 상한(서버에서 잘라냄)

// 글자 수 규칙
export const BEGINNER_SYLLABLE_TARGET = 2; // BEGINNER: 정확히 2글자
export const ADVANCED_SYLLABLE_MIN = 3; // ADVANCED_COMBINED: 3~4글자
export const ADVANCED_SYLLABLE_MAX = 4;