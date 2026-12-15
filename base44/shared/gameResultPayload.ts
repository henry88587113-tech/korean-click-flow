/**
 * 게임 결과 저장용 payload 생성 유틸리티 (shared 단일 원본)
 *
 * 클라이언트와 Backend Function이 동일한 payload 로직을 사용합니다.
 * React, DOM, Base44 Entity, SDK에 의존하지 않습니다.
 *
 * ranking_eligible은 클라이언트가 전달하지 않고,
 * determineRankingEligible()로 서버에서만 결정합니다.
 */

import { MAX_GAME_SCORE, SCORE_SCALE_VERSION, POINTS_PER_CORRECT } from "./scoringConfig.ts";

export const MAX_POINTS_PER_GAME = MAX_GAME_SCORE;
export { SCORE_SCALE_VERSION };

/**
 * word_match pair 단위 부분점수 체계 (단일 원본).
 * - 1 문제 = 5쌍, 정답 pair 1개 = 1점, 문제당 최대 5점.
 * - 10문제 총 50쌍 → word_match 실제 최대 점수 = 50점 (0~50).
 * - 랭킹·릴레이 합산은 기존 100점 체계와 맞추기 위해 ×2 환산(ranking_points 0~100).
 * - 다른 게임의 점수 체계는 전혀 변경하지 않는다.
 */
export const WORD_MATCH_PAIRS_PER_QUESTION = 5;
export const WORD_MATCH_MAX_PAIR_SCORE = 50;
export const WORD_MATCH_RANKING_MULTIPLIER = 2;

export function getMaxScoreForGameType(gameType: unknown): number {
  return String(gameType || "") === "word_match" ? WORD_MATCH_MAX_PAIR_SCORE : MAX_GAME_SCORE;
}

export function getRankingPointsForGameType(gameType: unknown, score: number): number {
  const s = clampNonNegative(score);
  return String(gameType || "") === "word_match"
    ? Math.min(MAX_GAME_SCORE, Math.round(s * WORD_MATCH_RANKING_MULTIPLIER))
    : Math.min(MAX_GAME_SCORE, Math.round(s));
}

export function isWordMatchGameType(gameType: unknown): boolean {
  return String(gameType || "") === "word_match";
}

export function clampNonNegative(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return value;
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  if (value > 100) return 100;
  return value;
}

function toIsoString(dateValue: any): string {
  if (!dateValue) return new Date().toISOString();
  if (dateValue instanceof Date) return dateValue.toISOString();
  const d = new Date(dateValue);
  if (isNaN(d.getTime())) return new Date().toISOString();
  return d.toISOString();
}

function mapErrorType(errorType: string, answerStatus: string): string {
  if (answerStatus === "timeout") return "timeout";
  if (!errorType) return "other";
  const map: Record<string, string> = {
    none: "none",
    empty: "empty",
    spacing: "spacing",
    missing_character: "missing_character",
    extra_character: "extra_character",
    typo_or_order: "typo",
    wrong_answer: "wrong_answer",
  };
  return map[errorType] || "other";
}

/**
 * 저장 입력값 검증 (클라이언트 조기 실패용)
 */
export function validateGameResultData(data: any): { valid: boolean; error?: string } {
  if (!data) return { valid: false, error: "데이터가 없습니다." };
  if (!data.clientSessionId || typeof data.clientSessionId !== "string") {
    return { valid: false, error: "client_session_id가 없습니다." };
  }
  if (!data.clientLearningSessionId || typeof data.clientLearningSessionId !== "string") {
    return { valid: false, error: "client_learning_session_id가 없습니다." };
  }
  if (!Array.isArray(data.answerRecords) || data.answerRecords.length === 0) {
    return { valid: false, error: "답변 기록이 없습니다." };
  }
  if (!data.difficulty) {
    return { valid: false, error: "난이도가 없습니다." };
  }
  return { valid: true };
}

/**
 * GameSession payload 생성
 */
