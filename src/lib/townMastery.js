// 🧠 미니 서울 v2.3.0 — 오답 맞춤 학습(간격 반복) · 보상 차감 없는 시도별 보상 · Lv.2 랜덤 변형 해금
//   · 이 기기의 localStorage(kcf_town_mastery_v1)에만 저장한다 — 서버 0 · ₩0 · IP·이름·이메일 등 개인정보 0
//     → 공식 배틀링고 랭킹·점수와는 완전히 분리된 혼자 쓰는 학습 기록이다
//   · 기존 쌀알(kcf_miniroom_v1.rice)에서 절대 빼지 않는다:
//     성공했을 때만 시도 횟수에 따라 1번째 10🍚 → 2번째 6🍚 → 3번째부터 3🍚 → 오늘 이미 성공했으면 연습 0🍚
//     (Lv.2 랜덤 변형 성공은 ×1.5 → 15 / 9 / 5🍚)
//   · 마스터 졸업: 첫 시도 정답을 2번 연속(streak >= 2) 맞히면 mastered: true — 🎓 마스터!
//     · 틀리면 streak = 0 · needsReview = true · nextReviewAt = now → 다음에 바로 맨 앞에 다시 나온다
//     · 마스터한 문제는 nextReviewAt = +2일, 그 다음 복습 통과부터 +7일 간격
//   · 맞춤 정렬(sortScenariosForUser): ⭐ 복습 → ✨ 새 문제 → 🔄 다시 볼 시간(마스터+복습일) → 🎓/🎲 마스터
//   · 저장이 깨져 있어도(JSON 오류·이상한 값) 빈 기록으로 안전하게 되살아난다 (loadMastery 는 절대 throw 하지 않는다)

export const MASTERY_STORAGE_KEY = 'kcf_town_mastery_v1';
export const MASTERY_VERSION = 1;

// 💰 보상 단계 — 1번째 성공 10🍚 · 2번째 6🍚 · 3번째부터 3🍚 · 오늘 이미 성공 = 연습 0🍚
export const REWARD_TIERS = Object.freeze([10, 6, 3]);
export const REWARD_FIRST = REWARD_TIERS[0];
export const REWARD_SECOND = REWARD_TIERS[1];
export const REWARD_THIRD = REWARD_TIERS[2];
export const REWARD_PRACTICE = 0;
export const LV2_REWARD_MULTIPLIER = 1.5;
export const GRADUATE_STREAK = 2;

// 📅 복습 간격 (마스터 졸업 뒤 +2일 → 그 다음 복습 통과부터 +7일)
export const REVIEW_FIRST_DAYS = 2;
export const REVIEW_NEXT_DAYS = 7;
export const DAY_MS = 24 * 60 * 60 * 1000;
export const MASTERY_ITEMS_MAX = 2000;

export const PRACTICE_LINE = '연습 완료! 다음 새 문제 도전!';
export const MASTER_LINE = '🎓 마스터!';

// 질문 탭에 붙는 작은 귀여운 상태 스티커 — 한 문제에 딱 하나
export const BADGE = Object.freeze({
  review: Object.freeze({ key: 'review', emoji: '⭐', label: '복습 필요' }),
  fresh: Object.freeze({ key: 'fresh', emoji: '✨', label: '새 문제' }),
  mastered: Object.freeze({ key: 'mastered', emoji: '🎓', label: '마스터' }),
  lv2: Object.freeze({ key: 'lv2', emoji: '🎲', label: 'Lv.2 랜덤 도전' }),
  due: Object.freeze({ key: 'due', emoji: '🔄', label: '다시 볼 시간' }),
});

// 이 기기의 오늘 날짜 키(로컬 기준 YYYY-MM-DD) — miniroom.dayKey 와 같은 규칙
export function masteryDayKey(d = new Date()) {
  const dt = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(dt.getTime())) return '';
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

export function emptyRecords() {
  return { v: MASTERY_VERSION, items: {} };
}

