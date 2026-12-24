/**
 * choiceSpread.js — 객관식 보기 순서 셔플 + 정답 위치 균형 배치 (순수 함수 · 브라우저·노드 공용 · ₩0)
 *
 * 왜 필요한가
 *   · 문제은행(koreanTopikQuestions.js · kcf-bank/listening.json · kcf-bank/fill_blank.json)은
 *     정답이 늘 options[0](①)에 들어 있다. 그대로 출제하면 시험 내내 정답이 ①에 몰린다.
 *   · 그래서 문항마다 보기를 Fisher–Yates 로 섞되, 정답 위치는 ①~④에 고르게 퍼뜨린다
 *     (한 위치가 45% 를 넘지 않고, 같은 번호가 5개 넘게 연달아 나오지 않는다).
 *
 * 지켜지는 것
 *   · 정답은 문자열(q.answer)로 판정한다 — options 배열만 새 순서로 바꾸므로 채점·OMR·해설은 그대로 맞는다.
 *   · rand 를 주입받는다 — 모의시험은 seed 기반 rnd(mulberry32)를 넘겨 같은 seed → 같은 보기 순서(새로고침·이어 풀기 안정).
 *   · "위 모두", "①과 ② 모두 맞다" 처럼 번호·위치를 가리키는 보기가 섞여 있으면 그 문항은 순서를 고정한다.
 */

/** 위치를 가리키는 보기(섞으면 뜻이 바뀌는 보기) */
const POSITIONAL_OPTION_RE = /^(위\s*(의\s*)?모두|모두\s*(맞|옳|해당|정답|고르)|앞의\s*(모두|것)|보기\s*모두|전부\s*(맞|옳|해당)|①|②|③|④|ㄱ|ㄴ|ㄷ|ㄹ)\s*.{0,12}(모두|맞|옳)/;

export function isPositionalOption(opt) {
  return POSITIONAL_OPTION_RE.test(String(opt ?? "").trim());
}

/** Fisher–Yates 셔플 — 원본을 건드리지 않고 새 배열을 돌려준다 */
export function shuffleFisherYates(list, rand = Math.random) {
  const out = [...(list || [])];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function hasRunLongerThan(seq, maxRun) {
  let run = 1;
  for (let i = 1; i < seq.length; i += 1) {
    if (seq[i] === seq[i - 1]) {
      run += 1;
      if (run > maxRun) return true;
    } else {
      run = 1;
    }
  }
  return false;
}

/**
 * 정답 위치 목록 — ①~④ 횟수를 최대한 같게(max-min ≤ 1) 나누고
 * 같은 번호가 maxRun 개를 넘어 연달아 나오지 않게 다시 섞는다.
 */
export function balancedAnswerPositions(count, slotCount = 4, rand = Math.random, maxRun = 4) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (n <= 0) return [];
  const k = Math.max(2, Math.min(4, Math.floor(Number(slotCount) || 4)));
  const base = Math.floor(n / k);
  const rem = n % k;
  const make = () => {
    const counts = Array(k).fill(base);
    const pick = shuffleFisherYates([...Array(k).keys()], rand);
    pick.slice(0, rem).forEach((i) => { counts[i] += 1; });
    const bag = [];
    counts.forEach((c, i) => { for (let j = 0; j < c; j += 1) bag.push(i); });
    return shuffleFisherYates(bag, rand);
  };
  let seq = make();
  for (let tries = 0; tries < 80 && hasRunLongerThan(seq, maxRun); tries += 1) seq = make();
  if (hasRunLongerThan(seq, maxRun)) {
    // 아주 드문 경우(작은 수) — 같은 번호가 이어지면 자리를 맞바꿔 끊는다
    for (let i = 1; i < seq.length; i += 1) {
      if (seq[i] === seq[i - 1]) {
        const j = seq.findIndex((v, x) => x > i && v !== seq[i]);
        if (j > i) [seq[i], seq[j]] = [seq[j], seq[i]];
      }
    }
  }
  return seq;
}

function isChoiceQuestion(q) {
  return !!(q && Array.isArray(q.options) && q.options.length >= 2 && q.kind !== "order" && q.kind !== "writing");
}

/**
 * 객관식 문항들의 보기를 문항마다 Fisher–Yates 로 섞고,
 * 정답(q.answer)이 ①~④에 고르게 퍼지도록 위치를 잡아 준다.
 * @param {Array} questions 문항 배열
 * @param {() => number} rand 0~1 난수 함수
 * @param {{maxRun?: number}} opts
 * @returns {Array} 새 문항 객체 배열(원본 불변)
 */
export function spreadChoiceOptions(questions, rand = Math.random, opts = {}) {
  const maxRun = Number.isFinite(opts.maxRun) ? opts.maxRun : 4;
  const list = Array.isArray(questions) ? questions : [];
  const out = list.map((q) => (q && typeof q === "object" ? { ...q } : q));
  const targets = [];
  out.forEach((q, idx) => {
    if (isChoiceQuestion(q)) {
      if ((q.options || []).some(isPositionalOption)) return; // 위치를 가리키는 보기는 고정
      targets.push(idx);
    }
  });
  if (!targets.length) return out;
  const maxSlots = Math.min(4, Math.max(...targets.map((i) => out[i].options.length)));
  const positions = balancedAnswerPositions(targets.length, maxSlots, rand, maxRun);
  targets.forEach((qi, n) => {
    const q = out[qi];
    const shuffled = shuffleFisherYates(q.options, rand);
    const target = Math.min(positions[n], shuffled.length - 1);
    const ai = shuffled.indexOf(q.answer);
    if (ai >= 0 && ai !== target) {
      [shuffled[ai], shuffled[target]] = [shuffled[target], shuffled[ai]];
    }
    q.options = shuffled;
  });
  return out;
}

/** 보기 배열에서 정답이 몇 번째(0 시작)인지 — 검사·리포트용 */
export function answerPositionOf(q) {
  if (!isChoiceQuestion(q)) return -1;
  return q.options.indexOf(q.answer);
}

/** 정답 위치 분포 통계 — { counts:[a,b,c,d], maxShare, maxRun } */
export function answerPositionStats(questions) {
  const counts = [0, 0, 0, 0];
  let run = 0;
  let prev = -1;
  let maxRun = 0;
  let total = 0;
  (questions || []).forEach((q) => {
    if (!isChoiceQuestion(q)) return;
    const p = q.options.indexOf(q.answer);
    if (p < 0) return;
    counts[Math.min(3, p)] += 1;
    total += 1;
    if (p === prev) run += 1; else { run = 1; prev = p; }
    if (run > maxRun) maxRun = run;
  });
  const maxShare = total ? Math.max(...counts) / total : 0;
  return { counts, total, maxShare: Math.round(maxShare * 1000) / 1000, maxRun };
}
