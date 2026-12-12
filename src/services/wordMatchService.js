import { base44 } from "@/api/base44Client";

/**
 * 단어 매칭(word_match) 전용 서비스 — 기존 게임 서비스와 분리된 격리 파일.
 * 출제(getWordMatchQuestions) / 실시간 pair 판정(judgeWordMatchPair) /
 * 게임 종료 후 정답 key(getWordMatchAnswerKey) 3개 Backend Function만 호출한다.
 */

export const WORD_MATCH_TOTAL_QUESTIONS = 10;
export const WORD_MATCH_ROUND_SECONDS = { beginner: 40, intermediate_advanced: 50 };

export async function fetchWordMatchQuestions(difficulty) {
  const res = await base44.functions.invoke("getWordMatchQuestions", { difficulty });
  const data = res?.data ?? res;
  if (!data?.ok || !Array.isArray(data.questions)) {
    return {
      ok: false,
      error: data?.error || "fetch_failed",
      availableCount: Number(data?.availableCount) || 0,
    };
  }
  return { ok: true, questions: data.questions, availableCount: Number(data.availableCount) || 0 };
}

/** 실시간 pair 판정 — 서버 권위. 판정 함수 오류 시 ok:false(판정 불가). */
export async function judgeWordMatchPair({ questionCode, leftId, rightId, difficulty }) {
  try {
    const res = await base44.functions.invoke("judgeWordMatchPair", {
      question_code: questionCode,
      left_id: leftId,
      right_id: rightId,
      difficulty,
    });
    const data = res?.data ?? res;
    if (!data?.ok) return { ok: false, isCorrect: false, error: data?.error || "judge_failed" };
    return { ok: true, isCorrect: !!data.is_correct };
  } catch (e) {
    return { ok: false, isCorrect: false, error: e?.message || "judge_network_error" };
  }
}

/** 게임 종료 후 정답 key — { [question_code]: { category, pairs: [{english, korean}] } } */
export async function fetchWordMatchAnswerKeys(questionCodes) {
  try {
    const res = await base44.functions.invoke("getWordMatchAnswerKey", {
      question_codes: Array.isArray(questionCodes) ? questionCodes : [],
    });
    const data = res?.data ?? res;
    if (!data?.ok) return { ok: false, answers: {}, error: data?.error || "answer_key_failed" };
    return { ok: true, answers: data.answers || {} };
  } catch (e) {
    return { ok: false, answers: {}, error: e?.message || "answer_key_network_error" };
  }
}