const numFloor = (v, lo = 0, hi = Number.MAX_SAFE_INTEGER) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return lo;
  return Math.max(lo, Math.min(hi, Math.floor(n)));
};

function cleanId(id) {
  const s = String(id ?? '').trim();
  if (!s || s.length > 80) return '';
  if (!/^[a-zA-Z0-9_-]+$/.test(s)) return '';
  if (s === '__proto__' || s === 'constructor' || s === 'prototype') return '';
  return s;
}

// 저장된 문제 기록 하나를 안전하게 정리한다(이상한 값이면 null → 버림)
export function cleanItem(id, raw) {
  const key = cleanId(id);
  if (!key || !raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = {
    id: key,
    shopId: typeof raw.shopId === 'string' ? raw.shopId.slice(0, 40) : '',
    attempts: numFloor(raw.attempts, 0, 1e6),
    wrongCount: numFloor(raw.wrongCount, 0, 1e6),
    streak: numFloor(raw.streak, 0, 1e6),
    mastered: raw.mastered === true,
    level: Number(raw.level) >= 2 ? 2 : 1,
    lastAt: numFloor(raw.lastAt, 0, 1e15),
    nextReviewAt: numFloor(raw.nextReviewAt, 0, 1e15),
    needsReview: raw.needsReview === true,
    passCount: numFloor(raw.passCount, 0, 1e6),
    passDay: typeof raw.passDay === 'string' && raw.passDay ? raw.passDay.slice(0, 10) : null,
    day: typeof raw.day === 'string' && raw.day ? raw.day.slice(0, 10) : null,
    triesToday: numFloor(raw.triesToday, 0, 1e6),
    roundTries: numFloor(raw.roundTries, 0, 1e6),
    reviewPasses: numFloor(raw.reviewPasses, 0, 1e6),
    masteredAt: numFloor(raw.masteredAt, 0, 1e15),
    lastReward: numFloor(raw.lastReward, 0, 1e6),
  };
  if (rec.wrongCount > rec.attempts) rec.wrongCount = rec.attempts;
  if (rec.passCount > rec.attempts) rec.passCount = rec.attempts;
  if (rec.streak > rec.passCount) rec.streak = rec.passCount;
  if (!rec.mastered) rec.level = 1;
  if (rec.attempts === 0) {
    rec.wrongCount = 0;
    rec.passCount = 0;
    rec.streak = 0;
    rec.needsReview = false;
  }
  return rec;
}

// 어떤 모양이 들어와도 { v:1, items:{...} } 로 돌려준다(깨진 기록 복구)
export function normalizeRecords(raw) {
  const out = emptyRecords();
  if (!raw || typeof raw !== 'object') return out;
  const src = raw.items && typeof raw.items === 'object' && !Array.isArray(raw.items) ? raw.items : null;
  if (!src) return out;
  const entries = Object.entries(src).slice(0, MASTERY_ITEMS_MAX);
  for (const [id, item] of entries) {
    const rec = cleanItem(id, item);
    if (rec) out.items[rec.id] = rec;
  }
  return out;
}

// localStorage 에서 읽기 — 깨진 JSON·접근 불가·용량 문제도 전부 빈 기록으로 복구한다
export function loadMastery(storage) {
  try {
    const st = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!st || typeof st.getItem !== 'function') return emptyRecords();
    const raw = st.getItem(MASTERY_STORAGE_KEY);
    if (!raw) return emptyRecords();
    return normalizeRecords(JSON.parse(raw));
  } catch {
    return emptyRecords();
  }
}

export function saveMastery(records, storage) {
  try {
    const st = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!st || typeof st.setItem !== 'function') return false;
    st.setItem(MASTERY_STORAGE_KEY, JSON.stringify(normalizeRecords(records)));
    return true;
  } catch {
    return false;
  }
}

// records({v,items}) 또는 items 맵 어느 쪽이 와도 문제 기록 맵을 돌려준다
export function itemsOf(records) {
  if (!records || typeof records !== 'object') return {};
  if (records.items && typeof records.items === 'object' && !Array.isArray(records.items)) return records.items;
  return records;
}

