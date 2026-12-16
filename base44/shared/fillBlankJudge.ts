/**
 * 빈칸 채우기(fill_blank) 서버 판정 공용 로직 (shared 단일 원본)
 *
 * 클라이언트와 Backend Function(judgeFillBlankAnswer, saveGameResult)이 동일한 판정 로직을 사용한다.
 * React/DOM/SDK에 의존하지 않는 순수 함수만 포함한다.
 *
 * 보안 모델:
 * - 최초 문제 조회 응답에는 correct_answer를 포함하지 않는다 (sanitizeFillBlankQuestionForClient).
 * - 학생이 선택지를 클릭하면 클라이언트가 정답을 직접 비교하지 않고 Backend 판정 함수를 사용한다.
 * - GameAnswer/GameSession 저장 시 클라이언트가 전달한 is_correct/score/correct_answer를 신뢰하지 않고
 *   서버에서 재판정한다 (reJudgeFillBlankRecord).
 * - 점수는 이 판정 함수에서 추가되지 않으며 saveGameResult에서 세션 단위로 1회만 집계된다.
 */

import { POINTS_PER_CORRECT } from "./scoringConfig.ts";

export const FILL_BLANK_POINTS_PER_QUESTION = POINTS_PER_CORRECT;

/** 학생 응답에 노출해도 안전한 공개 필드 화이트리스트
 *  ⛔ example/example_translation 은 정답 단어가 든 완성 문장이라 답을 내기 전에 보이면 정답이 그대로 노출된다.
 *     → 판정(judgeFillBlankAnswer) 결과에만 담아 제출 뒤에 공개한다. (뮤즈 검수 FAIL: 정답 사전 노출) */
export const FILL_BLANK_PUBLIC_FIELDS = [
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
export const FILL_BLANK_SECRET_FIELDS = [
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

export function normalizeForFillBlankCompare(value: unknown): string {
  return String(value ?? "").trim().replace(/\s+/g, "");
}

export interface FillBlankJudgment {
  isCorrect: boolean;
  score: number;
  correctAnswer: string;
  selectedAnswer: string;
  errorType: "none" | "empty" | "wrong_choice";
  explanation: string;
}

/**
 * 빈칸 채우기 1회 판정 (서버 단일 원본).
 * - 정답: 10점, errorType "none"
 * - 오답: 0점, errorType "wrong_choice"
 * - 미선택: 0점, errorType "empty"
 *
 * 멱등: 동일 (selectedAnswer, correctAnswer) 입력에 대해 항상 동일한 판정을 반환한다.
 * 점수는 여기서 누적되지 않고 반환값으로만 전달된다.
 */
export function judgeFillBlankAnswer(
  selectedAnswer: unknown,
  correctAnswer: unknown
): FillBlankJudgment {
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
  const isCorrect = normalizeForFillBlankCompare(selected) === normalizeForFillBlankCompare(correct);
  return {
    isCorrect,
    score: isCorrect ? FILL_BLANK_POINTS_PER_QUESTION : 0,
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
export function sanitizeFillBlankQuestionForClient(
  question: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of FILL_BLANK_PUBLIC_FIELDS) {
    if (key in question) out[key] = question[key];
  }
  return out;
}

/**
 * 제출 뒤 공개할 해설 문구 — 완성 예문과 그 뜻.
 * 문제 원본(정답 포함)을 가진 쪽만 호출한다(판정 응답 조립용).
 */
export function fillBlankRevealForClient(
  question: Record<string, unknown>
): { example: string; example_translation: string } {
  const example = String(question?.example ?? question?.sentence ?? "").trim();
  const translation = String(
    question?.example_translation ?? question?.exampleTranslation ?? question?.meaning ?? ""
  ).trim();
  return { example, example_translation: translation };
}

/**
 * 클라이언트가 전달한 답변 기록을 서버 판정값으로 덮어쓴다.
 * 클라이언트의 is_correct/points/correctAnswer는 무시하고 serverJudgment 값을 사용한다.
 * 동일 입력에 대해 동일 결과를 반환하므로 재전송해도 점수가 중복 누적되지 않는다
 * (실제 누적 방지는 saveGameResult의 세션 단위 중복 확인이 담당한다).
 */
export function reJudgeFillBlankRecord(
  record: Record<string, unknown>,
  serverJudgment: FillBlankJudgment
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
export function parseJsonPayload(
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