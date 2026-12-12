import { base44 } from "@/api/base44Client";

/**
 * 릴레이 최종 종합 결과 저장 서비스.
 * saveRelayResult Backend Function을 호출해 LearningSession(relay) 1건을 생성한다.
 * 중복 방지는 서버에서 client_learning_session_id 기준으로 처리한다.
 *
 * 반환: { ok, duplicate, learningSessionId, resultSummaryLength, error, message, status, game }
 * Backend의 오류 코드·message·status·game 값을 그대로 보존한다.
 * 토큰·Secret·stack trace는 전달하지 않는다.
 */
export async function saveRelayResult(aggregated) {
  const payload = {
    clientLearningSessionId: aggregated?.relay_session_id || "",
    selectedGames: Array.isArray(aggregated?.selected_games) ? aggregated.selected_games : [],
    difficulty: aggregated?.difficulty || "",
    totalGames: Number(aggregated?.total_games) || 0,
    totalQuestions: Number(aggregated?.total_questions) || 0,
    correctCount: Number(aggregated?.correct_count) || 0,
    wrongCount: Number(aggregated?.wrong_count) || 0,
    score: Number(aggregated?.score) || 0,
    maxScore: Number(aggregated?.max_score) || (Array.isArray(aggregated?.selected_games) ? aggregated.selected_games.length * 100 : 0),
    accuracy: Number(aggregated?.accuracy) || 0,
    startedAt: aggregated?.started_at || "",
    endedAt: aggregated?.ended_at || "",
    durationMs: Number(aggregated?.duration_ms) || 0,
    gameResults: Array.isArray(aggregated?.game_results) ? aggregated.game_results : [],
    answers: Array.isArray(aggregated?.answers) ? aggregated.answers : [],
  };

  try {
    const res = await base44.functions.invoke("saveRelayResult", payload);
    const result = res?.data ?? res;
    return {
      ok: !!result?.ok,
      duplicate: !!result?.duplicate,
      learningSessionId: result?.learningSessionId || null,
      resultSummaryLength: Number(result?.resultSummaryLength) || 0,
      error: result?.ok ? undefined : result?.error || "relay_save_failed",
      message: result?.ok ? undefined : (typeof result?.message === "string" ? result.message : ""),
      status: Number(result?.status) || (result?.ok ? 200 : 0),
      game: result?.game || undefined,
    };
  } catch (e) {
    const data = e?.response?.data || e?.data || {};
    return {
      ok: false,
      error: data?.error || "relay_save_network_error",
      message: typeof data?.message === "string" ? data.message : "",
      status: Number(data?.status || e?.response?.status) || 0,
      game: data?.game || undefined,
    };
  }
}