export function getItem(records, id) {
  const items = itemsOf(records);
  return (id && items[id]) || null;
}

function triesOnDay(rec, dayKey) {
  if (!rec || rec.day !== dayKey) return 0;
  return Math.max(0, Number(rec.triesToday) || 0);
}

// 지금 이 문제에 성공하면 받을 쌀알 미리보기 — 틀려도 절대 줄지 않는다 (10 → 6 → 3 → 연습 0)
//   · tryNo = 오늘 이 문제에 도전하는 순번(1이면 첫 시도)
//   · passedToday = 오늘 이미 이 문제를 성공했으면 연습 모드(0🍚 + "연습 완료! 다음 새 문제 도전!")
export function rewardPreview(rec, opts = {}) {
  const dayKey = opts.dayKey || '';
  const isLv2 = opts.isLv2 === true;
  const tryNo = triesOnDay(rec, dayKey) + 1;
  const passedToday = Boolean(rec && dayKey && rec.passDay === dayKey);
  if (passedToday) {
    return {
      amount: REWARD_PRACTICE,
      tryNo,
      practice: true,
      tier: 'practice',
      isLv2,
      label: '연습 성공 +0🍚',
      note: PRACTICE_LINE,
    };
  }
  const base = REWARD_TIERS[Math.min(tryNo - 1, REWARD_TIERS.length - 1)];
  const amount = isLv2 ? Math.round(base * LV2_REWARD_MULTIPLIER) : base;
  const tier = tryNo === 1 ? 'first' : tryNo === 2 ? 'second' : 'third';
  return {
    amount,
    tryNo,
    practice: false,
    tier,
    isLv2,
    label: `이번 성공 +${amount}🍚`,
    note: tryNo === 1 ? '한 번에 성공하면 보너스!' : '틀려도 쌀알은 줄지 않아요. 다시 도전!',
  };
}

