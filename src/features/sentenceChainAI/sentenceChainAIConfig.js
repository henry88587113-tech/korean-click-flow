// 말문클릭 SENTENCE CHAIN AI 10x3 게임 — 프론트엔드 설정.

export const SENTENCE_CHAIN_AI_ENABLED = true;

export const SENTENCE_CHAIN_DIFFICULTIES = ["intermediate", "advanced"];

export const SENTENCE_CHAIN_DIFFICULTY_LABELS = {
  intermediate: "중급",
  advanced: "고급",
};

export const SENTENCE_CHAIN_DIFFICULTY_DESC = {
  intermediate:
    "AI와 짧은 한국어 문장 조각을 번갈아 이어, 마지막에 하나의 자연스러운 긴 문장을 완성해요. (자유 연결)",
  advanced:
    "연결어(하지만·그래서·왜냐하면 등)의 논리 관계에 맞춰 문장을 이어가요. 연결어는 고정 순서로 제시됩니다.",
};

// 한 게임당 시나리오 수(난이도별 10개 풀에서 순서 섞어 중복 없이 모두 사용).
export const SENTENCE_CHAIN_SCENARIOS_PER_GAME = 10;

// 문제당 학생 최대 턴 수(정확히 3턴).
export const SENTENCE_CHAIN_TURNS_PER_SCENARIO = 3;

// 학생 1턴당 타이머(ms). AI 응답 시간은 포함하지 않는다.
export const SENTENCE_CHAIN_TURN_TIME_MS = 20000;

// 게임 최대 점수 = 10문제 × 3턴 × 1점 = 30점.
export const SENTENCE_CHAIN_MAX_SCORE = 30;

export const SENTENCE_CHAIN_POINTS_PER_CORRECT_TURN = 1;

// 학생 입력 길이 제한
export const MAX_STUDENT_INPUT_LEN = 120;

// AI 질문(힌트) 기능 — 1문제(시나리오)당 최대 질문 수.
export const SENTENCE_CHAIN_MAX_ASKS_PER_SCENARIO = 5;

// AI 질문 최대 길이.
export const SENTENCE_CHAIN_MAX_QUESTION_LEN = 200;

// 모바일 키보드 옵션 시 AI 조각/커넥터/입력창 동시 가시용 shell CSS 클래스명(index.css 내 .scai-* 규칙과 짝).
export const SCAI_SHELL_CLASS = "scai-shell";