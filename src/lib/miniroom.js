// 🍚 싸이월드 픽셀 미니룸 — 순수 로직(레벨·쌀알 적립·소품 구매·방명록) v1.1.95
//
// · 100% 무료 · 현금 결제 0 · 서버 호출 0 — 모든 상태는 이 기기(localStorage)에만 저장된다.
// · 쌀알 🍚은 방 꾸미기·뱃지 전용 무료 포인트이며 현금·상품권으로 전환되지 않는다.
// · 브라우저 전역(localStorage 등)은 함수 안에서만 쓰고, 순수 함수는 Node 테스트에서 그대로 import 한다.

import {
  MINIROOM_PROPS,
  MINIROOM_PROP_MAP,
  MINIROOM_PRESETS,
  MINIROOM_MESSAGE_MAX,
  MINIROOM_WELCOME_OWNED,
  MINIROOM_WELCOME_PLACED,
} from '../data/miniroomData.js';

export const MINIROOM_STORAGE_KEY = 'kcf_miniroom_v1';
export const MINIROOM_INITIAL_RICE = 30;
export const QUIZ_DAILY_MAX = 5;
export const QUIZ_REWARD = 10;
export const ATTEND_REWARD = 20;
export const STREAK3_REWARD = 30;
export const GUESTBOOK_MAX_PER_ROOM = 30;
export const GUESTBOOK_TEXT_MAX = 40;

export const RICE_SAFETY_LINE = '쌀알 🍚은 방 꾸미기·뱃지 전용 무료 포인트이며 현금·상품권으로 전환되지 않습니다.';
export const RICE_SAFETY_LINE_EN = 'Rice points are free in-app points for room items only and have no cash value.';

// 한국어 지식 레벨 5단계 — 누적 쌀알(지식 점수) 기준
export const MINIROOM_LEVELS = [
  { level: 1, name: '새싹', emoji: '🌱', min: 0, next: 100 },
  { level: 2, name: '도전자', emoji: '💪', min: 100, next: 250 },
  { level: 3, name: '대화러', emoji: '💬', min: 250, next: 500 },
  { level: 4, name: '유창러', emoji: '🌟', min: 500, next: 900 },
  { level: 5, name: '한국어 도사', emoji: '🏆', min: 900, next: null },
];

export function levelFor(score) {
  const s = Math.max(0, Math.floor(Number(score) || 0));
  let cur = MINIROOM_LEVELS[0];
  for (const l of MINIROOM_LEVELS) if (s >= l.min) cur = l;
  const isMax = cur.next == null;
  const pct = isMax ? 100 : Math.max(0, Math.min(100, Math.round(((s - cur.min) / (cur.next - cur.min)) * 100)));
  const remain = isMax ? 0 : Math.max(0, cur.next - s);
  return { ...cur, score: s, pct, remain, isMax, label: `Lv.${cur.level} ${cur.name}` };
}

// 이 기기의 오늘 날짜(로컬 기준 YYYY-MM-DD)
export function dayKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

// 'YYYY-MM-DD' 의 전날 키
export function prevDayKey(key) {
  const [y, m, d] = String(key || '').split('-').map(Number);
  if (!y || !m || !d) return '';
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() - 1);
  return dayKey(dt);
}

export function defaultState() {
  return {
    v: 1,
    rice: MINIROOM_INITIAL_RICE,
    lifetime: MINIROOM_INITIAL_RICE,
    owned: [...MINIROOM_WELCOME_OWNED],
    placed: MINIROOM_WELCOME_PLACED.map((p) => ({ ...p })),
    message: MINIROOM_PRESETS[0],
    char: 'char-hanbok',
    guestbooks: {},
    cheers: {},
    streak: 0,
    lastAttendDay: null,
    quizDay: null,
    quizCount: 0,
    visited: [],
  };
}

const clampNum = (v, lo, hi, fallback) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(lo, Math.min(hi, Math.round(n * 10) / 10));
};

