// 🍚 싸이월드 픽셀 미니룸 — 순수 로직(레벨·쌀알 적립·소품 구매·방명록·미니미 산책) v1.1.96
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
  MINIROOM_PET_MAP,
  MINIROOM_PET_SNACK_PRICE,
  PROPSTORE_ITEM_MAP,
  propstoreSellPrice,
  MINIROOM_ROOM_DEFAULTS,
} from '../data/miniroomData.js';
import { TOWN_REWARD_RICE, TOWN_PENALTY_RICE } from '../data/townData.js';

export const MINIROOM_STORAGE_KEY = 'kcf_miniroom_v1';
export const MINIROOM_INITIAL_RICE = 30;
export const QUIZ_DAILY_MAX = 5;
export const QUIZ_REWARD = 10;
export const ATTEND_REWARD = 20;
export const STREAK3_REWARD = 30;
export const GUESTBOOK_MAX_PER_ROOM = 30;
export const GUESTBOOK_TEXT_MAX = 40;
// 🏘️ v1.1.97 코리언클릭 타운 — 롤플레잉 성공 +15🍚 · 아쉬움 -5🍚 (쌀알은 0 아래로 내려가지 않는다) · 최근 기록 12줄
export const TOWN_LOG_MAX = 12;

// 🔍 v1.3.2 자유 탐험 — 접기 상태에서 물건·시설 핫스팟을 톡 눌러 가격·역할을 배우고 따라 말하면 +5🍚
//   · 쌀알은 기존처럼 localStorage(kcf_miniroom_v1) 미니 서울 생활 재화로만 쓰인다(공식 랭킹과 분리)
//   · 같은 물건은 하루 1번만 보상(연습·듣기는 무제한 · 중복 무한 꼼수 0) · 0 아래로 내려가지 않는 원칙 그대로
export const EXPLORE_REWARD_RICE = 5;
export const EXPLORE_KEYS_MAX = 200;
// 🎤 v2.1.0 말로 이동하기 — 말로 처음 도착한 장소마다 +5🍚 (장소별 하루 1회 · voiceNav 에만 저장 · 공식 랭킹 무변경)
export const VOICE_NAV_KEYS_MAX = 60;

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
    townLog: [],
    // 🐶🛍️ v1.3.0 — 강아지 동행 · 소품가게 (기존 세이브에 없어도 normalizeState 가 기본값으로 채운다 · 하위 호환 100%)
    pets: [],
    activePet: null,
    petSnackCount: 0,
    inventory: {},
    ownedProps: [],
    // 🔍 v1.3.2 — 자유 탐험 보상 기록(오늘 날짜 + 오늘 보상받은 물건 키 목록)
    explore: { day: null, got: [] },
    // 🎤 v2.1.0 — 말로 이동 보너스 기록(오늘 날짜 + 오늘 말로 도착한 장소 id 목록 · 장소별 하루 1회)
    voiceNav: { day: null, got: [] },
    // 🏠 v2.0.0 — 내 방 3개 확장: 1층 거실은 기존 placed, 2층 침실·옥상 테라스는 방마다 따로 배치
    roomPlaced: {
      bedroom: (MINIROOM_ROOM_DEFAULTS.bedroom || []).map((p) => ({ ...p })),
      rooftop: (MINIROOM_ROOM_DEFAULTS.rooftop || []).map((p) => ({ ...p })),
    },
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
      .map((p) => {
        // 🏠 v2.0.0 수리 — 소품은 반드시 바닥 마름모 안쪽에만 놓인다(화분 위·벽에 붕 뜨는 옛 저장값도 바닥으로 스냅)
        const c = clampPropToFloor(p.x, p.y);
        return { id: p.id, x: c.x, y: c.y };
      });
  }
  // 🏠 v2.0.0 — 2층 침실 · 옥상 테라스 배치(방마다 따로) · 없는 옛 세이브에는 첫 배치를 채운다
  if (raw.roomPlaced && typeof raw.roomPlaced === 'object' && !Array.isArray(raw.roomPlaced)) {
    const rp = {};
    for (const room of ['bedroom', 'rooftop']) {
      const arr = Array.isArray(raw.roomPlaced[room]) ? raw.roomPlaced[room] : null;
      if (!arr) {
        rp[room] = (MINIROOM_ROOM_DEFAULTS[room] || []).map((p) => ({ ...p }));
        continue;
      }
      const seen = new Set();
      rp[room] = arr
        .filter((p) => p && MINIROOM_PROP_MAP[p.id] && !seen.has(p.id) && seen.add(p.id))
        .map((p) => {
          const c = clampPropToFloor(p.x, p.y);
          return { id: p.id, x: c.x, y: c.y };
        });
    }
    out.roomPlaced = rp;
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
  // 🐶🐾 v1.3.0 — 강아지 · 간식 · 소품가게 인벤토리 (깨진 옛 데이터도 안전하게 정리)
  if (Array.isArray(raw.pets)) out.pets = [...new Set(raw.pets.filter((id) => MINIROOM_PET_MAP[id]))];
  if (typeof raw.activePet === 'string' && out.pets.includes(raw.activePet)) out.activePet = raw.activePet;
  if (Number.isFinite(Number(raw.petSnackCount))) out.petSnackCount = Math.max(0, Math.min(99, Math.floor(Number(raw.petSnackCount))));
  if (raw.inventory && typeof raw.inventory === 'object' && !Array.isArray(raw.inventory)) {
    const inv = {};
    for (const [id, n] of Object.entries(raw.inventory)) {
      const c = Math.max(0, Math.min(99, Math.floor(Number(n) || 0)));
      if (PROPSTORE_ITEM_MAP[id] && c > 0) inv[id] = c;
    }
    out.inventory = inv;
  }
  // 🔍 v1.3.2 — 자유 탐험 기록(깨진 값도 안전하게 정리 · 하루가 지나면 빈 목록으로 리셋)
  if (raw.explore && typeof raw.explore === 'object' && !Array.isArray(raw.explore)) {
    const day = typeof raw.explore.day === 'string' ? raw.explore.day : null;
    const got = Array.isArray(raw.explore.got)
      ? raw.explore.got.filter((k) => typeof k === 'string' && k && k.length <= 60).slice(0, EXPLORE_KEYS_MAX)
      : [];
    out.explore = { day, got: [...new Set(got)] };
  }
  // 🎤 v2.1.0 — 말로 이동 보너스 기록(깨진 값도 안전하게 정리 · 하루가 지나면 빈 목록으로 리셋)
  if (raw.voiceNav && typeof raw.voiceNav === 'object' && !Array.isArray(raw.voiceNav)) {
    const day = typeof raw.voiceNav.day === 'string' ? raw.voiceNav.day : null;
    const got = Array.isArray(raw.voiceNav.got)
      ? raw.voiceNav.got.filter((k) => typeof k === 'string' && k && k.length <= 40).slice(0, VOICE_NAV_KEYS_MAX)
      : [];
    out.voiceNav = { day, got: [...new Set(got)] };
  }
  const ownedPropIds = new Set();
  if (Array.isArray(raw.ownedProps)) raw.ownedProps.forEach((id) => { if (PROPSTORE_ITEM_MAP[id]) ownedPropIds.add(id); });
  Object.keys(out.inventory).forEach((id) => ownedPropIds.add(id));
  out.ownedProps = [...ownedPropIds];
  if (Array.isArray(raw.townLog)) {
    out.townLog = raw.townLog
      .filter((e) => e && typeof e === 'object')
      .slice(0, TOWN_LOG_MAX)
      .map((e) => ({
        kind: e.kind === 'spend' ? 'spend' : 'gain',
        amount: Math.max(0, Math.floor(Number(e.amount) || 0)),
        emoji: typeof e.emoji === 'string' && e.emoji ? e.emoji : '🍚',
        place: typeof e.place === 'string' ? e.place.slice(0, 30) : '',
        label: typeof e.label === 'string' ? e.label.slice(0, 40) : '',
        t: Number.isFinite(Number(e.t)) ? Number(e.t) : 0,
      }));
  }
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

// 🏘️ 타운 기록 한 줄 추가 — 최근 기록 12줄만 남긴다 (최신이 맨 앞)
export function addTownLog(state, entry) {
  const cur = Array.isArray(state.townLog) ? state.townLog : [];
  const row = {
    kind: entry && entry.kind === 'spend' ? 'spend' : 'gain',
    amount: Math.max(0, Math.floor(Number(entry && entry.amount) || 0)),
    emoji: (entry && entry.emoji) || '🍚',
    place: (entry && entry.place) || '',
    label: (entry && entry.label) || '',
    t: Number.isFinite(Number(entry && entry.t)) ? Number(entry.t) : Date.now(),
  };
  return { ...state, townLog: [row, ...cur].slice(0, TOWN_LOG_MAX) };
}

// 🏘️ 마을 롤플레잉 성공 — +15🍚 (잔액·누적 지식 점수 함께) + 기록
//   townData 를 직접 import 하지 않고 상수만 받아 쓴다(테스트에서 순수 함수로 검증)
export function rewardTownRoleplay(state, placeEmoji, placeName, label, reward = TOWN_REWARD_RICE) {
  const add = Math.max(0, Math.floor(Number(reward) || 0));
  const next = grantRice(state, add);
  return {
    ok: true,
    amount: add,
    state: addTownLog(next, { kind: 'gain', amount: add, emoji: placeEmoji, place: placeName, label }),
  };
}

// 🏘️ 마을 롤플레잉 아쉬움 — -5🍚 (쌀알은 0 아래로 내려가지 않는다 · 누적 지식 점수는 그대로)
export function penalizeTownRoleplay(state, placeEmoji, placeName, label, penalty = TOWN_PENALTY_RICE) {
  const want = Math.max(0, Math.floor(Number(penalty) || 0));
  const have = Math.max(0, Math.floor(Number(state.rice) || 0));
  const amount = Math.min(have, want);
  const next = { ...state, rice: have - amount };
  return {
    ok: true,
    amount,
    state: addTownLog(next, { kind: 'spend', amount, emoji: placeEmoji, place: placeName, label }),
  };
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
  if (!next.placed.some((p) => p.id === propId)) {
    const c = clampPropToFloor(prop.def.x, prop.def.y);
    next.placed = [...next.placed, { id: propId, x: c.x, y: c.y }];
  }
  return { ok: true, state: next };
}

// 보유한 소품을 방에 놓기 / 빼기 토글 (room: living | bedroom | rooftop · 기본 living = 기존과 100% 동일)
export function togglePlacement(state, propId, room = 'living') {
  if (!state.owned.includes(propId)) return { ok: false, reason: 'not-owned', state };
  const list = placedForRoom(state, room);
  const exists = list.some((p) => p.id === propId);
  const prop = MINIROOM_PROP_MAP[propId];
  const nextList = exists ? list.filter((p) => p.id !== propId) : [...list, { ...clampPropToFloor(prop.def.x, prop.def.y), id: propId }];
  return { ok: true, placed: !exists, state: withPlacedForRoom(state, room, nextList) };
}

// 드래그·터치 이동 — 무대 기준 % 위치(등각 마름모 바닥 안쪽으로만 · 화분·벽 위로 붕 뜨지 않는다)
export function moveProp(state, propId, x, y, room = 'living') {
  const list = placedForRoom(state, room);
  if (!list.some((p) => p.id === propId)) return state;
  const c = clampPropToFloor(x, y);
  return withPlacedForRoom(state, room, list.map((p) => (p.id === propId ? { ...p, x: c.x, y: c.y } : p)));
}

// 맨 앞으로 가져오기 — placed 배열 맨 뒤 = 가장 앞(z-order)
export function bringPropToFront(state, propId, room = 'living') {
  const list = placedForRoom(state, room);
  const hit = list.find((p) => p.id === propId);
  if (!hit) return state;
  return withPlacedForRoom(state, room, [...list.filter((p) => p.id !== propId), hit]);
}

// 🏠 v2.0.0 방별 배치 목록 — 1층 거실은 기존 state.placed 를 그대로 돌려준다(하위 호환 100%)
export function placedForRoom(state, room = 'living') {
  if (!room || room === 'living') return Array.isArray(state.placed) ? state.placed : [];
  const rp = state.roomPlaced && typeof state.roomPlaced === 'object' ? state.roomPlaced : {};
  if (!Array.isArray(rp[room])) return (MINIROOM_ROOM_DEFAULTS[room] || []).map((p) => ({ ...p }));
  return rp[room];
}

function withPlacedForRoom(state, room, list) {
  if (!room || room === 'living') return { ...state, placed: list };
  const rp = state.roomPlaced && typeof state.roomPlaced === 'object' ? state.roomPlaced : {};
  return { ...state, roomPlaced: { ...rp, [room]: list } };
}

// ── 🐶 v1.3.0 강아지샵 — 입양 · 간식 · 동행 선택 (모두 무료 포인트 🍚 쌀알 전용 · 현금 0) ──────
// 입양: 쌀알을 내고 강아지를 가족으로 맞이한다. 처음 입양한 강아지는 바로 동행(activePet)으로 따라온다.
export function adoptPet(state, petId) {
  const pet = MINIROOM_PET_MAP[petId];
  if (!pet) return { ok: false, reason: 'unknown', state };
  const pets = Array.isArray(state.pets) ? state.pets : [];
  if (pets.includes(petId)) return { ok: false, reason: 'owned', state };
  const have = Math.max(0, Math.floor(Number(state.rice) || 0));
  if (have < pet.price) return { ok: false, reason: 'poor', state };
  const next = {
    ...state,
    rice: have - pet.price,
    pets: [...pets, petId],
    activePet: state.activePet && pets.includes(state.activePet) ? state.activePet : petId,
  };
  return { ok: true, pet, state: next };
}

// 간식 1개 구매 — 5🍚 (count 개 한 번에 구매 가능 · petSnackCount 에 쌓인다)
export function buyPetSnack(state, count = 1) {
  const n = Math.max(1, Math.min(20, Math.floor(Number(count) || 1)));
  const cost = MINIROOM_PET_SNACK_PRICE * n;
  const have = Math.max(0, Math.floor(Number(state.rice) || 0));
  if (have < cost) return { ok: false, reason: 'poor', cost, state };
  const next = { ...state, rice: have - cost, petSnackCount: Math.max(0, Math.floor(Number(state.petSnackCount) || 0)) + n };
  return { ok: true, cost, amount: n, state: next };
}

// 간식 주기 — 가진 간식 1개를 써서 강아지에게 준다(쌀알 거래 없음)
export function feedPetSnack(state) {
  const have = Math.max(0, Math.floor(Number(state.petSnackCount) || 0));
  if (have <= 0) return { ok: false, reason: 'empty', state };
  return { ok: true, state: { ...state, petSnackCount: have - 1 } };
}

// 동행 선택 — 입양한 강아지 중 한 마리를 따라다니게 하거나(null = 혼자 걷기) 해제한다
export function setActivePet(state, petId) {
  if (petId === null || petId === '' || petId === undefined) return { ok: true, state: { ...state, activePet: null } };
  const pets = Array.isArray(state.pets) ? state.pets : [];
  if (!MINIROOM_PET_MAP[petId] || !pets.includes(petId)) return { ok: false, reason: 'not-owned', state };
  return { ok: true, state: { ...state, activePet: petId } };
}

// ── 🛍️ v1.3.0 소품가게 — 사고팔기 (NPC 가게와만 거래 · 유저 간 거래 0 · 사행성 0) ──────────
// 사기: 쌀알을 내고 소품 1개를 산다. inventory[id] 개수 +1, ownedProps 에 id 추가.
export function buyPropstoreItem(state, itemId) {
  const item = PROPSTORE_ITEM_MAP[itemId];
  if (!item) return { ok: false, reason: 'unknown', state };
  const have = Math.max(0, Math.floor(Number(state.rice) || 0));
  if (have < item.price) return { ok: false, reason: 'poor', item, state };
  const inv = { ...(state.inventory || {}) };
  inv[itemId] = Math.max(0, Math.floor(Number(inv[itemId]) || 0)) + 1;
  const owned = new Set(Array.isArray(state.ownedProps) ? state.ownedProps : []);
  owned.add(itemId);
  return { ok: true, item, state: { ...state, rice: have - item.price, inventory: inv, ownedProps: [...owned] } };
}

// 되팔기: 보유 소품 1개를 NPC 가게에 되팔아 쌀알을 돌려받는다(가격의 60%). 누적 지식 점수(lifetime)는 그대로.
export function sellPropstoreItem(state, itemId) {
  const item = PROPSTORE_ITEM_MAP[itemId];
  if (!item) return { ok: false, reason: 'unknown', state };
  const inv = { ...(state.inventory || {}) };
  const have = Math.max(0, Math.floor(Number(inv[itemId]) || 0));
  if (have <= 0) return { ok: false, reason: 'empty', item, state };
  const amount = propstoreSellPrice(item);
  if (have - 1 > 0) inv[itemId] = have - 1;
  else delete inv[itemId];
  const ownedProps = (Array.isArray(state.ownedProps) ? state.ownedProps : []).filter((id) => inv[id] > 0);
  const next = { ...state, rice: Math.max(0, Math.floor(Number(state.rice) || 0)) + amount, inventory: inv, ownedProps };
  return { ok: true, item, amount, state: next };
}

// 보유 개수 조회 (없으면 0)
export function inventoryCount(state, itemId) {
  const inv = state && state.inventory && typeof state.inventory === 'object' ? state.inventory : {};
  return Math.max(0, Math.floor(Number(inv[itemId]) || 0));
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

// ── 🔍 v1.3.2 자유 탐험(물건·시설 터치 학습) 보상 ─────────────────────────────
//   · 키 = `${건물 id}:${물건 id}` — 같은 물건은 하루 1번만 +5🍚
//   · 날짜가 바뀌면(dayKey) 오늘 목록을 비우고 다시 받을 수 있다
//   · 오늘 이미 받은 물건은 reward 없이 연습만(무제한) — 중복 무한 적립 0
export function exploreSpotKey(placeId, spotId) {
  return `${String(placeId || '')}:${String(spotId || '')}`;
}

// 오늘 날짜 기준 보상 기록 — { day, got, keys }
export function exploreStatus(state, today) {
  const ex = state && state.explore && typeof state.explore === 'object' ? state.explore : null;
  const day = today || dayKey();
  const got = ex && ex.day === day && Array.isArray(ex.got) ? ex.got : [];
  return { day, got, keys: [...got] };
}

// 오늘 이미 받았는지
export function exploreRewarded(state, today, key) {
  return exploreStatus(state, today).got.includes(key);
}

// 핫스팟 따라 말하기 성공 — 하루 1번만 +5🍚 (잔액·누적 지식 점수 함께) + 기록 한 줄
export function rewardExploreSpot(state, today, key, emoji, place, label) {
  const day = today || dayKey();
  const cur = exploreStatus(state, day);
  if (!key) return { ok: false, reason: 'nokey', amount: 0, state };
  if (cur.got.includes(key)) return { ok: false, reason: 'done', amount: 0, state };
  const next = grantRice(state, EXPLORE_REWARD_RICE);
  const got = [...cur.got, key].slice(-EXPLORE_KEYS_MAX);
  const withLog = addTownLog(next, { kind: 'gain', amount: EXPLORE_REWARD_RICE, emoji: emoji || '🍚', place: place || '', label: label || '' });
  return {
    ok: true,
    amount: EXPLORE_REWARD_RICE,
    state: { ...withLog, explore: { day, got } },
  };
}

// ── 🚶 미니미 산책 좌표 (이소메트릭 마름모 바닥) ─────────────────────────────
//   · 바닥 네 모서리(무대 기준 %): back(벽 모서리) → right → front → left
//   · 바닥 안의 어떤 점이든 (s, t) ∈ [0,1]² 로 표현한다(쌍선형 보간).
//     s = 0 왼쪽 벽 쪽 ↔ 1 오른쪽 벽 쪽 / t = 0 뒤쪽 벽 모서리 ↔ 1 앞쪽(화면 아래) 모서리
//   · 산책·터치 이동은 항상 가장자리에서 PAD 만큼 안쪽([PAD, 1-PAD]²)으로 clamp 해서
//     미니미 발끝이 벽·바닥 밖으로 걸치지 않는다.
export const MINIROOM_FLOOR = {
  back: { x: 50, y: 50.5 },
  right: { x: 94, y: 69 },
  front: { x: 49, y: 91.5 },
  left: { x: 6.5, y: 70 },
};
export const MINIROOM_CHAR_HOME = { x: 47, y: 79 };
export const MINIROOM_WALK_PAD = 0.12;
export const MINIROOM_WALK_EVERY_MIN = 5000;
export const MINIROOM_WALK_EVERY_MAX = 8000;

const round1 = (n) => Math.round(n * 10) / 10;

// (s, t) → 무대 기준 % 좌표
export function miniroomFloorPoint(s, t) {
  const B = MINIROOM_FLOOR.back;
  const R = MINIROOM_FLOOR.right;
  const F = MINIROOM_FLOOR.front;
  const L = MINIROOM_FLOOR.left;
  const bx = B.x + (R.x - B.x) * s;
  const by = B.y + (R.y - B.y) * s;
  const fx = L.x + (F.x - L.x) * s;
  const fy = L.y + (F.y - L.y) * s;
  return { x: bx + (fx - bx) * t, y: by + (fy - by) * t };
}

// 무대 기준 % 좌표 → (s, t) — 쌍선형 보간의 역함수를 뉴턴법으로 푼다(6~15회면 충분).
export function miniroomFloorCoord(x, y) {
  const B = MINIROOM_FLOOR.back;
  const R = MINIROOM_FLOOR.right;
  const F = MINIROOM_FLOOR.front;
  const L = MINIROOM_FLOOR.left;
  const bx = R.x - B.x;
  const by = R.y - B.y;
  const cx = L.x - B.x;
  const cy = L.y - B.y;
  const dx = B.x - R.x - L.x + F.x;
  const dy = B.y - R.y - L.y + F.y;
  const px = Number(x);
  const py = Number(y);
  if (!Number.isFinite(px) || !Number.isFinite(py)) return { s: 0.5, t: 0.5 };
  let s = 0.5;
  let t = 0.5;
  for (let i = 0; i < 15; i += 1) {
    const ex = B.x + s * bx + t * cx + s * t * dx - px;
    const ey = B.y + s * by + t * cy + s * t * dy - py;
    const a = bx + t * dx;
    const b = cx + s * dx;
    const c = by + t * dy;
    const d = cy + s * dy;
    const det = a * d - b * c;
    if (Math.abs(det) < 1e-9) break;
    s -= (d * ex - b * ey) / det;
    t -= (-c * ex + a * ey) / det;
  }
  return { s, t };
}

// 바닥 안쪽으로 clamp — inside=false 면 바닥(마름모) 밖을 눌렀다는 뜻
//   (벽·창문을 눌렀을 때는 미니미가 엉뚱하게 움직이지 않게 호출부에서 무시한다)
export function clampToFloor(x, y, pad = MINIROOM_WALK_PAD) {
  const p = Math.max(0, Math.min(0.45, Number.isFinite(Number(pad)) ? Number(pad) : MINIROOM_WALK_PAD));
  const c = miniroomFloorCoord(x, y);
  const s = Math.max(p, Math.min(1 - p, c.s));
  const t = Math.max(p, Math.min(1 - p, c.t));
  const out = miniroomFloorPoint(s, t);
  return {
    x: round1(out.x),
    y: round1(out.y),
    s: Math.round(s * 1000) / 1000,
    t: Math.round(t * 1000) / 1000,
    inside: c.s >= -0.08 && c.s <= 1.08 && c.t >= -0.08 && c.t <= 1.08,
  };
}

// 🛏️ v2.0.0 소품 바닥 고정 — 소품 앵커(아래 가운데)를 등각 마름모 바닥 안쪽으로만 clamp 한다
//   · 기존 moveProp 은 직사각형(14~86 · 48~90)만 막아서 화분 위·벽 위(마름모 바깥)에도 소품이 붕 떠 있을 수 있었다
//   · s/t 여유(0.02~1.02 · 0.06~1.02)는 기본 배치(화분·방석·시바 등)를 그대로 품으면서 마름모 밖은 막는 값
export const MINIROOM_PROP_BOUNDS = { sMin: 0.02, sMax: 1.02, tMin: 0.06, tMax: 1.02 };
export function clampPropToFloor(x, y) {
  const px = Number.isFinite(Number(x)) ? Number(x) : 50;
  const py = Number.isFinite(Number(y)) ? Number(y) : 72;
  const c = miniroomFloorCoord(px, py);
  const B = MINIROOM_PROP_BOUNDS;
  const s = Math.max(B.sMin, Math.min(B.sMax, c.s));
  const t = Math.max(B.tMin, Math.min(B.tMax, c.t));
  if (Math.abs(s - c.s) < 1e-6 && Math.abs(t - c.t) < 1e-6) {
    return { x: round1(Math.max(0, Math.min(100, px))), y: round1(Math.max(0, Math.min(100, py))) };
  }
  const out = miniroomFloorPoint(s, t);
  return { x: round1(out.x), y: round1(out.y) };
}

// 자동 산책 목적지 — 바닥 안쪽 무작위 좌표(기본은 안전 구역 0.18~0.82)
export function miniroomWalkTarget(rand = Math.random) {
  const r = typeof rand === "function" ? rand : Math.random;
  const s = 0.18 + Math.max(0, Math.min(1, Number(r()) || 0)) * 0.64;
  const t = 0.18 + Math.max(0, Math.min(1, Number(r()) || 0)) * 0.62;
  const out = miniroomFloorPoint(s, t);
  return { x: round1(out.x), y: round1(out.y) };
}

// ── 🏠 v1.1.98 원근 스케일 · 깊이 정렬(z-index) ─────────────────────────────
//   · 방 안 깊이(뒤 벽 50.5 ↔ 앞 91.5)에 따라 캐릭터를 0.93배 ~ 1.07배로 부드럽게 키운다.
//   · z-index 는 발끝 y 기준 — y 가 클수록(화면 아래 = 가까움) 위에 그려져 소품·문과 자연스럽게 앞뒤가 바뀐다.
export const MINIROOM_CHAR_SCALE_BACK = 0.93;
export const MINIROOM_CHAR_SCALE_FRONT = 1.07;
export const MINIROOM_Z_BASE = 100;

export function miniroomPerspectiveScale(y) {
  const yy = Number.isFinite(Number(y)) ? Number(y) : MINIROOM_CHAR_HOME.y;
  const yBack = MINIROOM_FLOOR.back.y;
  const yFront = MINIROOM_FLOOR.front.y;
  const k = Math.max(0, Math.min(1, (yy - yBack) / (yFront - yBack)));
  return Math.round((MINIROOM_CHAR_SCALE_BACK + (MINIROOM_CHAR_SCALE_FRONT - MINIROOM_CHAR_SCALE_BACK) * k) * 1000) / 1000;
}

export function miniroomZFor(y) {
  const yy = Number.isFinite(Number(y)) ? Number(y) : MINIROOM_CHAR_HOME.y;
  return MINIROOM_Z_BASE + Math.round(yy * 10);
}

