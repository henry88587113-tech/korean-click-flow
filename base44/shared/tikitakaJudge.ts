/**
 * 티키타카(tikitaka) 서버 판정 공용 로직 (shared 단일 원본)
 *
 * 한국어 전용 말문클릭 티키타카 게임의 1회 판정·정답 비교·공개/비밀 필드 분리를 담당한다.
 * React/DOM/SDK에 의존하지 않는 순수 함수만 포함한다.
 *
 * 보안 모델:
 * - 최초 문제 조회 응답에는 correct_answer를 포함하지 않는다 (sanitizeTikitakaQuestionForClient).
 * - 학생이 선택지를 클릭하면 클라이언트가 정답을 직접 비교하지 않고 Backend 판정 함수를 사용한다.
 * - GameAnswer/GameSession 저장 시 클라이언트가 전달한 is_correct/score/correct_answer를 신뢰하지 않고
 *   서버에서 재판정한다 (reJudgeTikitakaRecord).
 * - 점수는 이 판정 함수에서 추가되지 않으며 saveGameResult에서 세션 단위로 1회만 집계된다.
 *
 * 티키타카 규칙:
 * - 한국어 전용
 * - 가: 질문 / 나: ___ 형식 (prompt에 이미 조합되어 저장됨)
 * - 정답 1개 + 오답 3개 = 선택지 4개
 * - 선택지 4개 무작위 배치 (클라이언트에서 섞음)
 * - 문제당 1회 판정, 재도전 없음
 */

import { POINTS_PER_CORRECT } from "./scoringConfig.ts";

export const TIKITAKA_POINTS_PER_QUESTION = POINTS_PER_CORRECT;

/** 학생 응답에 노출해도 안전한 공개 필드 화이트리스트 */
export const TIKITAKA_PUBLIC_FIELDS = [
  "question_code",
  "revision",
  "game_type",
  "source_batch_code",
  "original_file_name",
  "prompt",
  "options",
  "meaning",
  "hint",
  "pronunciation",
  "pronunciation_symbol",
  "example",
  "example_translation",
] as const;

/** 비밀 필드 — 절대 학생 응답에 포함하지 않음 */
export const TIKITAKA_SECRET_FIELDS = [
  "correct_answer",
  "correctAnswer",
  "wrong_choices",
  "wrongChoices",
  "accepted_answers",
  "acceptedAnswers",
  "secret_answer_payload_json",
  "secretAnswerPayload",
  "secret_answer_payload",
  "is_correct",
  "isCorrect",
  "correct_option_index",
] as const;

export function normalizeForTikitakaCompare(value: unknown): string {
  return String(value ?? "").trim().replace(/\s+/g, "");
}

export interface TikitakaJudgment {
  isCorrect: boolean;
  score: number;
  correctAnswer: string;
  selectedAnswer: string;
  errorType: "none" | "empty" | "wrong_choice";
  explanation: string;
}

/**
 * 티키타카 1회 판정 (서버 단일 원본).
 * - 정답: 10점, errorType "none"
 * - 오답: 0점, errorType "wrong_choice"
 * - 미선택: 0점, errorType "empty"
 *
 * 멱등: 동일 (selectedAnswer, correctAnswer) 입력에 대해 항상 동일한 판정을 반환한다.
 */
export function judgeTikitakaAnswer(
  selectedAnswer: unknown,
  correctAnswer: unknown
): TikitakaJudgment {
  const selected = String(selectedAnswer ?? "");
  const correct = String(correctAnswer ?? "");
  if (!selected.trim()) {
    return {
      isCorrect: false,
      score: 0,
      correctAnswer: correct,
      selectedAnswer: selected,
      errorType: "empty",
      explanation: "선택지를 선택하지 않았습니다.",
    };
  }
  const isCorrect = normalizeForTikitakaCompare(selected) === normalizeForTikitakaCompare(correct);
  return {
    isCorrect,
    score: isCorrect ? TIKITAKA_POINTS_PER_QUESTION : 0,
    correctAnswer: correct,
    selectedAnswer: selected,
    errorType: isCorrect ? "none" : "wrong_choice",
    explanation: isCorrect ? "정답입니다." : `정답은 "${correct}"입니다.`,
  };
}

/**
 * 클라이언트에게 전달하기 전 문제 객체에서 비밀 필드를 제거한다.
 * 공개 필드 화이트리스트만 남긴다 (correct_answer, wrong_choices, accepted_answers 등 제거).
 * 최초 문제 조회 응답은 반드시 이 함수를 거쳐야 한다.
 */
