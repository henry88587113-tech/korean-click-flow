/**
 * 듣기 받아쓰기(listening_dictation) 서버 판정 공용 로직 (shared 단일 원본)
 *
 * 한국어 듣기 받아쓰기 게임의 1회 판정·정답 비교·공개/비밀 필드 분리를 담당한다.
 * React/DOM/SDK에 의존하지 않는 순수 함수만 포함한다.
 *
 * 보안 모델:
 * - 최초 문제 조회 응답에는 correct_answer를 포함하지 않는다 (sanitizeDictationQuestionForClient).
 *   음성 재생용 문장(prompt)은 클라이언트에 전달하되 화면에는 렌더하지 않고 TTS 입력으로만 사용한다.
 * - 학생이 답을 입력하면 클라이언트가 정답을 직접 비교하지 않고 Backend 판정 함수를 사용한다.
 * - GameAnswer/GameSession 저장 시 클라이언트가 전달한 is_correct/score/correct_answer를 신뢰하지 않고
 *   서버에서 재판정한다 (reJudgeDictationRecord).
 *
 * 받아쓰기 규칙:
 * - question(prompt)은 음성으로 재생할 한국어 문장
 * - 사용자가 한국어 정답을 직접 입력
 * - 문제당 1회 판정, 재입력 없음
 * - 정답 10점, 오답 0점
 *
 * 정답 정규화(서버 단일 원본):
 * - 띄어쓰기·일반 문장부호(유니코드 P/S)·문자열 앞뒤 공백·유니코드 정규화 차이는 무시
 * - 글자와 순서가 같으면 정답
 * - 오타, 글자 누락·추가, 글자 순서 변경, 다른 단어 입력은 오답
 */

import { POINTS_PER_CORRECT } from "./scoringConfig.ts";

export const DICTATION_POINTS_PER_QUESTION = POINTS_PER_CORRECT;

/** 학생 응답에 노출해도 안전한 공개 필드 화이트리스트 */
export const DICTATION_PUBLIC_FIELDS = [
  "question_code",
  "revision",
  "game_type",
  "source_batch_code",
  "original_file_name",
  "prompt",
  "meaning",
  "hint",
  "pronunciation",
  "pronunciation_symbol",
] as const;

/** 비밀 필드 — 절대 학생 응답에 포함하지 않음 */
export const DICTATION_SECRET_FIELDS = [
  "correct_answer",
  "correctAnswer",
  "accepted_answers",
  "acceptedAnswers",
  "secret_answer_payload_json",
  "secretAnswerPayload",
  "secret_answer_payload",
  "is_correct",
  "isCorrect",
] as const;

/**
 * 받아쓰기 정답 비교용 정규화.
 * - NFKC 정규화
 * - 앞뒤 공백 제거
 * - 모든 공백 제거
 * - 일반 문장부호(유니코드 Punctuation/Symbol) 제거
 * 결과적으로 띄어쓰기·문장부호·정규화 차이를 무시하고 글자·순서만 비교한다.
 */
export function normalizeForDictationCompare(value: unknown): string {
  return String(value ?? "")
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, "")
    .replace(/[\p{P}\p{S}]/gu, "");
}

export interface DictationJudgment {
  isCorrect: boolean;
  score: number;
  correctAnswer: string;
  userAnswer: string;
  errorType: "none" | "empty" | "missing_character" | "extra_character" | "typo";
  explanation: string;
}

/**
 * 받아쓰기 1회 판정 (서버 단일 원본).
 * - 정답: 10점, errorType "none"
 * - 빈 입력: 0점, errorType "empty"
 * - 글자 누락: 0점, errorType "missing_character"
 * - 글자 추가: 0점, errorType "extra_character"
 * - 오타/순서/다른 단어: 0점, errorType "typo"
 *
 * 멱등: 동일 (userAnswer, correctAnswer) 입력에 대해 항상 동일한 판정을 반환한다.
 */
export function judgeDictationAnswer(
  userAnswer: unknown,
  correctAnswer: unknown
): DictationJudgment {
  const user = String(userAnswer ?? "");
  const correct = String(correctAnswer ?? "");
  if (!user.trim()) {
    return {
      isCorrect: false,
      score: 0,
      correctAnswer: correct,
      userAnswer: user,
      errorType: "empty",
      explanation: "답을 입력하지 않았습니다.",
    };
  }
  const nu = normalizeForDictationCompare(user);
  const nc = normalizeForDictationCompare(correct);
  const isCorrect = nu.length > 0 && nu === nc;
  if (isCorrect) {
    return {
      isCorrect: true,
      score: DICTATION_POINTS_PER_QUESTION,
      correctAnswer: correct,
      userAnswer: user,
      errorType: "none",
      explanation: "정답입니다.",
    };
  }
  let errorType: DictationJudgment["errorType"] = "typo";
  let detail = "오타, 글자 누락·추가, 또는 순서가 다릅니다.";
  if (nu.length < nc.length) {
    errorType = "missing_character";
    detail = "글자가 누락되었습니다.";
  } else if (nu.length > nc.length) {
    errorType = "extra_character";
    detail = "글자가 추가되었습니다.";
  }
  return {
    isCorrect: false,
    score: 0,
    correctAnswer: correct,
    userAnswer: user,
    errorType,
    explanation: `정답은 "${correct}"입니다. (${detail})`,
  };
}

/**
 * 클라이언트에게 전달하기 전 문제 객체에서 비밀 필드를 제거한다.
 * 공개 필드 화이트리스트만 남긴다 (correct_answer, accepted_answers, secret 등 제거).
 * prompt(음성 재생용 문장)는 공개 필드에 포함되어 전달된다.
 */
export function sanitizeDictationQuestionForClient(
  question: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of DICTATION_PUBLIC_FIELDS) {
    if (key in question) out[key] = question[key];
  }
  return out;
}

/**
 * 클라이언트가 전달한 답변 기록을 서버 판정값으로 덮어쓴다.
 * 클라이언트의 is_correct/points/correctAnswer는 무시하고 serverJudgment 값을 사용한다.
 */
export function reJudgeDictationRecord(
  record: Record<string, unknown>,
  serverJudgment: DictationJudgment
): Record<string, unknown> {
  return {
    ...record,
    isCorrect: serverJudgment.isCorrect,
    points: serverJudgment.score,
    correctAnswer: serverJudgment.correctAnswer,
    userAnswer: serverJudgment.userAnswer || (record.userAnswer as string | undefined) || "",
    errorType: serverJudgment.errorType,
    explanation: serverJudgment.explanation,
    errorDetail: serverJudgment.explanation,
  };
}

/** JSON 문자열/객체를 객체로 파싱 (비밀 페이로드 파싱용) */
export function parseDictationJsonPayload(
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