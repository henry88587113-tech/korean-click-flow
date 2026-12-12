/**
 * 듣기(listening) 서버 판정 공용 로직 (shared 단일 원본)
 *
 * 한국어 듣기 게임의 1회 판정·정답 비교·공개/비밀 필드 분리를 담당한다.
 * React/DOM/SDK에 의존하지 않는 순수 함수만 포함한다.
 *
 * 보안 모델:
 * - 최초 문제 조회 응답에는 correct_answer를 포함하지 않는다 (sanitizeListeningQuestionForClient).
 *   단, 음성 재생용 문장(prompt)은 클라이언트에 전달한다 (화면에는 렌더하지 않고 TTS 입력으로만 사용).
 * - 학생이 선택지를 클릭하면 클라이언트가 정답을 직접 비교하지 않고 Backend 판정 함수를 사용한다.
 * - GameAnswer/GameSession 저장 시 클라이언트가 전달한 is_correct/score/correct_answer를 신뢰하지 않고
 *   서버에서 재판정한다 (reJudgeListeningRecord).
 *
 * 듣기 규칙:
 * - question(prompt)은 음성으로 재생할 한국어 문장
 * - 정답 1개 + 오답 3개 = 선택지 4개
 * - 선택지 4개 무작위 배치 (클라이언트에서 섞음)
 * - 문제당 1회 판정, 재도전 없음
 */

import { POINTS_PER_CORRECT } from "./scoringConfig.ts";

export const LISTENING_POINTS_PER_QUESTION = POINTS_PER_CORRECT;

/** 학생 응답에 노출해도 안전한 공개 필드 화이트리스트 */
export const LISTENING_PUBLIC_FIELDS = [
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
] as const;

/** 비밀 필드 — 절대 학생 응답에 포함하지 않음 */
export const LISTENING_SECRET_FIELDS = [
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

export function normalizeForListeningCompare(value: unknown): string {
  return String(value ?? "").trim().replace(/\s+/g, "");
}

export interface ListeningJudgment {
  isCorrect: boolean;
  score: number;
  correctAnswer: string;
  selectedAnswer: string;
  errorType: "none" | "empty" | "wrong_choice";
  explanation: string;
}

/**
 * 듣기 1회 판정 (서버 단일 원본).
 * - 정답: 10점, errorType "none"
 * - 오답: 0점, errorType "wrong_choice"
 * - 미선택: 0점, errorType "empty"
 *
 * 멱등: 동일 (selectedAnswer, correctAnswer) 입력에 대해 항상 동일한 판정을 반환한다.
 */
export function judgeListeningAnswer(
  selectedAnswer: unknown,
  correctAnswer: unknown
): ListeningJudgment {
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
  const isCorrect = normalizeForListeningCompare(selected) === normalizeForListeningCompare(correct);
  return {
    isCorrect,
    score: isCorrect ? LISTENING_POINTS_PER_QUESTION : 0,
    correctAnswer: correct,
    selectedAnswer: selected,
    errorType: isCorrect ? "none" : "wrong_choice",
    explanation: isCorrect ? "정답입니다." : `정답은 "${correct}"입니다.`,
  };
}

/**
 * 클라이언트에게 전달하기 전 문제 객체에서 비밀 필드를 제거한다.
 * 공개 필드 화이트리스트만 남긴다 (correct_answer, wrong_choices, accepted_answers 등 제거).
 * prompt(음성 재생용 문장)는 공개 필드에 포함되어 전달된다.
 */
export function sanitizeListeningQuestionForClient(
  question: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of LISTENING_PUBLIC_FIELDS) {
    if (key in question) out[key] = question[key];
  }
  return out;
}

/**
 * 클라이언트가 전달한 답변 기록을 서버 판정값으로 덮어쓴다.
 * 클라이언트의 is_correct/points/correctAnswer는 무시하고 serverJudgment 값을 사용한다.
 */
export function reJudgeListeningRecord(
  record: Record<string, unknown>,
  serverJudgment: ListeningJudgment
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
export function parseListeningJsonPayload(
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