export function buildGameSessionPayload(data: any): any {
  const {
    difficulty,
    totalQuestions,
    answerRecords,
    score,
    correctCount,
    wrongCount,
    startedAt,
    endedAt,
    clientSessionId,
    clientLearningSessionId,
  } = data;

  // word_match: pair 단위 집계 — answered_count는 정답+오답 pair 수(총 50쌍)로 저장.
  const maxScore = getMaxScoreForGameType(data.gameType);
  const answeredCount = isWordMatchGameType(data.gameType)
    ? clampNonNegative(correctCount) + clampNonNegative(wrongCount)
    : answerRecords.length;
  const activeDuration = answerRecords.reduce(
    (sum: number, r: any) => sum + clampNonNegative(Number(r.timeSpentSeconds) || 0),
    0
  );
  const scorePercent = clampPercent((clampNonNegative(score) / maxScore) * 100);
  const accuracyPercent = clampPercent(
    totalQuestions > 0 ? (clampNonNegative(correctCount) / totalQuestions) * 100 : 0
  );

  const startMs = new Date(toIsoString(startedAt)).getTime();
  const endMs = new Date(toIsoString(endedAt)).getTime();
  const elapsedSeconds = clampNonNegative(Math.round((endMs - startMs) / 1000));

  return {
    session_mode: "single",
    source: "standard",
    game_types: [data.gameType || "typing"],
    difficulty,
    total_questions: clampNonNegative(totalQuestions),
    answered_count: clampNonNegative(answeredCount),
    correct_count: clampNonNegative(correctCount),
    wrong_count: clampNonNegative(wrongCount),
    skipped_count: 0,
    raw_score: clampNonNegative(score),
    max_score: maxScore,
    score_percent: scorePercent,
    accuracy_percent: accuracyPercent,
    started_at: toIsoString(startedAt),
    ended_at: toIsoString(endedAt),
    active_duration_seconds: Math.round(activeDuration),
    elapsed_duration_seconds: elapsedSeconds,
    completion_status: "completed",
    schema_version: 1,
    client_session_id: clientSessionId,
    client_learning_session_id: clientLearningSessionId,
  };
}

/**
 * GameAnswer payload 배열 생성 (question_index는 1-based)
 */
export function buildGameAnswerPayloads(sessionId: string, data: any): any[] {
  if (!sessionId) return [];
  const { difficulty, answerRecords } = data;
  return answerRecords.map((record: any) => {
    const answerStatus = record.answerStatus || "answered";
    const payload: any = {
      session_id: sessionId,
      question_index: clampNonNegative(record.questionIndex + 1),
      game_type: data.gameType || "typing",
      difficulty,
      prompt: record.prompt ?? "",
      user_answer: record.userAnswer ?? "",
      correct_answer: record.correctAnswer ?? "",
      is_correct: !!record.isCorrect,
      answer_status: answerStatus,
      error_type: mapErrorType(record.errorType, answerStatus),
      explanation:
        record.explanation ||
        record.errorDetail ||
        (record.isCorrect ? "정답입니다." : "오답입니다."),
      points_earned: clampNonNegative(record.points),
      max_points: clampNonNegative(record.maxPoints || POINTS_PER_CORRECT),
      time_spent_seconds: clampNonNegative(Math.round(Number(record.timeSpentSeconds) || 0)),
      answered_at: toIsoString(record.answeredAt),
      schema_version: 1,
    };
    if (record.normalizedUserAnswer) payload.normalized_user_answer = record.normalizedUserAnswer;
    if (record.normalizedCorrectAnswer) payload.normalized_correct_answer = record.normalizedCorrectAnswer;
    if (record.errorDetail) payload.error_detail = record.errorDetail;
    if (record.questionId) payload.question_id = record.questionId;
    if (record.questionSetId) payload.question_set_id = record.questionSetId;
    if (record.pronunciation) payload.pronunciation = record.pronunciation;
    if (record.pronunciationSymbol) payload.pronunciation_symbol = record.pronunciationSymbol;
    if (record.meaning) payload.meaning = record.meaning;
    if (record.questionCode) payload.question_code = record.questionCode;
    if (record.sourceBatchCode) payload.source_batch_code = record.sourceBatchCode;
    return payload;
  });
}

/**
 * LearningSession payload 생성
 *
 * rankingEligible은 클라이언트가 전달하지 않고 서버에서만 결정합니다.
 * 이 함수는 전달받은 rankingEligible 값을 그대로 payload에 설정합니다.
 */
