/**
 * escapeRooms.js — 미로 방탈출 방(방 코드) 저장소
 *
 * 🔥 Firebase 요금 폭탄 방지 설계
 *  - 방 하나 = Firestore 문서 1개(escape_rooms/{방코드}). 참가자 명단·진행도·탈출 기록을
 *    이 문서 안의 players 배열에 담는다. 30명이 들어와도 "읽기 1건"으로 전체 순위표가 나온다.
 *  - 실시간 소켓 대신 0.9~3.5초 폴링(1회 = 1 read). 매초 쓰지 않는다.
 *  - 쓰기는 입장·문이 열렸을 때·탈출·방장 시작/닫기 때만 발생한다.
 *  - 서버 권한이 막혀 있으면(permission-denied) 같은 브라우저 탭끼리 쓸 수 있는
 *    로컬 방으로 자동 전환한다. 화면에는 그 사실을 그대로 알린다.
 *
 * 말문클릭 전용 Firebase 프로젝트(korean-click-flow)만 사용한다.
 */
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';

export const ESCAPE_ROOM_COLLECTION = 'escape_rooms';
export const ESCAPE_CODE_LENGTH = 6;
export const ESCAPE_MAX_PLAYERS = 30;
export const ESCAPE_START_DELAY_MS = 3000; // 3·2·1 — 3초 뒤 출발(예전 15초 방도 3초로 맞춘다)

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // O/0, I/1 같은 헷갈리는 글자 제외
const PID_KEY = 'malmun_escape_pid_v1';
const TAB_PID_KEY = 'malmun_escape_tab_pid_v1';
const LOCAL_KEY = 'malmun_escape_rooms_v1';

let remoteStatus = 'unknown'; // unknown | ok | local

export function escapeRoomTransport() {
  return remoteStatus;
}

function makePid() {
  return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** 초대 링크에 &newPlayer=1 을 붙였는가 — 같은 기기에서 두 번째 참가자로 시험할 때만 쓴다 */
function wantsNewPlayer() {
  try {
    return /[?&]newPlayer=1(&|$)/.test(`${window.location.search || ''}&${window.location.hash || ''}`);
  } catch (e) {
    return false;
  }
}

export function getEscapePid() {
  // 참가자 id 는 **이 브라우저(기기)** 의 사람이다 → localStorage.
  // 예전에는 sessionStorage 에만 두어, 새 탭으로 초대 링크를 열거나 탭을 새로 열 때마다
  // 같은 사람이 다른 참가자(유령)로 쌓이고 방장은 방장 권한을 잃었다.
  // 같은 기기에서 1:1 을 시험하려면 초대 링크에 &newPlayer=1 을 붙인다(그 탭만 새 참가자).
  try {
    // 이 탭에서 '새 참가자'로 확정된 경우(&newPlayer=1 또는 다른 이름으로 입장)는 그 id 를 쓴다.
    const tabPid = sessionStorage.getItem(TAB_PID_KEY);
    if (tabPid) return tabPid;
    if (wantsNewPlayer()) {
      const pid = makePid();
      sessionStorage.setItem(TAB_PID_KEY, pid);
      return pid;
    }
    const saved = localStorage.getItem(PID_KEY);
    if (saved) {
      sessionStorage.setItem(PID_KEY, saved);
      return saved;
    }
    const legacy = sessionStorage.getItem(PID_KEY); // 예전 버전이 남긴 id 는 그대로 이어받는다
    const pid = legacy || makePid();
    localStorage.setItem(PID_KEY, pid);
    sessionStorage.setItem(PID_KEY, pid);
    return pid;
  } catch (e) {
    return makePid();
  }
}

/** 이 탭이 자기 참가자 id 를 이미 확정했는가 (새 탭 = false) */
export function hasTabPid() {
  try { return !!sessionStorage.getItem(TAB_PID_KEY); } catch (e) { return false; }
}

/** 이 탭의 참가자 id 를 확정한다 — 새로고침해도 같은 참가자로 이어지게 */
export function pinEscapePid(pid) {
  if (!pid) return;
  try {
    sessionStorage.setItem(TAB_PID_KEY, String(pid));
    sessionStorage.setItem(`${TAB_PID_KEY}:pinned`, '1');
  } catch (e) { /* noop */ }
}

/**
 * 이 탭을 '새 참가자'로 바꾼다 — 같은 기기·같은 브라우저에서 다른 이름으로 입장할 때.
 * (방장의 localStorage id 를 그대로 쓰면 위치·진행도·타이머가 이어져 버린다 — 뮤즈 검수 FAIL)
 */
export function rotateEscapePid() {
  const pid = makePid();
  try {
    sessionStorage.setItem(TAB_PID_KEY, pid);
    sessionStorage.setItem(`${TAB_PID_KEY}:pinned`, '1');
  } catch (e) { /* 저장소를 못 써도 이번 판은 새 참가자로 돈다 */ }
  return pid;
}

/* ── 내 진행도 로컬 백업 — 새로고침해도 내 자리·문·점수로 돌아온다.
 *  🔑 키 = 방코드 + 참가자 id. (예전에는 방코드만 써서 같은 기기에서 참가자를 바꾸면
 *     앞사람 위치·열린 문·오답이 그대로 되살아나 진행도가 섞렸다 — 뮤즈 검수 FAIL) */
const PROGRESS_PREFIX = 'malmun_escape_progress_v2:';

function progressKey(code, pid) {
  const clean = normalizeEscapeCode(code);
  if (!clean || !pid) return '';
  return `${PROGRESS_PREFIX}${clean}:${String(pid)}`;
}

export function saveEscapeProgress(code, pid, data) {
  const key = progressKey(code, pid);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify({
      pid: String(pid),
      name: String(data?.name || '').slice(0, 16),
      px: Number(data.px) || 0,
      py: Number(data.py) || 0,
      open: Array.isArray(data.open) ? data.open : [],
      doors: Number(data.doors) || 0,
      correct: Number(data.correct) || 0,
      wrong: Number(data.wrong) || 0,
      escaped_ms: Number(data.escaped_ms) > 0 ? Number(data.escaped_ms) : null,
      at: Date.now(),
    }));
  } catch (e) { /* 저장소를 못 써도 게임은 그대로 된다 */ }
}

