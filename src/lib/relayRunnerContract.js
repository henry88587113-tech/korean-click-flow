// 릴레이 V2 러너 공통 클라이언트 계약.
// 클라이언트 결과는 릴레이 화면 표시용 임시 결과이며, 최종 서버 저장 결과로 신뢰하지 않는다.
// 최종 점수·저장은 다음 단계의 서버 저장 결과를 따른다.

export const RELAY_EXECUTION_MODE = "relay";
export const SINGLE_EXECUTION_MODE = "single";
export const RELAY_POINTS_PER_CORRECT = 10;

// 공개 스냅샷에서 정답 관련 키를 방어적으로 제거한다.
// bare "correct" 대신 정확한 키명(correct_answer/is_correct)을 지정해
// wrong_sentence의 corrected_sentence(정답 아님, 오답노트용)는 보존한다.
const SECRET_KEY_PATTERN = /correct_answer|is_correct|secret|answer|accepted/i;

function buildPublicSnapshot(question) {
  if (!question || typeof question !== "object") return null;
  const snapshot = {};
  for (const key of Object.keys(question)) {
    if (SECRET_KEY_PATTERN.test(key)) continue;
    snapshot[key] = question[key];
  }
  return snapshot;
}

/**
 * 릴레이 게임 하나의 완료 결과를 공통 구조로 정규화한다(화면 표시용 임시 결과).
 * 점수는 서버 공통 점수 정책과 동일: correct_count × 10, 문제별 정답 10점, 오답 0점.
 * score 최대값 = question_count × 10.
 * 주의: 이 결과는 최종 서버 저장 결과로 신뢰하지 않는다(화면 표시용).
 */
export function normalizeRelayGameResult({ gameType, questions, answerRecords, startedAt, endedAt }) {
  const questionCount = Array.isArray(questions) ? questions.length : 0;
  const records = Array.isArray(answerRecords) ? answerRecords : [];
  const correctCount = records.filter((r) => r && r.isCorrect).length;
  const wrongCount = Math.max(0, questionCount - correctCount);
  const score = correctCount * RELAY_POINTS_PER_CORRECT;
  const maxScore = questionCount * RELAY_POINTS_PER_CORRECT;
  const accuracy = questionCount > 0 ? Math.round((correctCount / questionCount) * 100) : 0;
  const startMs = startedAt ? new Date(startedAt).getTime() : 0;
  const endMs = endedAt ? new Date(endedAt).getTime() : 0;
  const durationMs = Math.max(0, endMs - startMs);

  const answers = records.map((r, i) => {
    const qIndex = r?.questionIndex ?? r?.question_index ?? i;
    return {
      question_code: r?.questionCode ?? r?.question_code ?? "",
      revision: r?.revision ?? null,
      source_batch_code: r?.sourceBatchCode ?? r?.source_batch_code ?? "",
      game_type: r?.gameType ?? r?.game_type ?? gameType,
      question_index: qIndex,
      user_answer: r?.userAnswer ?? r?.user_answer ?? "",
      is_correct: !!(r?.isCorrect),
      points_earned: Number(r?.points ?? r?.points_earned ?? 0) || 0,
      response_time_ms:
        Number(r?.responseTimeMs ?? (r?.timeSpentSeconds ? r.timeSpentSeconds * 1000 : 0)) || 0,
      public_question_snapshot: buildPublicSnapshot(
        Array.isArray(questions) ? questions[qIndex] : null
      ),
      // correct_answer는 서버 판정 후 러너 내부에 반환된 경우에만 부모 메모리에 전달.
      // 브라우저 저장소·URL·로그에는 남기지 않는다.
      correct_answer: r?.correctAnswer ?? r?.correct_answer ?? "",
      // 오답 노트 설명 — 원본 answer record의 explanation을 보존(데이터 없으면 빈값).
      explanation: r?.explanation ?? r?.errorDetail ?? "",
      error_type: r?.errorType ?? r?.error_type ?? "",
    };
  });

  return {
    game_type: gameType,
    question_count: questionCount,
    correct_count: correctCount,
    wrong_count: wrongCount,
    score,
    max_score: maxScore,
    accuracy,
    started_at: startedAt,
    ended_at: endedAt,
    duration_ms: durationMs,
    answers,
  };
}

/**
 * 릴레이 전체 게임 결과를 종합 결과로 집계한다(클라이언트 메모리 전용 임시 결과).
 * 검증: total_questions === total_games × 10, completed_games === total_games,
 * correct_count + wrong_count === total_questions, score === correct_count × 10,
 * max_score === total_games × 100, game_results score 합계 === 전체 score,
 * answers 개수 === total_questions.
 * 정답 정보는 메모리에서만 유지하고 브라우저 저장소·URL·console에 남기지 않는다.
 */
export function aggregateRelayResults({
  relaySessionId,
  difficulty,
  selectedGames,
  gameResults,
  startedAt,
  endedAt,
}) {
  const results = Array.isArray(gameResults) ? gameResults : [];
  const totalGames = results.length;
  const completedGames = results.length;
  const totalQuestions = results.reduce((s, r) => s + (r?.question_count || 0), 0);
  const correctCount = results.reduce((s, r) => s + (r?.correct_count || 0), 0);
  const wrongCount = results.reduce((s, r) => s + (r?.wrong_count || 0), 0);
  // word_match는 raw pair 점수(0~50)를 릴레이 전체 합산 시에만 ×2 환산(0~100)한다.
  // game_results에는 raw 값(0~50 / 50)이 그대로 유지되며, 서버(saveRelayResult)도
  // 동일 계약(word_match raw×2 + 기타 correct×10)으로 재검증하므로 이중 환산은 없다.
  const score = results.reduce(
    (s, r) => s + (r?.game_type === "word_match" ? Math.max(0, (Number(r.score) || 0) * 2) : r?.score || 0),
    0
  );
  const maxScore = results.reduce(
    (s, r) => s + (r?.game_type === "word_match" ? 100 : r?.max_score || 0),
    0
  );
  const accuracy = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
  const startMs = startedAt ? new Date(startedAt).getTime() : 0;
  const endMs = endedAt ? new Date(endedAt).getTime() : 0;
  const durationMs = Math.max(0, endMs - startMs);

  const answers = [];
  results.forEach((gr, gi) => {
    const grAnswers = Array.isArray(gr?.answers) ? gr.answers : [];
    grAnswers.forEach((a) => {
      answers.push({
        ...(a || {}),
        relay_game_index: gi,
        relay_game_type: gr?.game_type ?? a?.game_type,
      });
    });
  });

  return {
    relay_session_id: relaySessionId,
    session_mode: "relay",
    difficulty,
    language: "korean",
    selected_games: selectedGames,
    total_games: totalGames,
    completed_games: completedGames,
    total_questions: totalQuestions,
    correct_count: correctCount,
    wrong_count: wrongCount,
    score,
    max_score: maxScore,
    accuracy,
    started_at: startedAt,
    ended_at: endedAt,
    duration_ms: durationMs,
    game_results: results,
    answers,
  };
}