export function buildLearningSessionPayload(data: any, rankingEligible: boolean): any {
  const {
    difficulty,
    totalQuestions,
    answerRecords,
    score,
    correctCount,
    wrongCount,
    startedAt,
    endedAt,
    clientLearningSessionId,
  } = data;

  // word_match: pair 단위 집계 — answered_count는 정답+오답 pair 수(총 50쌍)로 저장.
  const maxScore = getMaxScoreForGameType(data.gameType);
  const answeredCount = isWordMatchGameType(data.gameType)
    ? clampNonNegative(correctCount) + clampNonNegative(wrongCount)
    : answerRecords.length;
  const activeDuration = answerRecords.reduce(
    (sum: number, r: any) => sum + clampNonNegative(Number(r.timeSpentSeconds) || 0),
    0
  );
  const scorePercent = clampPercent((clampNonNegative(score) / maxScore) * 100);
  const accuracyPercent = clampPercent(
    totalQuestions > 0 ? (clampNonNegative(correctCount) / totalQuestions) * 100 : 0
  );
  // 통일 점수 체계(v2): 점수 = correct_count × 10 (0~100). 100점 초과 불가.
  // word_match는 pair 실제 점수(0~50)를 ×2 환산한 ranking_points(0~100)를 사용한다.
  const rankingPoints = getRankingPointsForGameType(data.gameType, score);

  const startMs = new Date(toIsoString(startedAt)).getTime();
  const endMs = new Date(toIsoString(endedAt)).getTime();
  const elapsedSeconds = clampNonNegative(Math.round((endMs - startMs) / 1000));

  // sentence_transform일 때만 게임명을 "문장 변신"으로 표시한다.
  // word_match는 pair 단위 결과를 요약한다. 다른 게임의 result_summary는 기존 그대로 유지한다.
  const resultSummary =
    data.gameType === "word_match"
      ? `단어 매칭 ${totalQuestions}쌍 중 ${correctCount}쌍을 맞혔습니다. 정확도는 ${Math.round(
          accuracyPercent
        )}%입니다.`
      : data.gameType === "word_puzzle"
      ? `낱말 퍼즐 ${totalQuestions}단어 중 ${correctCount}단어를 맞혔습니다. 정확도는 ${Math.round(
          accuracyPercent
        )}%입니다.`
      : data.gameType === "topik_exam"
      ? `TOPIK 실전 ${totalQuestions}문제 중 ${correctCount}문제를 맞혔습니다. 정확도는 ${Math.round(
          accuracyPercent
        )}%입니다.`
      : `${data.gameType === "sentence_transform" ? "문장 변신" : "타이핑게임"} ${totalQuestions}문제 중 ${correctCount}문제를 맞혔습니다. 정확도는 ${Math.round(
          accuracyPercent
        )}%입니다.`;

  return {
    session_mode: "single",
    source: "standard",
    game_types: [data.gameType || "typing"],
    difficulty,
    total_games: 1,
    completed_games: 1,
    total_questions: clampNonNegative(totalQuestions),
    answered_count: clampNonNegative(answeredCount),
    correct_count: clampNonNegative(correctCount),
    wrong_count: clampNonNegative(wrongCount),
    skipped_count: 0,
    total_raw_score: clampNonNegative(score),
    total_max_score: maxScore,
    score_percent: scorePercent,
    ranking_points: rankingPoints,
    accuracy_percent: accuracyPercent,
    started_at: toIsoString(startedAt),
    ended_at: toIsoString(endedAt),
    active_duration_seconds: Math.round(activeDuration),
    elapsed_duration_seconds: elapsedSeconds,
    completion_status: "completed",
    ranking_eligible: rankingEligible,
    scoring_version: SCORE_SCALE_VERSION,
    schema_version: 1,
    client_learning_session_id: clientLearningSessionId,
    result_summary: resultSummary,
  };
}

/**
 * ranking_eligible 서버 판정 (단일 원본)
 *
 * 클라이언트가 전달한 ranking_eligible 값을 신뢰하지 않고,
 * 서버에서 다음 조건을 모두 만족할 때만 true로 확정합니다:
 *
 * 1. 관리자 테스트 기록이 아님 (userRole !== "admin")
 * 2. game completion_status가 completed
 * 3. 전체 문제를 정상 판정 완료 (answeredCount === totalQuestions)
 * 4. correct_count + wrong_count = total_questions
 * 5. total_questions가 1개 이상
 *
 * 게스트는 인증 단계에서 차단되므로 이 함수에 도달하지 않습니다.
 * 중복 attempt는 이 함수 호출 전에 중복 확인으로 차단됩니다.
 * 무효화된 기록은 completion_status !== "completed"로 판정됩니다.
 */
export interface RankingEligibilityParams {
  userRole: string | null | undefined;
  completionStatus: string;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  answeredCount: number;
}

export function determineRankingEligible(params: RankingEligibilityParams): boolean {
  if (!params) return false;
  const { userRole, completionStatus, totalQuestions, correctCount, wrongCount, answeredCount } =
    params;
  const tq = Number(totalQuestions) || 0;
  const cc = Number(correctCount) || 0;
  const wc = Number(wrongCount) || 0;
  const ac = Number(answeredCount) || 0;

  return (
    userRole !== "admin" &&
    completionStatus === "completed" &&
    tq >= 1 &&
    cc + wc === tq &&
    ac === tq
  );
}