export function sanitizeTikitakaQuestionForClient(
  question: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of TIKITAKA_PUBLIC_FIELDS) {
    if (key in question) out[key] = question[key];
  }
  return out;
}

/**
 * 클라이언트가 전달한 답변 기록을 서버 판정값으로 덮어쓴다.
 * 클라이언트의 is_correct/points/correctAnswer는 무시하고 serverJudgment 값을 사용한다.
 */
export function reJudgeTikitakaRecord(
  record: Record<string, unknown>,
  serverJudgment: TikitakaJudgment
): Record<string, unknown> {
  return {
    ...record,
    isCorrect: serverJudgment.isCorrect,
    points: serverJudgment.score,
    correctAnswer: serverJudgment.correctAnswer,
    userAnswer: serverJudgment.selectedAnswer || (record.userAnswer as string | undefined) || "",
    errorType: serverJudgment.errorType,
    explanation: serverJudgment.explanation,
    errorDetail: serverJudgment.explanation,
  };
}

/** JSON 문자열/객체를 객체로 파싱 (비밀 페이로드 파싱용) */
export function parseTikitakaJsonPayload(
  value: unknown
): Record<string, unknown> | null {
  if (value == null) return null;
  if (typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  if (typeof value !== "string") return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

// ── 의미 판정(AI) ───────────────────────────────────────────
// 기존 지정 정답과 다른 선택지도 "질문에 자연스럽게 직접 대답"하면 정답 인정.
// 보안: AI 호출은 서버(asServiceRole)에서만 수행하며 클라이언트에 AI 키/정답을 노출하지 않는다.

/** 의미 판정에 필요한 최소 SDK 클라이언트 (의존성 주입 — shared 순수성 유지) */
export type TikitakaSemanticJudgeClient = {
  integrations: {
    Core: {
      InvokeLLM: (args: {
        prompt: string;
        response_json_schema: unknown;
        model?: string;
      }) => Promise<unknown>;
    };
  };
};

export interface TikitakaSemanticInput {
  prompt: string;
  selectedAnswer: string;
  correctAnswer: string;
  options?: string[];
}

export interface TikitakaSemanticVerdict {
  verdict: "CORRECT" | "WRONG";
  reason: string;
}

export const TIKITAKA_SEMANTIC_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    verdict: { type: "string", enum: ["CORRECT", "WRONG"] },
    reason: { type: "string" },
  },
  required: ["verdict", "reason"],
  additionalProperties: false,
} as const;

export function buildTikitakaSemanticPrompt(input: TikitakaSemanticInput): string {
  const prompt = String(input.prompt ?? "").trim();
  const selected = String(input.selectedAnswer ?? "").trim();
  const correct = String(input.correctAnswer ?? "").trim();
  const options = Array.isArray(input.options)
    ? input.options.map((o) => String(o ?? "")).filter((s) => s.length > 0)
    : [];
  const optionsBlock = options.length > 0
    ? `\n[전체 선택지(참고용)]\n${options.map((o, i) => `${i + 1}. ${o}`).join("\n")}\n`
    : "";
  return [
    "당신은 한국어 학습용 대화 객관식 문제의 의미 판정기다.",
    "미리 지정된 기준 정답과 문장이 동일한지 판단하는 것이 아니라,",
    "학생이 선택한 답변이 질문에 대한 실제 대화 응답으로 의미적으로 적절한지를 판정한다.",
    "표현이 기준 정답과 달라도 질문에 직접적이고 자연스럽게 대답하면 CORRECT다.",
    "단순히 주제가 관련되어 있거나 일부 단어가 관련되어 있다는 이유만으로 CORRECT를 주지 않는다.",
    "질문이 요구하는 정보 종류와 답변이 제공하는 정보 종류가 맞아야 한다.",
    "질문을 회피하거나 전혀 다른 행동/정보를 말하면 WRONG이다.",
    "애매한 경우에는 학습 정확도를 위해 엄격하게 WRONG으로 판단한다.",
    "",
    "[판정 기준]",
    "1. 질문의 의미를 이해한 직접적인 응답인가",
    "2. 한국어 대화로 자연스러운가",
    "3. 질문에서 요구한 정보 종류에 맞게 답하는가",
    "4. 질문과 논리적으로 모순되지 않는가",
    "5. 단순히 같은 주제의 단어가 포함됐다는 이유만으로 정답 처리하지 않는가",
    "6. 질문을 회피하거나 전혀 다른 행동/정보를 말하지 않는가",
    "",
    "[판정 예시]",
    "질문: '기념품 하나 살까요?' → 선택: '아니요, 비싸요.' = CORRECT (구매 제안에 대한 자연스러운 거절+이유)",
    "질문: '기념품 하나 살까요?' → 선택: '좋아요, 작은 걸로 골라요.' = CORRECT (기준 정답과 동일한 의미의 수락)",
    "질문: '이 건물 화장실은 어디에 있어요?' → 선택: '은행 맞은편에 있어요.' = CORRECT (위치 질문에 위치로 직접 답함)",
    "질문: '가족과 자주 전화해요?' → 선택: '네, 일주일에 한 번 와요.' = WRONG (전화 빈도 질문에 방문 빈도로 답함)",
    "",
    "[현재 문제]",
    `질문(prompt): ${prompt}`,
    `기준 정답(참고용): ${correct}`,
    `학생이 선택한 답: ${selected}`,
    optionsBlock,
    "학생이 선택한 답이 이 질문에 실제 사람이 대답해도 자연스럽고 직접적인 응답인지 판정하라.",
    '반드시 JSON 형태로만 답하라: {"verdict":"CORRECT"|"WRONG","reason":"..."}',
  ].join("\n");
}

