/**
 * fsrsReview.js — 오답노트 망각곡선 자동 복습 (ts-fsrs / FSRS-6)
 *
 * 기존 오답노트(wrongAnswerNotebook.js)의 문항 하나하나에 '복습 카드'를 붙여,
 * FSRS 알고리즘이 정한 날짜에 다시 보여 준다.
 *  · 처음 틀린 문제        → 오늘 바로 복습 대상
 *  · 다시(Again)           → 1분 뒤 (같은 학습 세션에서 한 번 더)
 *  · 어려움(Hard)          → 5분 뒤
 *  · 좋음(Good)            → 10분 뒤 → 다음부터는 하루·며칠 단위로 늘어남
 *  · 쉬움(Easy)            → 8일 뒤부터 시작
 *
 * 저장 위치는 기존 오답노트와 같은 브라우저(localStorage)다. 서버로 보내지 않는다.
 * 카드 계산·저장이 어떤 이유로 실패해도 게임·오답노트 화면은 그대로 동작한다.
 */
import { createEmptyCard, fsrs, generatorParameters, Rating, State } from "ts-fsrs";
import { recordReviewComplete } from "./rewards.js";

export const FSRS_STORE_KEY = "kcf.fsrs.v1";
const STORE_VERSION = 1;

// 학습 단계(1분·10분)는 그대로 두고, 최대 간격은 1년으로 제한한다(오답노트 용도).
const scheduler = fsrs(
  generatorParameters({
    enable_fuzz: true,
    maximum_interval: 365,
  })
);

/** 4버튼 — 화면 순서/색/설명을 한 곳에서 관리한다. */
export const RATING_BUTTONS = [
  { key: "again", rating: Rating.Again, label: "다시", hint: "기억이 안 났어요" },
  { key: "hard", rating: Rating.Hard, label: "어려움", hint: "겨우 생각났어요" },
  { key: "good", rating: Rating.Good, label: "좋음", hint: "맞혔어요" },
  { key: "easy", rating: Rating.Easy, label: "쉬움", hint: "너무 쉬웠어요" },
];

export { Rating, State };

