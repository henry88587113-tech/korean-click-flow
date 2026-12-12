/**
 * 문장 변신(sentence_transform) 공용 유틸 — 클라이언트와 Backend가 함께 사용하는 단일 원본.
 * React, DOM, Entity에 의존하지 않는 순수 함수만 포함한다.
 *
 * 게임 구조: 1게임 = 서로 다른 10 Sentence Set × 각 1 변신 목표 = 10문제, 최대 100점(정답 1개 +10점).
 * 각 Set의 변신 목표(round_type)는 출제 시 current/past/future/negative_an/negative_mot 중
 * 랜덤 1개로 서버가 지정한다. 한 문장은 한 번만 출제되며 5단계 반복 출제는 없다.
 *
 * 판정은 본 파일의 deterministic normalization만 사용한다(AI 판정 0회).
 */

export type SentenceTransformRoundType =
  | "current"
  | "past"
  | "future"
  | "negative_an"
  | "negative_mot";

export const SENTENCE_TRANSFORM_ROUND_TYPES: SentenceTransformRoundType[] = [
  "current",
  "past",
  "future",
  "negative_an",
  "negative_mot",
];

/** CSV 1행(문장 세트)의 5개 형태 열 키 — 초급 5지선다 보기 원본이기도 하다. */
export const SENTENCE_TRANSFORM_FORM_KEYS = [
  "current",
  "past",
  "future",
  "negative_an",
  "negative_mot",
] as const;

export const SENTENCE_TRANSFORM_ROUND_LABELS: Record<SentenceTransformRoundType, string> = {
  current: "현재형",
  past: "과거형",
  future: "미래형",
  negative_an: "'안' 부정형",
  negative_mot: "'못' 부정형",
};

export const SENTENCE_TRANSFORM_INSTRUCTIONS: Record<SentenceTransformRoundType, string> = {
  current: "현재형으로 바꾸세요.",
  past: "과거형으로 바꾸세요.",
  future: "미래형으로 바꾸세요.",
  negative_an: "'안'을 사용해서 부정형으로 바꾸세요.",
  negative_mot: "'못'을 사용해서 부정형으로 바꾸세요.",
};

export interface SentenceTransformSet {
  question_code: string;
  set_id: string;
  base: string;
  current: string;
  past: string;
  future: string;
  negative_an: string;
  negative_mot: string;
  /** 영어 번역 필드 — optional. 기존 beginner 데이터에는 없어도 정상 작동한다. */
  base_en?: string;
  current_en?: string;
  past_en?: string;
  future_en?: string;
  negative_an_en?: string;
  negative_mot_en?: string;
  /** 이번 게임에서 이 Set에 지정된 변신 목표. 출제 서버가 5종 중 랜덤 1개로 지정한다. */
  round_type?: SentenceTransformRoundType;
  source_batch_code?: string;
}

/**
 * 문장 변신 전용 deterministic normalization.
 * - Unicode NFKC 정규화
 * - trim
 * - 모든 whitespace 제거
 * - punctuation/기호 제거 ( . , ! ? quotes 등 )
 *
 * 예: "학교에 갈 거예요" / "학교에 갈거예요" / "학교에갈거예요" / "학교에 갈 거예요." → SAME
 * 반면 "학교에 갔어요" ≠ "학교에 갈 거예요" → DIFFERENT
 *
 * 기존 다른 게임의 normalization을 변경하지 않는 전용 규칙이다.
 */
export function normalizeSentenceTransform(value: unknown): string {
  return String(value ?? "")
    .normalize("NFKC")
    .replace(/[\s\p{P}\p{S}]+/gu, "");
}