// 문제 하나에 답한 결과를 기록에 반영한다 (순수 함수 — 원본 records 는 건드리지 않는다)
//   · ok=false: wrongCount+1 · streak=0 · needsReview=true · nextReviewAt=now · 보상 0 (쌀알 차감 없음)
//   · ok=true : 시도 순번에 따라 10/6/3🍚 (Lv.2 는 ×1.5) · 오늘 이미 성공했으면 연습 0🍚
//               · 첫 시도 정답 2번 연속 → mastered:true · level:2 · nextReviewAt=+2일 (graduated:true)
//               · 마스터 뒤 복습 첫 통과 → nextReviewAt=+7일 (졸업 당일 Lv.2 도전은 복습 통과로 세지 않는다)
export function applyAttempt(records, opts = {}) {
  const id = cleanId(opts.id);
  const now = Number.isFinite(Number(opts.now)) ? Number(opts.now) : Date.now();
  const dayKey = opts.dayKey || masteryDayKey(new Date(now));
  const ok = opts.ok === true;
  const isLv2 = opts.isLv2 === true;
  const base = normalizeRecords(records);
  if (!id) return { records: base, item: null, reward: { amount: 0, tryNo: 0, practice: false, tier: 'invalid', isLv2 }, graduated: false, leveledUp: false };

  const prev = base.items[id] || null;
  const rec = prev
    ? { ...prev }
    : {
        id,
        shopId: typeof opts.shopId === 'string' ? opts.shopId.slice(0, 40) : '',
        attempts: 0,
        wrongCount: 0,
        streak: 0,
        mastered: false,
        level: 1,
        lastAt: 0,
        nextReviewAt: 0,
        needsReview: false,
        passCount: 0,
        passDay: null,
        day: dayKey,
        triesToday: 0,
        roundTries: 0,
        reviewPasses: 0,
        masteredAt: 0,
        lastReward: 0,
      };

  if (rec.day !== dayKey) {
    rec.day = dayKey;
    rec.triesToday = 0;
  }
  const tryNo = rec.triesToday + 1;
  rec.triesToday = tryNo;
  rec.attempts += 1;
  rec.lastAt = now;

  let reward = { amount: 0, tryNo, practice: false, tier: 'retry', isLv2 };
  let graduated = false;
  let leveledUp = false;

  if (ok) {
    const passedToday = rec.passDay === dayKey;
    if (passedToday) {
      reward = { amount: REWARD_PRACTICE, tryNo, practice: true, tier: 'practice', isLv2 };
    } else {
      const baseAmt = REWARD_TIERS[Math.min(tryNo - 1, REWARD_TIERS.length - 1)];
      reward = {
        amount: isLv2 ? Math.round(baseAmt * LV2_REWARD_MULTIPLIER) : baseAmt,
        tryNo,
        practice: false,
        tier: tryNo === 1 ? 'first' : tryNo === 2 ? 'second' : 'third',
        isLv2,
      };
    }
    rec.passCount += 1;
    rec.needsReview = false;
    rec.passDay = dayKey;
    // '첫 시도 정답' = 이번 라운드(직전 성공 이후)에 틀린 적 없이 한 번에 맞힘
    const firstTry = (rec.roundTries || 0) === 0;
    rec.roundTries = 0;
    rec.streak = firstTry ? rec.streak + 1 : 0;

    if (!rec.mastered) {
      if (rec.streak >= GRADUATE_STREAK) {
        // 🎓 졸업 — 🎲 Lv.2 랜덤 변형 해금, +2일 뒤 첫 복습
        rec.mastered = true;
        rec.level = 2;
        rec.reviewPasses = 0;
        rec.masteredAt = now;
        rec.nextReviewAt = now + REVIEW_FIRST_DAYS * DAY_MS;
        // 같은 날 바로 Lv.2 랜덤 도전을 이어 할 수 있게 오늘 성공/시도 기록은 새로 연다
        rec.passDay = null;
        rec.triesToday = 0;
        rec.roundTries = 0;
        rec.day = dayKey;
        graduated = true;
        leveledUp = true;
      } else {
        // 첫 시도 정답 1번 — 아직 마스터 전, 내일 다시 만난다
        rec.nextReviewAt = now + DAY_MS;
      }
    } else if (rec.masteredAt && now - rec.masteredAt < DAY_MS) {
      // 졸업한 날 바로 이어 한 Lv.2 랜덤 도전 — 복습 간격(+2일)은 그대로 둔다
      rec.nextReviewAt = rec.masteredAt + REVIEW_FIRST_DAYS * DAY_MS;
    } else {
      // 마스터한 문제의 복습 통과 → 다음 복습은 +7일 뒤
      rec.reviewPasses += 1;
      rec.nextReviewAt = now + REVIEW_NEXT_DAYS * DAY_MS;
    }
  } else {
    // 아쉬움 — 쌀알은 그대로! 기존 쌀알을 빼지 않는다. 다음에 바로 다시 나온다
    rec.wrongCount += 1;
    rec.streak = 0;
    rec.roundTries = (rec.roundTries || 0) + 1;
    rec.needsReview = true;
    rec.nextReviewAt = now;
    reward = { amount: 0, tryNo, practice: false, tier: 'retry', isLv2 };
  }

  rec.lastReward = reward.amount;
  const items = { ...base.items, [id]: rec };
  return { records: { v: MASTERY_VERSION, items }, item: rec, reward, graduated, leveledUp };
}

// 문제 탭에 붙는 스티커 하나 고르기 — ⭐ 복습 · ✨ 새 문제 · 🎓 마스터 · 🎲 Lv.2 랜덤 도전 · 🔄 다시 볼 시간
export function badgeFor(rec, opts = {}) {
  const now = Number.isFinite(Number(opts.now)) ? Number(opts.now) : Date.now();
  const hasVariation = opts.hasVariation === true;
  if (!rec || !rec.attempts) return BADGE.fresh;
  if (rec.needsReview || (rec.wrongCount > 0 && !rec.mastered)) return BADGE.review;
  if (rec.mastered) {
    if (rec.nextReviewAt > 0 && rec.nextReviewAt <= now) return BADGE.due;
    if (hasVariation && rec.level >= 2) return BADGE.lv2;
    return BADGE.mastered;
  }
  return BADGE.fresh;
}

