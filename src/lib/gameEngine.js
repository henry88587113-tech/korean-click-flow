/**
 * 공통 게임 판정 엔진 — 모든 게임 유형의 문제당 1회 판정, 답변 기록, 자동 이동 규칙을 공통화합니다.
 *
 * 각 게임은 다음만 전달하면 됩니다:
 * - 사용자의 답 (userAnswer)
 * - 올바른 답 (correctAnswer)
 * - 해당 게임의 답 비교 방법 (compareFn)
 * - 문제 메타데이터 (questionMeta)
 *
 * 게임별 비교 방식은 달라도 진행 규칙은 동일합니다:
 * - 텍스트 정규화 비교 (typing, verb_typing, spelling, listening_dictation)
 * - 선택지 ID 비교 (fill_blank, image_click, listening)
 * - 배열 순서 비교 (sentence_order)
 * - 이미지 ID 비교 (image_click)
 *
 * @module gameEngine
 */

import { COMMON_GAME_RULES } from "@/lib/gameRulesConfig";

/**
 * 표준 답변 기록 생성 — 모든 게임 유형이 공통으로 사용하는 기록 구조.
 *
 * 공통 기록 필드:
 * - questionIndex: 0-based 문제 순서
 * - prompt: 학생에게 표시된 문제
 * - userAnswer: 사용자가 제출한 답
 * - correctAnswer: 정답
 * - isCorrect: 정답 여부
 * - points: 획득 점수 (earned_score)
 * - maxPoints: 최대 점수
 * - timeSpentSeconds: 응답 시간 (response_time, 초)
 * - answeredAt: ISO 8601 응답 시각
 * - answerStatus: "answered" | "timeout"
 * - errorType: 오답 원인 분류
 * - errorDetail: 오답 상세 설명
 * - explanation: 맞거나 틀린 이유
 *
 * 선택 필드 (게임별로 제공 가능):
 * - languageType: 언어 (korean, english)
 * - gameType: 게임 유형 코드
 * - level: 난이도
 * - meaning: 뜻
 * - pronunciation: 발음
 * - pronunciationSymbol: 발음 기호
 * - questionCode: 문제 논리 식별자
 * - sourceBatchCode: CSV 배치 식별자
 * - questionId: 문제 ID
 * - questionSetId: 문제 세트 ID
 * - normalizedUserAnswer: 비교용 정규화된 사용자 답
 * - normalizedCorrectAnswer: 비교용 정규화된 정답
 *
 * @param {object} params
 * @returns {object} 표준 답변 기록
 */
export function createAnswerRecord(params) {
  const record = {
    questionIndex: params.questionIndex ?? 0,
    prompt: params.prompt ?? "",
    userAnswer: params.userAnswer ?? "",
    correctAnswer: params.correctAnswer ?? "",
    isCorrect: !!params.isCorrect,
    points: params.points ?? 0,
    maxPoints: params.maxPoints ?? COMMON_GAME_RULES.maxPointsPerGame / 10,
    timeSpentSeconds: params.timeSpentSeconds ?? 0,
    answeredAt: params.answeredAt ?? new Date().toISOString(),
    answerStatus: params.answerStatus ?? "answered",
    errorType: params.errorType ?? "none",
    errorDetail: params.errorDetail ?? "",
    explanation: params.explanation ?? "",
  };

  // 선택 필드 — 값이 있을 때만 설정 (빈 공간 없이 숨김)
  if (params.languageType) record.languageType = params.languageType;
  if (params.gameType) record.gameType = params.gameType;
  if (params.level) record.level = params.level;
  if (params.normalizedUserAnswer) record.normalizedUserAnswer = params.normalizedUserAnswer;
  if (params.normalizedCorrectAnswer) record.normalizedCorrectAnswer = params.normalizedCorrectAnswer;
  if (params.meaning) record.meaning = params.meaning;
  if (params.pronunciation) record.pronunciation = params.pronunciation;
  if (params.pronunciationSymbol) record.pronunciationSymbol = params.pronunciationSymbol;
  if (params.questionCode) record.questionCode = params.questionCode;
  if (params.sourceBatchCode) record.sourceBatchCode = params.sourceBatchCode;
  if (params.questionId) record.questionId = params.questionId;
  if (params.questionSetId) record.questionSetId = params.questionSetId;

  return record;
}

/**
 * 자동 이동 지연 시간 — 피드백 유형에 따라 결정.
 *
 * 정답: 1.2초 (AUTO NEXT V2 — COMMON_GAME_RULES.autoAdvanceDelayMs)
 * 오답: 1.2초 (AUTO NEXT V2 — 정답·오답 동일 1.2초)
 * 시간종료: null (수동 이동)
 *
 * @param {string|null} feedback - "correct" | "wrong" | "timeout" | null
 * @returns {number|null} 지연 시간 (ms) 또는 null
 */
export function getAdvanceDelayMs(feedback) {
  if (feedback === "correct") return COMMON_GAME_RULES.autoAdvanceDelayMs;
  // AUTO NEXT V2: 오답도 정답과 동일한 1.2초 후 자동 이동(정책 통일).
  if (feedback === "wrong") return COMMON_GAME_RULES.autoAdvanceDelayMs;
  return null;
}

/**
 * 게임 종료 여부 확인 — 마지막 문제 판정 후 결과 화면으로 이동.
 *
 * @param {number} currentIndex - 현재 문제 인덱스 (0-based)
 * @param {number} totalQuestions - 전체 문제 수
 * @returns {boolean} 마지막 문제이면 true
 */
export function isLastQuestion(currentIndex, totalQuestions) {
  return totalQuestions > 0 && currentIndex >= totalQuestions - 1;
}