export function loadEscapeProgress(code, pid) {
  const key = progressKey(code, pid);
  if (!key) return null;
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    // 다른 참가자 id 로 저장된 값은 절대 쓰지 않는다(같은 기기에서 사람이 바뀐 경우)
    if (saved && saved.pid && String(saved.pid) !== String(pid)) return null;
    return saved;
  } catch (e) {
    return null;
  }
}

/** 이 방에서 내 진행도 키만 지운다 — 다른 참가자 기록은 건드리지 않는다 */
export function clearEscapeProgress(code, pid) {
  const key = progressKey(code, pid);
  if (!key) return;
  try { localStorage.removeItem(key); } catch (e) { /* noop */ }
}

/* ── 혼자 테스트(방 없이) 한 판 저장 — 새로고침해도 코스·자리·열린 문·점수가 그대로 돌아온다.
 *  🔑 방 코드가 없으니 '혼자 판' 하나만 남긴다. (뮤즈 검수 FAIL: 솔로 1/3 진행 후 새로고침하면
 *     설정 화면으로 돌아가고 코스도 입문→초급으로 초기화) */
const SOLO_KEY = 'malmun_escape_solo_v1';
const SOLO_MAX_AGE_MS = 6 * 60 * 60 * 1000;

export function saveSoloEscape(data) {
  try {
    localStorage.setItem(SOLO_KEY, JSON.stringify({
      course: String(data?.course || ''),
      seed: Number(data?.seed) || 0,
      start_ms: Number(data?.start_ms) || Date.now(),
      // 실제로 미로를 뛴 시간(누적) — 자리 비운 시간은 빼고 저장한다.
      elapsed_ms: Math.max(0, Math.round(Number(data?.elapsed_ms) || 0)),
      px: Number(data?.px) || 0,
      py: Number(data?.py) || 0,
      open: Array.isArray(data?.open) ? data.open : [],
      doors: Number(data?.doors) || 0,
      correct: Number(data?.correct) || 0,
      wrong: Number(data?.wrong) || 0,
      escaped_ms: Number(data?.escaped_ms) > 0 ? Number(data.escaped_ms) : null,
      at: Date.now(),
    }));
  } catch (e) { /* 저장소를 못 써도 게임은 그대로 된다 */ }
}

export function loadSoloEscape() {
  try {
    const saved = JSON.parse(localStorage.getItem(SOLO_KEY) || 'null');
    if (!saved || typeof saved !== 'object') return null;
    if (!saved.course || !Number(saved.seed)) return null;
    if (Number(saved.at) && Date.now() - Number(saved.at) > SOLO_MAX_AGE_MS) {
      localStorage.removeItem(SOLO_KEY);
      return null;
    }
    return saved;
  } catch (e) {
    return null;
  }
}