// 맞춤 정렬 우선순위 — ① ⭐ 복습(틀렸고 아직 마스터 전 / needsReview) ② ✨ 새 문제 ③ 🔄 다시 볼 시간(마스터+복습일) ④ 마스터·학습 중
export function masteryPriority(rec, now = Date.now()) {
  if (!rec || !rec.attempts) return 2;
  if (rec.needsReview || (rec.wrongCount > 0 && !rec.mastered)) return 1;
  if (rec.mastered && rec.nextReviewAt > 0 && rec.nextReviewAt <= now) return 3;
  return 4;
}

// 내가 틀린 문제·새 문제·복습 시간이 된 문제부터 보여 주도록 시나리오를 정렬한다(원본 배열은 그대로)
export function sortScenariosForUser(scenarios, records, now = Date.now()) {
  const list = Array.isArray(scenarios) ? scenarios : [];
  const items = itemsOf(records);
  const at = Number.isFinite(Number(now)) ? Number(now) : Date.now();
  return list
    .map((s, i) => ({ s, i, p: masteryPriority(s && items[s.id], at) }))
    .sort((a, b) => (a.p - b.p) || (a.i - b.i))
    .map((x) => x.s);
}

// 가게(또는 전체)의 한 줄 요약 — ✨ 새 4 · ⭐ 복습 2 · 🎓 마스터 1
//   · opts.scenarios 를 주면 그 문제 목록 기준(새 문제까지 셈), 없으면 저장된 기록 기준
//   · opts.shopId 로 가게 하나만 볼 수 있다
export function getMasterySummary(records, opts = {}) {
  const items = itemsOf(records);
  const now = Number.isFinite(Number(opts.now)) ? Number(opts.now) : Date.now();
  const shopId = opts.shopId || '';
  const variationIds = opts.variationIds instanceof Set ? opts.variationIds : Array.isArray(opts.variationIds) ? new Set(opts.variationIds) : null;
  let ids;
  if (Array.isArray(opts.scenarios) && opts.scenarios.length) {
    ids = opts.scenarios.map((s) => (typeof s === 'string' ? s : s && s.id)).filter(Boolean);
  } else {
    ids = Object.keys(items);
  }
  let newCount = 0;
  let reviewCount = 0;
  let masteredCount = 0;
  let learningCount = 0;
  const seen = new Set();
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const rec = items[id] || null;
    if (shopId) {
      const recShop = rec && rec.shopId ? rec.shopId : '';
      const scShop = opts.scenarios && opts.scenarios.find && typeof opts.scenarios.find === 'function' ? (opts.scenarios.find((s) => s && s.id === id) || {}).shopId : '';
      if (recShop && recShop !== shopId) continue;
      if (!recShop && scShop && scShop !== shopId) continue;
    }
    const b = badgeFor(rec, { hasVariation: Boolean(variationIds && variationIds.has(id)), now });
    if (!rec || !rec.attempts) newCount += 1;
    else if (b === BADGE.review) reviewCount += 1;
    else if (rec.mastered) masteredCount += 1;
    else learningCount += 1;
  }
  return { newCount, reviewCount, masteredCount, learningCount, totalCount: newCount + reviewCount + masteredCount + learningCount };
}

// 요약 한 줄 문구 — 작은 스티커 줄에 그대로 쓴다
export function summaryLine(summary) {
  const s = summary || {};
  return `✨ 새 ${s.newCount || 0} · ⭐ 복습 ${s.reviewCount || 0} · 🎓 마스터 ${s.masteredCount || 0}`;
}
