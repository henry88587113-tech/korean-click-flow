/**
 * 초급 타이핑게임 통합 문제은행 풀 구성 유틸리티 (shared 단일 원본)
 *
 * 공식 기준:
 * - 동사 타이핑은 별도 게임이 아니다.
 * - 초급 타이핑 문제은행 하나에 일반 단어 문제와 동사 문제가 함께 포함된다.
 * - 학생에게 전달할 때는 모두 game_type = "typing", level = "beginner" 로 정규화한다.
 * - 문제 분류용으로만 question_category = "general" | "verb" 를 사용할 수 있다.
 * - 원본 source_batch_code, question_code 등 문제 출처 추적 정보는 유지한다.
 *
 * React, DOM, Base44 Entity, SDK에 의존하지 않는 순수 함수만 포함한다.
 * 클라이언트와 Backend Function이 동일한 풀 구성 로직을 사용한다.
 */

export type QuestionCategory = "general" | "verb";

/**
 * 출제 풀로 들어온 개별 문제 입력.
 * game_type은 원본 출처 기준값("typing" 또는 "verb_typing")을 그대로 받는다.
 */
export interface PoolQuestionInput {
  question_code: string;
  revision: number;
  game_type: string;
  source_batch_code?: string;
  sentence: string;
  meaning?: string;
  pronunciation?: string;
  pronunciation_symbol?: string;
}

/**
 * 학생용 초급 타이핑 풀로 정규화된 문제.
 * game_type은 항상 "typing"이다.
 * question_category는 분류 전용 값이다.
 */
export interface TypingPoolQuestion {
  question_code: string;
  revision: number;
  game_type: "typing";
  source_batch_code?: string;
  sentence: string;
  meaning?: string;
  pronunciation?: string;
  pronunciation_symbol?: string;
  question_category: QuestionCategory;
}

/**
 * 문장 정규화 키(공백·문장부호·기호 제거, NFKC 정규화).
 * 출처가 다른 CSV라도 같은 문장이면 중복으로 간주한다.
 */
export function normalizeSentenceKey(sentence: string): string {
  return String(sentence ?? "")
    .normalize("NFKC")
    .replace(/\s+/g, "")
    .replace(/[\p{P}\p{S}]/gu, "");
}

/**
 * 단일 문제를 초급 타이핑 풀 형식으로 정규화한다.
 * game_type을 항상 "typing"으로 고정하고 question_category를 결정한다.
 */
export function toTypingPoolQuestion(input: PoolQuestionInput): TypingPoolQuestion {
  const rawGameType = String(input?.game_type ?? "").toLowerCase();
  const isVerb = rawGameType === "verb_typing";
  return {
    question_code: String(input?.question_code ?? ""),
    revision: Number(input?.revision) || 0,
    game_type: "typing",
    source_batch_code: input?.source_batch_code || undefined,
    sentence: String(input?.sentence ?? ""),
    meaning: input?.meaning || undefined,
    pronunciation: input?.pronunciation || undefined,
    pronunciation_symbol: input?.pronunciation_symbol || undefined,
    question_category: isVerb ? "verb" : "general",
  };
}

/**
 * 정규화된 문장 기준으로 중복을 제거한다.
 * 같은 문장이 여러 출처(CSV)에 있으면 먼저 나온 한 건만 남긴다.
 */
export function dedupePoolQuestions(records: TypingPoolQuestion[]): TypingPoolQuestion[] {
  const seen = new Map<string, TypingPoolQuestion>();
  for (const record of records) {
    if (!record) continue;
    const key = normalizeSentenceKey(record.sentence);
    if (!key) continue;
    if (seen.has(key)) continue;
    seen.set(key, record);
  }
  return [...seen.values()];
}

/**
 * 일반 단어 문제와 동사 문제를 합쳐 초급 타이핑 통합 풀을 구성한다.
 *
 * - 두 출처의 문제를 모두 game_type="typing"으로 정규화한다.
 * - 정규화된 문장 기준으로 중복을 제거한다.
 * - question_category로 일반/동사 분류를 보존한다.
 * - source_batch_code, question_code 등 출처 추적 정보를 유지한다.
 */
export function buildBeginnerTypingPool(
  typingRecords: PoolQuestionInput[],
  verbRecords: PoolQuestionInput[]
): TypingPoolQuestion[] {
  const typingPool = (Array.isArray(typingRecords) ? typingRecords : []).map(toTypingPoolQuestion);
  const verbPool = (Array.isArray(verbRecords) ? verbRecords : []).map(toTypingPoolQuestion);
  return dedupePoolQuestions([...typingPool, ...verbPool]);
}