// 저장된 값이 깨져 있어도 안전하게 기본값과 합친다.
export function normalizeState(raw) {
  const base = defaultState();
  if (!raw || typeof raw !== 'object') return base;
  const out = { ...base };
  if (Number.isFinite(Number(raw.rice))) out.rice = Math.max(0, Math.floor(Number(raw.rice)));
  if (Number.isFinite(Number(raw.lifetime))) out.lifetime = Math.max(0, Math.floor(Number(raw.lifetime)));
  else out.lifetime = out.rice;
  if (Array.isArray(raw.owned)) out.owned = [...new Set(raw.owned.filter((id) => MINIROOM_PROP_MAP[id]))];
  if (Array.isArray(raw.placed)) {
    const seen = new Set();
    out.placed = raw.placed
      .filter((p) => p && MINIROOM_PROP_MAP[p.id] && !seen.has(p.id) && seen.add(p.id))
      .map((p) => ({ id: p.id, x: clampNum(p.x, 5, 95, 50), y: clampNum(p.y, 30, 95, 70) }));
  }
  if (typeof raw.message === 'string' && raw.message.trim()) out.message = sliceChars(raw.message.trim(), MINIROOM_MESSAGE_MAX);
  if (raw.char === 'char-hoodie' || raw.char === 'char-hanbok') out.char = raw.char;
  if (raw.guestbooks && typeof raw.guestbooks === 'object') out.guestbooks = raw.guestbooks;
  if (raw.cheers && typeof raw.cheers === 'object') out.cheers = raw.cheers;
  if (Number.isFinite(Number(raw.streak))) out.streak = Math.max(0, Math.floor(Number(raw.streak)));
  if (typeof raw.lastAttendDay === 'string') out.lastAttendDay = raw.lastAttendDay;
  if (typeof raw.quizDay === 'string') out.quizDay = raw.quizDay;
  if (Number.isFinite(Number(raw.quizCount))) out.quizCount = Math.max(0, Math.floor(Number(raw.quizCount)));
  if (Array.isArray(raw.visited)) out.visited = raw.visited.filter((x) => typeof x === 'string');
  return out;
}

export function loadMiniroomState(storage) {
  try {
    const st = storage || (typeof window !== 'undefined' ? window.localStorage : null);
    if (!st) return defaultState();
    const raw = st.getItem(MINIROOM_STORAGE_KEY);
    if (!raw) return defaultState();
    return normalizeState(JSON.parse(raw));
  } catch {
    return defaultState();
  }
}

