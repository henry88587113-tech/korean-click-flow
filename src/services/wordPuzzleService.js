import { base44 } from "@/api/base44Client";

/**
 * 낱말 퍼즐(word_puzzle) 전용 서비스 — 기존 게임 서비스와 분리된 격리 파일.
 * 출제(getWordPuzzle) / 실시간 단어 판정(judgeWordPuzzleAnswer) /
 * 게임 종료 후 정답 key(getWordPuzzleAnswerKey) 3개 Backend Function만 호출한다.
 */

export const WORD_PUZZLE_TOTAL_WORDS = 10;
export const WORD_PUZZLE_POINTS_PER_WORD = 10;
export const WORD_PUZZLE_MAX_SCORE = 100;
// 전체 타이머 — 퍼즐판 1개(10단어) 완주 제한 시간(초).
export const WORD_PUZZLE_TOTAL_SECONDS = 300;
export const WORD_PUZZLE_LEVELS = ["beginner", "intermediate", "advanced", "intermediate_advanced"];

/** 퍼즐판 1개 출제 — public payload만 반환(secret answer_map 비노출). */
export async function fetchWordPuzzle(difficulty) {
  const res = await base44.functions.invoke("getWordPuzzle", { level: difficulty });
  const data = res?.data ?? res;
  if (!data?.ok || !data?.puzzle) {
    return {
      ok: false,
      error: data?.error || "fetch_failed",
      availableCount: Number(data?.availableCount) || 0,
    };
  }
  return { ok: true, puzzle: data.puzzle, availableCount: Number(data.availableCount) || 0 };
}

/** 실시간 단어 판정 — 서버 권위. 판정 함수 오류 시 ok:false(판정 불가). */
export async function judgeWordPuzzleWord({ questionCode, wordNo, userAnswer, level }) {
  try {
    const res = await base44.functions.invoke("judgeWordPuzzleAnswer", {
      question_code: questionCode,
      word_no: wordNo,
      user_answer: userAnswer,
      level: level || undefined,
    });
    const data = res?.data ?? res;
    if (!data?.ok) return { ok: false, isCorrect: false, error: data?.error || "judge_failed" };
    return { ok: true, isCorrect: !!data.is_correct };
  } catch (e) {
    return { ok: false, isCorrect: false, error: e?.message || "judge_network_error" };
  }
}

/**
 * 단일 단어 정답 공개 — 패스 또는 3회 오답 시에만 호출한다.
 * 서버는 요청한 word_no 1개의 정답만 반환하고 전체 answer_map은 절대 노출하지 않는다.
 */
export async function revealWordPuzzleWord({ questionCode, wordNo, level }) {
  try {
    const res = await base44.functions.invoke("judgeWordPuzzleAnswer", {
      question_code: questionCode,
      word_no: wordNo,
      user_answer: "",
      level: level || undefined,
      reveal: true,
    });
    const data = res?.data ?? res;
    if (!data?.ok || !data?.answer) {
      return { ok: false, answer: "", error: data?.error || "reveal_failed" };
    }
    return { ok: true, answer: String(data.answer) };
  } catch (e) {
    return { ok: false, answer: "", error: e?.message || "reveal_network_error" };
  }
}

/**
 * 게임 종료 후 정답 key — { [question_code]: { puzzle_id, category, level, words: [{word_no, direction, clue, answer}] } }
 * 결과 화면·오답노트에서만 호출한다(게임 중 secret 비노출).
 */
export async function fetchWordPuzzleAnswerKeys(questionCodes) {
  try {
    const res = await base44.functions.invoke("getWordPuzzleAnswerKey", {
      question_codes: Array.isArray(questionCodes) ? questionCodes : [],
    });
    const data = res?.data ?? res;
    if (!data?.ok) return { ok: false, answers: {}, error: data?.error || "answer_key_failed" };
    return { ok: true, answers: data.answers || {} };
  } catch (e) {
    return { ok: false, answers: {}, error: e?.message || "answer_key_network_error" };
  }
}