export function clearSoloEscape() {
  try { localStorage.removeItem(SOLO_KEY); } catch (e) { /* noop */ }
}

export function makeEscapeCode() {
  let out = '';
  for (let i = 0; i < ESCAPE_CODE_LENGTH; i += 1) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

export function normalizeEscapeCode(input) {
  return String(input || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, ESCAPE_CODE_LENGTH);
}

/* ---------------- 공통 형식 ---------------- */

function toMs(value) {
  if (!value) return null;
  if (typeof value === 'number') return value;
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (typeof value?.seconds === 'number') return value.seconds * 1000;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeRoom(raw) {
  if (!raw) return null;
  const players = Array.isArray(raw.players) ? raw.players.map((p) => ({ ...p })) : [];
  return {
    ...raw,
    id: raw.id || raw.code,
    players,
    start_ms: toMs(raw.start_at) ?? raw.start_ms ?? raw.start_ms_pending ?? null,
    // 예전 방(15초·4.2초)도 지금 규칙(3초)으로 — 긴 카운트다운 동안 이동이 막히지 않게 한다.
    start_delay_ms: Math.min(ESCAPE_START_DELAY_MS, Number(raw.start_delay_ms) || ESCAPE_START_DELAY_MS),
    created_ms: raw.created_ms ?? toMs(raw.created_at) ?? null,
    total: raw.total ?? raw.door_total ?? 0,
  };
}

function newRoomPayload({ code, course, capacity, mode, hostName, pid, doorTotal, seed, nickname, hostPlays = true }) {
  const now = Date.now();
  return {
    code,
    course,
    mode,
    capacity,
    seed,
    total: doorTotal,
    status: 'waiting',
    host_pid: pid,
    host_name: hostName || nickname,
    host_plays: !!hostPlays,
    watch_pid: '',
    start_at: null,
    start_ms: null,
    start_ms_pending: null,
    start_delay_ms: ESCAPE_START_DELAY_MS,
    created_ms: now,
    players: hostPlays
      ? [
          {
            pid,
            name: nickname || hostName || '방장',
            doors: 0,
            wrong: 0,
            correct: 0,
            score: 0,
            escaped_ms: null,
            joined_ms: now,
            left: false,
            px: 0,
            py: 0,
            open: [],
          },
        ]
      : [],
  };
}

function isPermissionError(error) {
  const message = String(error?.message || error?.code || '');
  return /permission|insufficient|unauthorized|PERMISSION_DENIED/i.test(message);
}

function fallBackToLocal(error) {
  if (isPermissionError(error)) {
    remoteStatus = 'local';
    return true;
  }
  return false;
}

/* ---------------- Firestore 구현 ---------------- */

async function fsRead(code) {
  const snap = await getDoc(doc(db, ESCAPE_ROOM_COLLECTION, code));
  if (!snap.exists()) return null;
  return normalizeRoom({ ...snap.data(), id: snap.id });
}

export async function createEscapeRoom({ course, capacity, mode = 'class', nickname, doorTotal, seed, hostPlays = true }) {
  const pid = getEscapePid();
  const cap = Math.max(2, Math.min(ESCAPE_MAX_PLAYERS, Number(capacity) || 2));
  if (remoteStatus === 'local') {
    return localCreate({ course, capacity: cap, mode, nickname, doorTotal, seed, pid, hostPlays });
  }
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = makeEscapeCode();
    const ref = doc(db, ESCAPE_ROOM_COLLECTION, code);
    try {
      const exists = await getDoc(ref);
      if (exists.exists()) continue;
      const payload = newRoomPayload({
        code, course, capacity: cap, mode, hostName: nickname, pid, doorTotal, seed, nickname, hostPlays,
      });
      await setDoc(ref, { ...payload, created_at: serverTimestamp() });
      remoteStatus = 'ok';
      return normalizeRoom({ ...payload, id: code });
    } catch (error) {
      if (fallBackToLocal(error)) {
        return localCreate({ course, capacity: cap, mode, nickname, doorTotal, seed, pid, hostPlays });
      }
      throw error;
    }
  }
  throw new Error('방 코드를 만들지 못했어요. 잠시 뒤 다시 시도해 주세요.');
}

export async function getEscapeRoom(code) {
  const clean = normalizeEscapeCode(code);
  if (!clean) return null;
  if (remoteStatus === 'local') return localRead(clean);
  try {
    const room = await fsRead(clean);
    remoteStatus = 'ok';
    return room;
  } catch (error) {
    if (fallBackToLocal(error)) return localRead(clean);
    throw error;
  }
}

/**
 * 대기실 입장. 같은 브라우저(pid)로 다시 들어오면 중복 추가하지 않는다.
 */
export async function joinEscapeRoom(code, nickname, pidOverride) {
  const clean = normalizeEscapeCode(code);
  // pidOverride: 같은 기기에서 '다른 이름'으로 들어와 새 참가자로 확정된 id
  const pid = pidOverride || getEscapePid();
  const name = String(nickname || '').trim().slice(0, 12) || '학생';
  if (remoteStatus === 'local') return localJoin(clean, name, pid);

  try {
    const ref = doc(db, ESCAPE_ROOM_COLLECTION, clean);
    let result = null;
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        result = { error: 'not_found' };
        return;
      }
      const room = normalizeRoom({ ...snap.data(), id: snap.id });
      const players = room.players || [];
      const mine = players.find((p) => p.pid === pid);
      if (room.status !== 'waiting') {
        // 게임 중 새로고침 — 내가 이미 참가자이거나 방장이면 재입장을 허용하고 진행도를 이어 간다.
        if (!mine && room.host_pid !== pid) {
          result = { error: 'already_started' };
          return;
        }
        let nextPlayers = players;
        if (mine && mine.left) {
          nextPlayers = players.map((p) => (p.pid === pid ? { ...p, left: false } : p));
          tx.update(ref, { players: nextPlayers });
        }
        result = { room: { ...room, players: nextPlayers }, rejoined: true };
        return;
      }
      const existing = players.find((p) => p.pid === pid && !p.left);
      if (existing) {
        result = { room: { ...room, players } };
        return;
      }
      if (players.filter((p) => !p.left).length >= (room.capacity || 2)) {
        result = { error: 'full' };
        return;
      }
      const entry = {
        pid, name, doors: 0, wrong: 0, correct: 0, score: 0, escaped_ms: null,
        joined_ms: Date.now(), left: false, px: 0, py: 0, open: [],
      };
      const nextPlayers = [...players, entry];
      tx.update(ref, { players: nextPlayers });
      result = { room: { ...room, players: nextPlayers } };
    });
    remoteStatus = 'ok';
    return result;
  } catch (error) {
    if (fallBackToLocal(error)) return localJoin(clean, name, pid);
    throw error;
  }
}