export function saveMiniroomState(state, storage) {
  try {
    const st = storage || (typeof window !== 'undefined' ? window.localStorage : null);
    if (!st) return false;
    st.setItem(MINIROOM_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function sliceChars(text, max) {
  const arr = Array.from(String(text ?? '').trim());
  return arr.slice(0, max).join('');
}

// 쌀알 적립 — 잔액(rice)과 누적 지식 점수(lifetime)가 함께 오른다.
export function grantRice(state, amount) {
  const add = Math.max(0, Math.floor(Number(amount) || 0));
  return { ...state, rice: state.rice + add, lifetime: state.lifetime + add };
}

// 📅 오늘 출석 — 하루 1번 +20🍚, 연속 3일째마다 보너스 +30🍚
export function claimAttendance(state, today) {
  if (state.lastAttendDay === today) return { ok: false, reason: 'done', state };
  const streak = state.lastAttendDay && state.lastAttendDay === prevDayKey(today) ? state.streak + 1 : 1;
  const streakBonus = streak > 0 && streak % 3 === 0 ? STREAK3_REWARD : 0;
  const bonus = ATTEND_REWARD + streakBonus;
  const next = grantRice({ ...state, streak, lastAttendDay: today }, bonus);
  return { ok: true, bonus, streak, streakBonus, state: next };
}

// ⚡ 오늘의 1문제 정답 — 하루 최대 5번, 문제당 +10🍚
export function quizStatus(state, today) {
  const count = state.quizDay === today ? state.quizCount : 0;
  return { count, max: QUIZ_DAILY_MAX, left: Math.max(0, QUIZ_DAILY_MAX - count) };
}

export function answerQuiz(state, today) {
  const count = state.quizDay === today ? state.quizCount : 0;
  if (count >= QUIZ_DAILY_MAX) return { ok: false, reason: 'limit', state };
  const next = grantRice({ ...state, quizDay: today, quizCount: count + 1 }, QUIZ_REWARD);
  return { ok: true, reward: QUIZ_REWARD, state: next };
}

// 🛍️ 소품 구매 — 쌀알을 쓰면 잔액만 줄고 누적 지식 점수(lifetime)는 그대로다.
export function buyProp(state, propId) {
  const prop = MINIROOM_PROP_MAP[propId];
  if (!prop) return { ok: false, reason: 'unknown', state };
  if (state.owned.includes(propId)) return { ok: false, reason: 'owned', state };
  if (state.rice < prop.price) return { ok: false, reason: 'poor', state };
  const next = { ...state, rice: state.rice - prop.price, owned: [...state.owned, propId] };
  if (!next.placed.some((p) => p.id === propId)) next.placed = [...next.placed, { id: propId, x: prop.def.x, y: prop.def.y }];
  return { ok: true, state: next };
}

// 보유한 소품을 방에 놓기 / 빼기 토글
export function togglePlacement(state, propId) {
  if (!state.owned.includes(propId)) return { ok: false, reason: 'not-owned', state };
  const exists = state.placed.some((p) => p.id === propId);
  if (exists) {
    return { ok: true, placed: false, state: { ...state, placed: state.placed.filter((p) => p.id !== propId) } };
  }
  const prop = MINIROOM_PROP_MAP[propId];
  return { ok: true, placed: true, state: { ...state, placed: [...state.placed, { id: propId, x: prop.def.x, y: prop.def.y }] } };
}

// 드래그·터치 이동 — 무대 기준 % 위치(바닥 안쪽으로만)
export function moveProp(state, propId, x, y) {
  if (!state.placed.some((p) => p.id === propId)) return state;
  const nx = clampNum(x, 14, 86, 50);
  const ny = clampNum(y, 48, 90, 72);
  return { ...state, placed: state.placed.map((p) => (p.id === propId ? { ...p, x: nx, y: ny } : p)) };
}

// 맨 앞으로 가져오기 — placed 배열 맨 뒤 = 가장 앞(z-order)
export function bringPropToFront(state, propId) {
  const hit = state.placed.find((p) => p.id === propId);
  if (!hit) return state;
  return { ...state, placed: [...state.placed.filter((p) => p.id !== propId), hit] };
}

export function setMiniroomMessage(state, text) {
  return { ...state, message: sliceChars(text, MINIROOM_MESSAGE_MAX) };
}

export function setMiniroomChar(state, char) {
  return char === 'char-hoodie' || char === 'char-hanbok' ? { ...state, char } : state;
}

export function guestbookEntriesFor(state, roomId, seeds = []) {
  const mine = Array.isArray(state.guestbooks[roomId]) ? state.guestbooks[roomId] : [];
  return [...mine, ...seeds];
}

export function addGuestbookEntry(state, roomId, text, name = '나') {
  const clean = sliceChars(text, GUESTBOOK_TEXT_MAX);
  if (!clean) return { ok: false, reason: 'empty', state };
  const cur = Array.isArray(state.guestbooks[roomId]) ? state.guestbooks[roomId] : [];
  const entry = { key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name, text: clean, ts: Date.now() };
  const next = [entry, ...cur].slice(0, GUESTBOOK_MAX_PER_ROOM);
  return { ok: true, entry, state: { ...state, guestbooks: { ...state.guestbooks, [roomId]: next } } };
}

export function cheerCountFor(state, roomId, base = 0) {
  const add = Number(state.cheers[roomId]) || 0;
  return Math.max(0, Math.floor(base)) + add;
}

export function addCheer(state, roomId) {
  const cur = Number(state.cheers[roomId]) || 0;
  return { ok: true, state: { ...state, cheers: { ...state.cheers, [roomId]: cur + 1 } } };
}

export function markVisited(state, roomId) {
  if (!roomId || state.visited.includes(roomId)) return state;
  return { ...state, visited: [...state.visited, roomId] };
}

export function propCount(state) {
  return MINIROOM_PROPS.filter((p) => state.owned.includes(p.id)).length;
}