export function judgeSentenceTransformAnswer(
  userAnswer: unknown,
  target: unknown
): {
  isCorrect: boolean;
  normalizedUserAnswer: string;
  normalizedCorrectAnswer: string;
} {
  const normalizedUserAnswer = normalizeSentenceTransform(userAnswer);
  const normalizedCorrectAnswer = normalizeSentenceTransform(target);
  return {
    isCorrect: normalizedUserAnswer !== "" && normalizedUserAnswer === normalizedCorrectAnswer,
    normalizedUserAnswer,
    normalizedCorrectAnswer,
  };
}

/**
 * 서버 재채점(단일 원본) — saveGameResult Backend가 사용한다.
 * 클라이언트 isCorrect를 절대 신뢰하지 않고, 각 answer record의
 * question_code + round_type + user_answer를 QuestionBank secret 형태와
 * deterministic normalization으로 재판정한다 (AI 판정 0회).
 *
 * formsByCode: QuestionBank secret_answer_payload_json에서 파싱한
 *   { [question_code]: { current, past, future, negative_an, negative_mot } }
 * lookup 실패 / invalid round_type / secret 누락 시 ok:false를 반환하고
 * 임의 CORRECT 처리를 하지 않는다 (저장 실패로 이어진다).
 */
export function rejudgeSentenceTransformRecords(
  records: any[],
  formsByCode: Record<string, Record<string, unknown>>
): {
  ok: true;
  records: any[];
  correctCount: number;
  wrongCount: number;
} | {
  ok: false;
  error: string;
  question_code: string;
} {
  const list = Array.isArray(records) ? records : [];
  const reJudged: any[] = [];
  let correctCount = 0;
  for (const record of list) {
    const code = String(record?.questionCode || "");
    const roundType = String(record?.roundType || "");
    if (!(SENTENCE_TRANSFORM_ROUND_TYPES as readonly string[]).includes(roundType)) {
      return { ok: false, error: "invalid_sentence_transform_round", question_code: code };
    }
    const forms = formsByCode[code];
    const target = String(forms?.[roundType] ?? "").trim();
    if (!code || !forms || !target) {
      return { ok: false, error: "invalid_sentence_transform_question", question_code: code };
    }
    const judgment = judgeSentenceTransformAnswer(record?.userAnswer, target);
    if (judgment.isCorrect) correctCount += 1;
    reJudged.push({
      ...record,
      isCorrect: judgment.isCorrect,
      points: judgment.isCorrect ? 10 : 0,
      maxPoints: 10,
      correctAnswer: target,
      normalizedUserAnswer: judgment.normalizedUserAnswer,
      normalizedCorrectAnswer: judgment.normalizedCorrectAnswer,
      errorType: judgment.isCorrect
        ? "none"
        : String(record?.userAnswer || "").trim()
        ? "grammar"
        : "empty",
      explanation: judgment.isCorrect ? "정답입니다!" : `정답: ${target}`,
    });
  }
  return { ok: true, records: reJudged, correctCount, wrongCount: reJudged.length - correctCount };
}

/** ROUND 유형에 따라 출제될 SOURCE 문장을 반환한다. */
export function getRoundSource(
  set: SentenceTransformSet,
  roundType: SentenceTransformRoundType
): string {
  if (roundType === "current") return set.base;
  if (roundType === "past") return set.current;
  if (roundType === "future") return set.past;
  // negative_an / negative_mot ROUND는 future형을 SOURCE로 사용
  return set.future;
}

export function getRoundTarget(
  set: SentenceTransformSet,
  roundType: SentenceTransformRoundType
): string {
  return String(set[roundType] ?? "");
}

/**
 * ROUND 유형에 따라 SOURCE 문장의 영어 번역을 반환한다.
 * current ROUND는 base, past ROUND는 current, future ROUND는 past,
 * negative_an/negative_mot ROUND는 future의 영어 번역을 사용한다 (getRoundSource와 동일 매핑).
 * 영어 필드는 optional이므로 없으면 빈 문자열을 반환한다(영어 미보유 세트 자동 생략).
 */