export async function startEscapeRoom(code) {
  const clean = normalizeEscapeCode(code);
  if (remoteStatus === 'local') return localStart(clean);
  try {
    const ref = doc(db, ESCAPE_ROOM_COLLECTION, clean);
    await updateDoc(ref, {
      status: 'playing',
      start_at: serverTimestamp(),
      start_ms_pending: Date.now(),
      start_delay_ms: ESCAPE_START_DELAY_MS,
    });
    return true;
  } catch (error) {
    if (fallBackToLocal(error)) return localStart(clean);
    throw error;
  }
}

/** 문이 열렸을 때·탈출했을 때·위치 스냅샷 — 한 번의 쓰기로 진행도/점수/위치를 함께 저장 */
export async function updateEscapeProgress(code, pid, patch) {
  const clean = normalizeEscapeCode(code);
  if (remoteStatus === 'local') return localPatchPlayer(clean, pid, patch);
  try {
    const ref = doc(db, ESCAPE_ROOM_COLLECTION, clean);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const room = normalizeRoom({ ...snap.data(), id: snap.id });
      const players = (room.players || []).map((p) => (p.pid === pid ? { ...p, ...patch } : p));
      tx.update(ref, { players });
    });
    return true;
  } catch (error) {
    if (fallBackToLocal(error)) return localPatchPlayer(clean, pid, patch);
    return false;
  }
}

/** 탈출 완료 — 탈출 시간(ms)과 점수를 남긴다 */
export async function finishEscapePlayer(code, pid, patch) {
  return updateEscapeProgress(code, pid, { ...patch, finished: true });
}

export async function leaveEscapeRoom(code, pid) {
  const clean = normalizeEscapeCode(code);
  if (remoteStatus === 'local') return localPatchPlayer(clean, pid, { left: true });
  try {
    const ref = doc(db, ESCAPE_ROOM_COLLECTION, clean);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const room = normalizeRoom({ ...snap.data(), id: snap.id });
      const rest = (room.players || []).filter((p) => p.pid !== pid && !p.left);
      // 🧹 빈 방 정리 — 나까지 포함해 남는 사람이 없으면 방 문서를 지운다(게임 중 전원 퇴장 포함)
      if (!rest.length) {
        tx.delete(ref);
        return;
      }
      if (room.status === 'waiting') {
        tx.update(ref, { players: (room.players || []).filter((p) => p.pid !== pid) });
      } else {
        const players = (room.players || []).map((p) => (p.pid === pid ? { ...p, left: true } : p));
        // 방장이 나가면 가장 먼저 들어온 남은 사람에게 방장 자리를 넘긴다
        const patch = room.host_pid === pid
          ? { players, host_pid: rest.sort((a, b) => (a.joined_ms || 0) - (b.joined_ms || 0))[0]?.pid || '' }
          : { players };
        tx.update(ref, patch);
      }
    });
    return true;
  } catch (error) {
    if (fallBackToLocal(error)) return localPatchPlayer(clean, pid, { left: true });
    return false;
  }
}