function safeParse(raw) {
  try {
    const parsed = JSON.parse(raw || "");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** 저장소 전체 로드. */
export function loadFsrsStore() {
  try {
    const parsed = safeParse(localStorage.getItem(FSRS_STORE_KEY));
    if (!parsed || parsed.v !== STORE_VERSION || typeof parsed.cards !== "object" || !parsed.cards) {
      return { v: STORE_VERSION, cards: {} };
    }
    return { v: STORE_VERSION, cards: parsed.cards };
  } catch {
    return { v: STORE_VERSION, cards: {} };
  }
}

function persist(store) {
  try {
    localStorage.setItem(
      FSRS_STORE_KEY,
      JSON.stringify({ v: STORE_VERSION, cards: store.cards, updatedAt: new Date().toISOString() })
    );
  } catch {
    /* 용량·프라이빗 모드 — 복습 일정은 이번 화면에서만 쓰인다 */
  }
  return store;
}

/** 저장된 직렬화 카드 → ts-fsrs Card(Date 복원). */
function toCard(raw) {
  if (!raw || typeof raw !== "object") return null;
  const due = new Date(raw.due);
  if (Number.isNaN(due.getTime())) return null;
  const lastReview = raw.last_review ? new Date(raw.last_review) : undefined;
  return {
    due,
    stability: Number(raw.stability) || 0,
    difficulty: Number(raw.difficulty) || 0,
    scheduled_days: Number(raw.scheduled_days) || 0,
    learning_steps: Number(raw.learning_steps) || 0,
    reps: Number(raw.reps) || 0,
    lapses: Number(raw.lapses) || 0,
    state: Number(raw.state) || 0,
    last_review: lastReview && !Number.isNaN(lastReview.getTime()) ? lastReview : undefined,
  };
}

/** ts-fsrs Card → 저장용(ISO 문자열). */
function fromCard(card) {
  return {
    due: card.due instanceof Date ? card.due.toISOString() : new Date(card.due).toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps || 0,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review instanceof Date ? card.last_review.toISOString() : null,
  };
}

/** 이 문항의 카드(없으면 null). */
export function getReviewCard(itemId) {
  if (!itemId) return null;
  const raw = loadFsrsStore().cards[itemId];
  return raw ? toCard(raw) : null;
}

/**
 * 오답노트 목록과 복습 카드를 맞춘다.
 *  - 새로 쌓인 오답에는 '오늘 복습할 카드'를 만든다.
 *  - 오답노트에서 지워진 문항의 카드는 함께 지운다.
 * @param {Array<{id:string,savedAt?:string}>} items
 */
export function syncReviewCards(items, now = new Date()) {
  const list = Array.isArray(items) ? items.filter((it) => it && it.id) : [];
  const store = loadFsrsStore();
  const alive = new Set(list.map((it) => it.id));
  let changed = false;

  for (const it of list) {
    if (store.cards[it.id]) continue;
    const seen = it.savedAt ? new Date(it.savedAt) : now;
    const base = Number.isNaN(seen.getTime()) ? now : seen;
    store.cards[it.id] = fromCard(createEmptyCard(base));
    changed = true;
  }
  for (const id of Object.keys(store.cards)) {
    if (!alive.has(id)) {
      delete store.cards[id];
      changed = true;
    }
  }
  if (changed) persist(store);
  return store;
}

/** 카드 하나만 지운다(문항 삭제 시). */
export function removeReviewCard(itemId) {
  const store = loadFsrsStore();
  if (itemId && store.cards[itemId]) {
    delete store.cards[itemId];
    persist(store);
  }
  return store;
}

/** 전체 복습 기록 삭제(오답노트 비우기와 함께). */
export function clearReviewStore() {
  try {
    localStorage.removeItem(FSRS_STORE_KEY);
  } catch {
    /* ignore */
  }
  return { v: STORE_VERSION, cards: {} };
}

/** 카드가 지금 복습할 때인가. */
export function isDue(card, now = new Date()) {
  if (!card) return true; // 카드가 없으면 = 아직 한 번도 복습 안 한 새 오답 → 오늘 대상
  return card.due.getTime() <= now.getTime();
}

/** 오답노트 문항 중 '지금 복습할 문제'만. (카드 없는 새 오답 포함) */
export function listDueItems(items, now = new Date()) {
  const list = Array.isArray(items) ? items : [];
  return list.filter((it) => isDue(getReviewCard(it?.id), now));
}

/** 오늘 복습할 문제 수. */
export function countDueItems(items, now = new Date()) {
  return listDueItems(items, now).length;
}

/**
 * 4버튼을 누르기 전에 "이 버튼을 누르면 다음 복습이 언제인지"를 미리 보여 준다.
 * @returns {{again:Date,hard:Date,good:Date,easy:Date}|null}
 */
export function previewSchedule(itemId, now = new Date()) {
  const card = getReviewCard(itemId) || createEmptyCard(now);
  try {
    const rec = scheduler.repeat(card, now);
    return {
      again: rec[Rating.Again].card.due,
      hard: rec[Rating.Hard].card.due,
      good: rec[Rating.Good].card.due,
      easy: rec[Rating.Easy].card.due,
    };
  } catch {
    return null;
  }
}

/**
 * 복습 결과를 반영한다.
 * @param {string} itemId 오답노트 문항 id
 * @param {number} rating Rating.Again|Hard|Good|Easy
 * @returns {{card:object|null,due:Date|null,label:string}}
 */
export function rateReviewItem(itemId, rating, now = new Date()) {
  if (!itemId) return { card: null, due: null, label: "" };
  const store = loadFsrsStore();
  const card = toCard(store.cards[itemId]) || createEmptyCard(now);
  try {
    const rec = scheduler.repeat(card, now);
    const value = rec[rating] ? rating : Rating.Good;
    const next = rec[value].card;
    store.cards[itemId] = fromCard(next);
    persist(store);
    // 🏆 학습 보상 — 오답노트 복습 1문항 완료(+8 XP · +2★ · 하루 상한 있음 · 실패해도 복습을 막지 않는다)
    try {
      const atMs = now instanceof Date ? now.getTime() : Date.now();
      recordReviewComplete(atMs);
    } catch (e) {
      /* 보상 적립 실패는 복습 흐름을 막지 않는다 */
    }
    return { card: next, due: next.due, label: formatNextDue(next.due, now) };
  } catch {
    return { card, due: card.due, label: formatNextDue(card.due, now) };
  }
}

/** 정답/오답 자동 평가 — 맞히면 '좋음', 틀리면 '다시'. */
export function autoRatingFor(outcome) {
  return outcome === "correct" ? Rating.Good : Rating.Again;
}

/** 다음 복습 시점을 사람이 읽는 말로. */
export function formatNextDue(due, now = new Date()) {
  if (!(due instanceof Date) || Number.isNaN(due.getTime())) return "";
  const diffMs = due.getTime() - now.getTime();
  if (diffMs <= 0) return "지금";
  const diffMin = Math.round(diffMs / 60000);
  if (diffMin <= 1) return "1분 뒤";
  if (diffMin < 60) return `${diffMin}분 뒤`;

  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dayDiff = Math.round((startOfDay(due) - startOfDay(now)) / 86400000);
  if (dayDiff <= 0) return "오늘";
  if (dayDiff === 1) return "내일";
  if (dayDiff < 7) return `${dayDiff}일 뒤`;
  if (due.getFullYear() === now.getFullYear()) return `${due.getMonth() + 1}월 ${due.getDate()}일`;
  return `${due.getFullYear()}년 ${due.getMonth() + 1}월 ${due.getDate()}일`;
}

/** 결과 화면·오답노트 배지에 쓰는 요약. */
export function reviewSummary(items, now = new Date()) {
  const list = Array.isArray(items) ? items : [];
  const dueList = listDueItems(list, now);
  return { total: list.length, due: dueList.length, dueItems: dueList };
}