export function getRoundSourceEn(
  set: SentenceTransformSet,
  roundType: SentenceTransformRoundType
): string {
  if (roundType === "current") return String(set.base_en ?? "");
  if (roundType === "past") return String(set.current_en ?? "");
  if (roundType === "future") return String(set.past_en ?? "");
  return String(set.future_en ?? "");
}

export function buildTtsText(source: string, instruction: string): string {
  return `${String(source ?? "").trim()}. ${String(instruction ?? "").trim()}`;
}

export interface SentenceTransformRound {
  setIndex: number;
  roundType: SentenceTransformRoundType;
  source: string;
  /** SOURCE 문장의 영어 번역(없으면 빈 문자열). 초급·중·고급 표시 공용. */
  sourceEn: string;
  target: string;
  instruction: string;
  ttsText: string;
  questionCode: string;
  sourceBatchCode: string;
}

/** 값이 유효한 변신 목표(current/past/future/negative_an/negative_mot)인지 검사한다. */
export function isSentenceTransformRoundType(value: unknown): value is SentenceTransformRoundType {
  return (SENTENCE_TRANSFORM_ROUND_TYPES as readonly string[]).includes(String(value));
}

/**
 * 1 Set = 1 Round로 구성한다(서로 다른 문장 N개 = N문제).
 * 각 Set의 변신 목표는 서버가 지정한 set.round_type을 사용하며,
 * 무효/누락 시 current로 fallback해 게임이 깨지지 않게 한다.
 * SOURCE/TARGET/영어 번역은 getRoundSource/getRoundTarget/getRoundSourceEn 매핑을 따른다.
 */
export function buildSentenceTransformRounds(sets: SentenceTransformSet[]): SentenceTransformRound[] {
  const rounds: SentenceTransformRound[] = [];
  for (let setIndex = 0; setIndex < sets.length; setIndex += 1) {
    const set = sets[setIndex];
    if (!set) continue;
    const roundType = isSentenceTransformRoundType(set?.round_type) ? set.round_type : "current";
    const source = getRoundSource(set, roundType);
    const target = getRoundTarget(set, roundType);
    const instruction = SENTENCE_TRANSFORM_INSTRUCTIONS[roundType];
    rounds.push({
      setIndex,
      roundType,
      source,
      sourceEn: getRoundSourceEn(set, roundType),
      target,
      instruction,
      ttsText: buildTtsText(source, instruction),
      questionCode: String(set.question_code ?? ""),
      sourceBatchCode: String(set.source_batch_code ?? ""),
    });
  }
  return rounds;
}

/** 초급 5지선다 보기: 해당 Set의 5개 형태 그대로 사용(중복 없음이 CSV 검증에서 보장됨). */
export function getBeginnerChoices(set: SentenceTransformSet): string[] {
  return SENTENCE_TRANSFORM_FORM_KEYS.map((key) => String(set[key] ?? "")).filter((v) => v.length > 0);
}

/** 점수 정책: 정답 1개 +10점, 최대 100점. 감점·콤보·시간 보너스 없음. */
export function computeSentenceTransformScore(correctCount: number): number {
  const count = Number(correctCount);
  if (!Number.isFinite(count) || count <= 0) return 0;
  return Math.min(100, Math.round(count * 10));
}

/** 결과 화면용 단계별 정확도(current/past/future/negative_an/negative_mot). */
export function computeRoundTypeAccuracies(
  records: Array<{ roundType?: string; isCorrect?: boolean }>
): Record<string, { correct: number; total: number; accuracy: number }> {
  const result: Record<string, { correct: number; total: number; accuracy: number }> = {};
  for (const roundType of SENTENCE_TRANSFORM_ROUND_TYPES) {
    const scoped = (records || []).filter((r) => r?.roundType === roundType);
    const correct = scoped.filter((r) => !!r?.isCorrect).length;
    const total = scoped.length;
    result[roundType] = {
      correct,
      total,
      accuracy: total > 0 ? Math.round((correct / total) * 100) : 0,
    };
  }
  return result;
}