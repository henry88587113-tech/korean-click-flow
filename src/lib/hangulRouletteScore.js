/**
 * hangulRouletteScore.js — 🎡 한글 소리 룰렛(가나다 휠) 세션 완료 → 게임 결과(gameData) 변환 (순수 모듈 · Node/browser 공용)
 *
 *  · 게임 HTML 이 보낸 HANGUL_ROULETTE_COMPLETE { mode, total, correct, accuracy, score, durationSec, wrongItems }
 *    → useGameResultSave.saveResult(gameData) 가 받는 형식으로 바꾼다.
 *  · ⚠️ useGameResultSave 는 answerRecords 로 정확도를 다시 계산한다:
 *      accuracy = round( answerRecords.filter(isCorrect) / totalQuestions * 100 )
 *    → answerRecords 는 정확히 totalQuestions 개, 그중 !isCorrect 가 wrongCount 개여야 한다.
 *      (2026-12-28 라이브 검증에서 9/10 정답이 80% 로 기록된 버그 수리 후 단위 테스트를 붙인다)
 */

export const HANGUL_ROULETTE_GAME_TYPE = "hangul_roulette";

function intOf(v, fallback = 0) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? n : fallback;
}

/**
 * @param {object} payload HANGUL_ROULETTE_COMPLETE payload
 * @param {object} [opts] { now?: number, rand?: () => number }
 */
export function buildHangulRouletteGameData(payload, opts = {}) {
  const p = payload && typeof payload === "object" ? payload : {};
  const mode = p.mode === "repeat" ? "repeat" : (p.mode === "course" ? "course" : "quiz");
  const total = Math.max(1, intOf(p.total, 10));
  const correct = Math.max(0, Math.min(total, intOf(p.correct, 0)));
  const wrong = Math.max(0, total - correct);
  const accuracy = Math.max(0, Math.min(100, Math.round((correct / total) * 100)));
  const durationSec = Math.max(1, intOf(p.durationSec, 60));
  const nowMs = Number.isFinite(Number(opts.now)) ? Number(opts.now) : Date.now();
  const rand = typeof opts.rand === "function" ? opts.rand : () => Math.random();
  const endedAt = new Date(nowMs).toISOString();
  const startedAt = new Date(nowMs - durationSec * 1000).toISOString();
  const wrongItems = Array.isArray(p.wrongItems) ? p.wrongItems.filter(Boolean).slice(0, 30) : [];
  const perSec = Math.max(1, Math.round(durationSec / total));
  const score = Number.isFinite(Number(p.score)) ? Math.max(0, intOf(p.score, 0)) : correct * 10;
  const questionType = mode === "repeat" ? "hangul_say" : (mode === "course" ? "hangul_course" : "hangul_listen");
  // 📚 왕초보 10일 코스 — 하루(14글자) 완주 단위
  const courseDay = Math.max(1, Math.min(10, intOf(p.day, 1)));
  const rowPrompt = mode === "course" ? ("한글 코스 Day " + courseDay) : (mode === "repeat" ? "따라하기" : "소리 퀴즈");

  // answerRecords: total 개 — 오답(wrongItems + 부족분 자리표시) → 정답
  const answerRecords = [];
  let idx = 0;
  for (const w of wrongItems.slice(0, total)) {
    idx += 1;
    answerRecords.push({
      questionIndex: idx,
      questionType,
      prompt: String((w && w.item) || "").slice(0, 120),
      correctAnswer: String((w && w.answer) || "").slice(0, 80),
      userAnswer: String((w && w.given) || "").slice(0, 80),
      isCorrect: false,
      timeSpentSeconds: perSec,
      answeredAt: endedAt,
    });
  }
  const extraWrong = Math.min(Math.max(0, wrong - answerRecords.length), Math.max(0, total - answerRecords.length));
  for (let i = 0; i < extraWrong; i += 1) {
    idx += 1;
    answerRecords.push({
      questionIndex: idx,
      questionType,
      prompt: rowPrompt,
      correctAnswer: "정답",
      userAnswer: "",
      isCorrect: false,
      timeSpentSeconds: perSec,
      answeredAt: endedAt,
    });
  }
  while (answerRecords.length < total) {
    idx += 1;
    answerRecords.push({
      questionIndex: idx,
      questionType,
      prompt: rowPrompt,
      correctAnswer: "정답",
      userAnswer: "정답",
      isCorrect: true,
      timeSpentSeconds: perSec,
      answeredAt: endedAt,
    });
  }

  return {
    gameType: HANGUL_ROULETTE_GAME_TYPE,
    difficulty: mode,
    totalQuestions: total,
    score,
    correctCount: correct,
    wrongCount: wrong,
    accuracy,
    durationSec,
    startedAt,
    endedAt,
    clientSessionId: `hangul-roulette-${mode}-${nowMs}-${Math.floor(rand() * 1e9).toString(36).slice(0, 6)}`,
    clientLearningSessionId: `hangul-roulette-learning-${nowMs}`,
    answerRecords,
  };
}
