// 🃏 2026-12-26 고스톱 손맛 — 정답 순간 탁 붙는 점수 팝업(+10 · 연속 콤보)을 계산하는 순수 함수.
//   · GameStageShell 이 받는 score / correctCount / wrongCount 변화만 보고 판단한다 —
//     게임 러너·채점·자동 진행 타이머는 건드리지 않는다.
//   · 점수 변화가 없거나 다시 시작(correctCount 가 줄어듦)하면 조용히 기본 상태로 돌아간다.

export function createScorePopState() {
  return { primed: false, score: 0, correctCount: 0, wrongCount: 0, combo: 0 };
}

/**
 * @param {{primed:boolean, score:number, correctCount:number, wrongCount:number, combo:number}} prev
 * @param {{score?:number|null, correctCount?:number|null, wrongCount?:number|null}} current
 * @returns {{state:object, pop:null|{points:number, combo:number}}}
 */
export function stepScorePop(prev, current) {
  const state = prev && typeof prev === "object" ? { ...createScorePopState(), ...prev } : createScorePopState();
  const hasCorrect = current && current.correctCount != null && Number.isFinite(Number(current.correctCount));
  if (!hasCorrect) return { state, pop: null };

  const score = Number(current.score) || 0;
  const correctCount = Number(current.correctCount) || 0;
  const wrongCount = Number(current.wrongCount) || 0;

  if (!state.primed) {
    return { state: { primed: true, score, correctCount, wrongCount, combo: 0 }, pop: null };
  }

  // 새 판(다시 하기) 또는 첫 문제 전환 — 기록이 뒤로 가면 콤보를 끊고 기준만 새로 잡는다.
  if (correctCount < state.correctCount || wrongCount < state.wrongCount) {
    return { state: { primed: true, score, correctCount, wrongCount, combo: 0 }, pop: null };
  }

  const deltaCorrect = correctCount - state.correctCount;
  const deltaWrong = wrongCount - state.wrongCount;
  const deltaScore = score - state.score;

  if (deltaCorrect > 0) {
    const combo = state.combo + deltaCorrect;
    const points = deltaScore > 0 ? deltaScore : 10 * deltaCorrect;
    return {
      state: { primed: true, score, correctCount, wrongCount, combo },
      pop: { points, combo },
    };
  }

  if (deltaWrong > 0) {
    return { state: { primed: true, score, correctCount, wrongCount, combo: 0 }, pop: null };
  }

  return { state: { primed: true, score, correctCount, wrongCount, combo: state.combo }, pop: null };
}