/** AI 응답을 {verdict, reason}으로 파싱. verdict는 CORRECT/WRONG만 허용. 실패 시 null. */
export function parseTikitakaSemanticVerdict(raw: unknown): TikitakaSemanticVerdict | null {
  let obj: any = raw;
  if (obj == null) return null;
  if (typeof obj === "string") {
    try { obj = JSON.parse(obj); } catch { return null; }
  }
  if (obj && typeof obj === "object" && "data" in obj && obj.data && typeof obj.data === "object") {
    obj = obj.data;
  }
  const verdict = String(obj?.verdict ?? "").toUpperCase();
  if (verdict !== "CORRECT" && verdict !== "WRONG") return null;
  return { verdict, reason: String(obj?.reason ?? "").trim() };
}

/**
 * AI 의미 판정 1회 호출. 실패(throw/파싱 실패) 시 null 반환.
 * 호출자는 null을 "시스템 판정 오류"로 처리해야 하며 학생 오답으로 확정하지 않는다.
 */
export async function judgeTikitakaAnswerSemantic(
  input: TikitakaSemanticInput,
  client: TikitakaSemanticJudgeClient
): Promise<TikitakaSemanticVerdict | null> {
  try {
    const raw = await client.integrations.Core.InvokeLLM({
      prompt: buildTikitakaSemanticPrompt(input),
      response_json_schema: TIKITAKA_SEMANTIC_RESPONSE_SCHEMA,
    });
    return parseTikitakaSemanticVerdict(raw);
  } catch {
    return null;
  }
}

export type TikitakaFullJudgeResult =
  | { kind: "judged"; judgment: TikitakaJudgment; semanticReason?: string }
  | { kind: "semantic_unavailable" };

/**
 * 티키타카 전체 판정 플로우 (서버 단일 원본).
 * 1단계: exact match → 즉시 CORRECT (AI 호출 없음)
 * 2단계: 빈 답 → 즉시 empty 오답 (AI 호출 없음)
 * 3단계: 의미 AI 판정 1회. CORRECT/WRONG 확정.
 *        AI 실패 → kind:"semantic_unavailable" (학생 오답화 금지, 재시도 유도).
 */
export async function judgeTikitakaAnswerFull(params: {
  selectedAnswer: unknown;
  correctAnswer: unknown;
  prompt: string;
  options?: string[];
  client: TikitakaSemanticJudgeClient;
}): Promise<TikitakaFullJudgeResult> {
  const correct = String(params.correctAnswer ?? "");
  const exact = judgeTikitakaAnswer(params.selectedAnswer, correct);
  if (exact.isCorrect) return { kind: "judged", judgment: exact };
  if (exact.errorType === "empty") return { kind: "judged", judgment: exact };

  const verdict = await judgeTikitakaAnswerSemantic(
    {
      prompt: String(params.prompt ?? ""),
      selectedAnswer: String(params.selectedAnswer ?? ""),
      correctAnswer: correct,
      options: params.options,
    },
    params.client
  );
  if (!verdict) return { kind: "semantic_unavailable" };

  const isCorrect = verdict.verdict === "CORRECT";
  const judgment: TikitakaJudgment = {
    isCorrect,
    score: isCorrect ? TIKITAKA_POINTS_PER_QUESTION : 0,
    correctAnswer: correct,
    selectedAnswer: String(params.selectedAnswer ?? ""),
    errorType: isCorrect ? "none" : "wrong_choice",
    explanation: isCorrect ? "정답입니다." : `정답은 "${correct}"입니다.`,
  };
  return { kind: "judged", judgment, semanticReason: verdict.reason };
}