export async function closeEscapeRoom(code) {
  const clean = normalizeEscapeCode(code);
  if (remoteStatus === 'local') return localClose(clean);
  try {
    await deleteDoc(doc(db, ESCAPE_ROOM_COLLECTION, clean));
    return true;
  } catch (error) {
    if (fallBackToLocal(error)) return localClose(clean);
    return false;
  }
}

/** 3시간 지난 방 정리 — 새 방을 만들 때 최대 5건만 확인 (읽기 5건) */
export async function purgeStaleEscapeRooms() {
  if (remoteStatus === 'local') return 0;
  try {
    const q = query(
      collection(db, ESCAPE_ROOM_COLLECTION),
      where('created_ms', '<', Date.now() - 3 * 60 * 60 * 1000),
      limit(5),
    );
    const snap = await getDocs(q);
    let removed = 0;
    for (const d of snap.docs) {
      await deleteDoc(d.ref);
      removed += 1;
    }
    return removed;
  } catch (error) {
    fallBackToLocal(error);
    return 0;
  }
}

/* ---------------- 로컬(같은 브라우저) 구현 ---------------- */

function readLocalRooms() {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}') || {};
  } catch (e) {
    return {};
  }
}

function writeLocalRooms(rooms) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(rooms));
  } catch (e) { /* 저장 실패 무시 */ }
}

function localCreate({ course, capacity, mode, nickname, doorTotal, seed, pid, hostPlays }) {
  const rooms = readLocalRooms();
  let code = makeEscapeCode();
  while (rooms[code]) code = makeEscapeCode();
  const payload = newRoomPayload({
    code, course, capacity, mode, hostName: nickname, pid, doorTotal, seed, nickname, hostPlays,
  });
  rooms[code] = { ...payload, created_at: Date.now() };
  writeLocalRooms(rooms);
  return normalizeRoom({ ...rooms[code], id: code });
}

function localRead(code) {
  const rooms = readLocalRooms();
  return rooms[code] ? normalizeRoom({ ...rooms[code], id: code }) : null;
}

function localWrite(code, patch) {
  const rooms = readLocalRooms();
  if (!rooms[code]) return null;
  rooms[code] = { ...rooms[code], ...patch };
  writeLocalRooms(rooms);
  return normalizeRoom({ ...rooms[code], id: code });
}

function localJoin(code, name, pid) {
  const room = localRead(code);
  if (!room) return { error: 'not_found' };
  const players = room.players || [];
  if (room.status !== 'waiting') {
    // 게임 중 새로고침 — 내가 이미 참가자이거나 방장이면 그대로 이어 간다.
    const mine = players.find((p) => p.pid === pid);
    if (!mine && room.host_pid !== pid) return { error: 'already_started' };
    return { room, rejoined: true };
  }
  if (players.some((p) => p.pid === pid && !p.left)) return { room };
  if (players.filter((p) => !p.left).length >= (room.capacity || 2)) return { error: 'full' };
  const next = [...players, {
    pid, name, doors: 0, wrong: 0, correct: 0, score: 0, escaped_ms: null,
    joined_ms: Date.now(), left: false, px: 0, py: 0, open: [],
  }];
  const updated = localWrite(code, { players: next });
  return { room: updated };
}

function localStart(code) {
  const room = localRead(code);
  if (!room) return false;
  localWrite(code, {
    status: 'playing', start_ms: Date.now(), start_ms_pending: Date.now(), start_delay_ms: ESCAPE_START_DELAY_MS,
  });
  return true;
}

function localPatchPlayer(code, pid, patch) {
  const room = localRead(code);
  if (!room) return false;
  const players = (room.players || []).map((p) => (p.pid === pid ? { ...p, ...patch } : p));
  localWrite(code, { players });
  return true;
}

function localClose(code) {
  const rooms = readLocalRooms();
  delete rooms[code];
  writeLocalRooms(rooms);
  return true;
}
