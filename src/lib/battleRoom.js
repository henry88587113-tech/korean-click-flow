/**
 * battleRoom.js — 말문클릭 실시간 대결방(방 코드) 저장소 · 16:9 중계화면용
 *
 * 2026-12-18 성헌님 요청([#37941]) — 영고(speak-young-go)에서 검증한 수업 대결방·멀티 핸드폰
 * 중계화면을 말문클릭에 그대로 탑재. 이 파일은 그 저장소 계층을 말문클릭 방식으로 옮긴 것이다.
 *
 *  · 방 하나 = Firestore 문서 1건 `escape_rooms/battle_{방코드}`.
 *    (말문클릭 전용 Firebase korean-click-flow 의 `escape_rooms` 컬렉션 — 방탈출과 같은 공개 규칙.
 *     Firestore 규칙 `guestCols` 에 이미 들어 있어 로그인 없이도 읽기/쓰기/삭제가 허용된다.
 *     방탈출 문서 ID 는 6자리 코드뿐이라 `battle_` 접두사가 붙은 대결방 문서와 절대 겹치지 않는다.
 *     `__entity: 'BattleRoom'` 으로 방탈출과 구분한다.)
 *  · 참가자는 **pid 를 키로 하는 map**(players.p1234 = {…})으로 저장한다.
 *    → 학생 기기는 자기 칸만 merge 로 쓴다. 40명이 동시에 답해도 서로 덮어쓰지 않는다.
 *  · 문제·정답은 방 문서 안에 들어간다(학생 기기는 문제은행을 따로 읽지 않는다 — 읽기 절약).
 *  · 폴링 1.2초 = 읽기 1건. 30명 한 판(6분) ≈ 읽기 9,000건 · 쓰기 350건.
 *  · 3시간 지난 방은 새 방을 만들 때 조용히 정리한다.
 *
 * 중계화면 미니 핸드폰이 학생의 지금 상태를 그대로 비추도록, 답을 낼 때
 * q_index(지금 푼 문제 번호) · last_choice(터치한 보기) · last_correct(정답 여부)를 한 번의 쓰기로 남긴다.
 */
import { collection, deleteDoc, doc, getDoc, getDocs, limit, query, setDoc, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { normalizeBattleFlag } from '@/lib/battleFlags.js';
import { reportUserBlock } from '@/lib/errorReporter';

export const BATTLE_RECORDS = 'escape_rooms';
export const BATTLE_ENTITY = 'BattleRoom';
export const BATTLE_DOC_PREFIX = 'battle_';
export const BATTLE_CODE_LENGTH = 6;
export const BATTLE_MAX_PLAYERS = 40;
export const BATTLE_POLL_MS = 1200;
export const BATTLE_SCORE_PER_ANSWER = 100;
const BATTLE_TTL_MS = 3 * 60 * 60 * 1000;

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // O/0, I/1 처럼 헷갈리는 글자 제외
const PID_KEY = 'malmun_battle_pid_v1';

function makePid() {
  return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** 이 브라우저(기기)의 참가자 id — 학생 이름은 매번 다시 넣을 수 있다 */
export function getBattlePid() {
  try {
    const saved = localStorage.getItem(PID_KEY);
    if (saved) return saved;
    const pid = makePid();
    localStorage.setItem(PID_KEY, pid);
    return pid;
  } catch (e) {
    return makePid();
  }
}

export function makeBattleCode() {
  let out = '';
  for (let i = 0; i < BATTLE_CODE_LENGTH; i += 1) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

export function normalizeBattleCode(input) {
  return String(input || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, BATTLE_CODE_LENGTH);
}

function roomRef(code) {
  return doc(db, BATTLE_RECORDS, `${BATTLE_DOC_PREFIX}${normalizeBattleCode(code)}`);
}

function num(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizePlayer(raw, pid) {
  const src = raw || {};
  const lastCorrect = src.last_correct === true ? true : src.last_correct === false ? false : null;
  return {
    pid: String(src.pid || pid || ''),
    name: String(src.name || '학생').slice(0, 16),
    flag: normalizeBattleFlag(src.flag),
    score: Math.max(0, num(src.score)),
    correct: Math.max(0, num(src.correct)),
    wrong: Math.max(0, num(src.wrong)),
    index: Math.max(0, num(src.index)),
    q_index: num(src.q_index, -1),
    last_choice: typeof src.last_choice === 'string' ? src.last_choice : '',
    last_correct: lastCorrect,
    finished_ms: num(src.finished_ms),
    joined_ms: num(src.joined_ms),
    left: !!src.left,
  };
}

function normalizeRoom(raw) {
  if (!raw) return null;
  if (raw.__entity && raw.__entity !== BATTLE_ENTITY) return null;
  const playersMap = raw.players && typeof raw.players === 'object' && !Array.isArray(raw.players) ? raw.players : {};
  const players = Object.entries(playersMap).map(([pid, p]) => normalizePlayer(p, pid));
  // 문서에 code 필드가 없거나 비어도 문서 ID(battle_XXXXXX)에서 방 코드를 되살린다.
  const codeFromId = String(raw.__id || '').replace(/^battle_/i, '');
  return {
    ...raw,
    code: String(raw.code || codeFromId || '').toUpperCase(),
    questions: Array.isArray(raw.questions) ? raw.questions : [],
    players,
    question_count: num(raw.question_count, Array.isArray(raw.questions) ? raw.questions.length : 0),
    score_per_answer: num(raw.score_per_answer, BATTLE_SCORE_PER_ANSWER),
    created_ms: num(raw.created_ms),
    started_ms: num(raw.started_ms),
    ended_ms: num(raw.ended_ms),
  };
}

/** 이 사이트의 공개 주소 기준 링크 — GitHub Pages 하위 경로(/korean-click-flow/)에서도 맞는다 */
function siteBase() {
  try {
    return `${window.location.origin}${window.location.pathname}`;
  } catch (e) {
    return '';
  }
}

export function battleJoinUrl(code) {
  return `${siteBase()}#/battle/j/${normalizeBattleCode(code)}`;
}

export function battleStageUrl(code) {
  return `${siteBase()}#/battle/s/${normalizeBattleCode(code)}`;
}

/** 말문클릭 대결방은 로그인 없이(공개 규칙) 동작한다 — 늘 사용 가능 */
export async function isBattleRealtimeAvailable() {
  return !!db;
}

async function readRaw(code) {
  const snap = await getDoc(roomRef(code));
  if (!snap.exists()) return null;
  const data = snap.data() || {};
  if (data.__entity && data.__entity !== BATTLE_ENTITY) return null;
  return { ...data, __id: snap.id };
}

/** 오래된 방 정리 — 새 방을 만들 때 3시간 지난 대결방 문서를 최대 5건 지운다(읽기 1회) */
async function purgeStale() {
  try {
    const snap = await getDocs(query(collection(db, BATTLE_RECORDS), where('__entity', '==', BATTLE_ENTITY), limit(25)));
    let removed = 0;
    for (const d of snap.docs) {
      const created = num((d.data() || {}).created_ms);
      if (created && Date.now() - created > BATTLE_TTL_MS && removed < 5) {
        await deleteDoc(d.ref).catch(() => undefined);
        removed += 1;
      }
    }
    return removed;
  } catch (e) {
    return 0;
  }
}

/**
 * 방 만들기 — 선생님(원장·강사)이 말문클릭 한국어 문제은행에서 고른 문제로 방을 연다.
 * @param {object} opts
 * @param {string} opts.level       난이도 id (beginner·intermediate·advanced·topik)
 * @param {string} opts.levelLabel  화면에 보일 난이도 이름 (예: 초급)
 * @param {string} opts.unitTitle   방 제목 (예: 초급 기초 어휘·문법 · 10문제)
 * @param {Array}  opts.questions   문제 배열 { id, q, passage, options[4], answer, why }
 * @param {string} opts.hostName    방장(선생님) 이름
 */
export async function createBattleRoom({ level, levelLabel, unitTitle, questions, hostName } = {}) {
  const list = Array.isArray(questions) ? questions : [];
  if (list.length < 3) throw new Error('문제가 3개 이상 있어야 방을 열 수 있습니다.');
  purgeStale();

  const pid = getBattlePid();
  const now = Date.now();
  const payload = {
    __entity: BATTLE_ENTITY,
    level: String(level || 'beginner'),
    level_label: String(levelLabel || ''),
    unit_title: String(unitTitle || '말문클릭 실시간 대결'),
    question_count: list.length,
    questions: list.map((q) => ({
      id: String(q.id || ''),
      q: String(q.q || ''),
      passage: String(q.passage || ''),
      options: (q.options || []).map((o) => String(o)),
      answer: String(q.answer || ''),
      why: String(q.why || ''),
    })),
    status: 'waiting',
    host_pid: pid,
    host_name: String(hostName || '선생님').slice(0, 16),
    score_per_answer: BATTLE_SCORE_PER_ANSWER,
    created_ms: now,
    __updated: now,
    started_ms: 0,
    ended_ms: 0,
    players: {},
  };

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = makeBattleCode();
    const exists = await readRaw(code).catch(() => null);
    if (exists && num(exists.created_ms) && Date.now() - num(exists.created_ms) < BATTLE_TTL_MS) continue;
    if (exists) await deleteDoc(roomRef(code)).catch(() => undefined);
    await setDoc(roomRef(code), { ...payload, code, created_ms: Date.now() });
    return normalizeRoom({ ...payload, code });
  }
  throw new Error('방 코드를 만들지 못했어요. 잠시 뒤 다시 시도해 주세요.');
}

export async function getBattleRoom(code) {
  const clean = normalizeBattleCode(code);
  if (!clean) return null;
  return normalizeRoom(await readRaw(clean));
}

/**
 * 학생 입장 — 이름만 넣고 들어온다.
 *  · 같은 기기(pid)로 다시 들어오면 중복 추가하지 않고 그 자리를 되살린다(새로고침 대비).
 *  · 이미 시작한 방에는 새 학생을 받지 않는다(수업 중 낯선 입장 방지).
 */
export async function joinBattleRoom(code, { name, flag } = {}) {
  const clean = normalizeBattleCode(code);
  const pid = getBattlePid();
  const playerName = String(name || '').trim().slice(0, 16) || '학생';
  const playerFlag = normalizeBattleFlag(flag);
  let result;
  try {
    result = await joinBattleRoomInner(clean, pid, playerName, playerFlag);
  } catch (e) {
    reportUserBlock({ site: 'malmun', action: 'room_join', code: e?.code || 'battle-join-failed', message: e?.message || '대결방 입장 실패' });
    throw e;
  }
  if (result?.error) {
    // 🚨 대결방 입장 실패도 관제탑 「사용자 실시간 막힘」에 남긴다(없는 방·만원·이미 시작 — 노란 참고)
    reportUserBlock({
      site: 'malmun', action: 'room_join',
      code: result.error === 'not_found' ? 'not-found' : result.error === 'full' ? 'room-full' : result.error === 'already_started' ? 'already-started' : String(result.error),
      message: '대결방 입장 실패 (' + result.error + ')',
    });
  }
  return result;
}

async function joinBattleRoomInner(clean, pid, playerName, playerFlag) {
  if (!clean) return { error: 'not_found' };
  const raw = await readRaw(clean);
  if (!raw) return { error: 'not_found' };
  const room = normalizeRoom(raw);
  if (!room) return { error: 'not_found' };
  const mine = room.players.find((p) => p.pid === pid);
  if (mine) {
    await setDoc(roomRef(clean), {
      __entity: BATTLE_ENTITY,
      __updated: Date.now(),
      players: { [pid]: { ...mine, name: playerName, flag: playerFlag, left: false } },
    }, { merge: true });
    return { room: normalizeRoom(await readRaw(clean)), rejoined: true };
  }
  if (room.status !== 'waiting') return { error: 'already_started' };
  if (room.players.filter((p) => !p.left).length >= BATTLE_MAX_PLAYERS) return { error: 'full' };
  const entry = {
    pid,
    name: playerName,
    flag: playerFlag,
    score: 0,
    correct: 0,
    wrong: 0,
    index: 0,
    q_index: -1,
    last_choice: '',
    last_correct: null,
    finished_ms: 0,
    joined_ms: Date.now(),
    left: false,
  };
  await setDoc(roomRef(clean), {
    __entity: BATTLE_ENTITY,
    __updated: Date.now(),
    players: { [pid]: entry },
  }, { merge: true });
  return { room: normalizeRoom(await readRaw(clean)), rejoined: false };
}

export const BATTLE_MIN_PLAYERS = 1;

/**
 * 방장이 [대결 시작] — 참가자가 0명이면 시작하지 않는다.
 * (뮤즈 검수 FAIL: 참가자 0명인데 Start game 이 눌려 '진행 중'으로 바뀌고, 학생 링크는
 *  '이미 시작된 방'이 되어 아무도 못 들어오는 빈 방이 잠겼다.)
 * 버튼 비활성화와 함께 이 함수에서도 한 번 더 막는다(직접 호출·다른 화면 대비).
 */
export async function startBattle(code) {
  const clean = normalizeBattleCode(code);
  if (!clean) return { error: 'not_found' };
  const raw = await readRaw(clean).catch(() => null);
  if (!raw) return { error: 'not_found' };
  const room = normalizeRoom(raw);
  if (!room) return { error: 'not_found' };
  if (room.status === 'playing') return { ok: true, already: true };
  if (room.status === 'finished') return { error: 'finished' };
  const active = room.players.filter((p) => !p.left).length;
  if (active < BATTLE_MIN_PLAYERS) return { error: 'no_players' };
  await setDoc(roomRef(clean), {
    __entity: BATTLE_ENTITY,
    __updated: Date.now(),
    status: 'playing',
    started_ms: Date.now(),
  }, { merge: true });
  return { ok: true };
}

/**
 * 문제 하나 제출 — 맞았는지·지금 몇 번째인지·점수를 한 번의 쓰기로 남긴다.
 *  index 는 "다음에 풀 문제 번호"다(진행도 바 = index / question_count).
 */
export async function submitBattleAnswer(code, pid, { qIndex, correct, score, choice = '', lastCorrect = null } = {}) {
  const clean = normalizeBattleCode(code);
  if (!clean) return false;
  const picked = String(choice || '').slice(0, 160);
  const q = Math.max(0, num(qIndex));
  try {
    await setDoc(roomRef(clean), {
      __entity: BATTLE_ENTITY,
      __updated: Date.now(),
      players: {
        [pid]: {
          index: q + 1,
          correct: Math.max(0, num(correct)),
          score: Math.max(0, num(score)),
          q_index: q,
          last_choice: picked,
          last_correct: picked ? lastCorrect === true : null,
          last_ms: Date.now(),
        },
      },
    }, { merge: true });
    return true;
  } catch (e) {
    reportUserBlock({ site: 'malmun', action: 'score_save', code: e?.code || 'battle-answer-failed', message: e?.message || '대결방 답안 저장 실패' });
    return false;
  }
}

/** 완주 — 끝낸 시각을 남긴다(동점이면 먼저 끝낸 사람이 위) */
export async function finishBattlePlayer(code, pid) {
  const clean = normalizeBattleCode(code);
  if (!clean) return false;
  try {
    await setDoc(roomRef(clean), {
      __entity: BATTLE_ENTITY,
      __updated: Date.now(),
      players: { [pid]: { finished_ms: Date.now() } },
    }, { merge: true });
    return true;
  } catch (e) {
    reportUserBlock({ site: 'malmun', action: 'score_save', code: e?.code || 'battle-finish-failed', message: e?.message || '대결방 완주 저장 실패' });
    return false;
  }
}

/** 방장이 [게임 끝내기] — 우승 화면(CHAMPION)으로 넘긴다 */
export async function endBattle(code) {
  const clean = normalizeBattleCode(code);
  if (!clean) return { error: 'not_found' };
  await setDoc(roomRef(clean), {
    __entity: BATTLE_ENTITY,
    __updated: Date.now(),
    status: 'finished',
    ended_ms: Date.now(),
  }, { merge: true });
  return { ok: true };
}

/** 방 닫기 — 문서를 지운다(중계화면·학생 화면은 '방을 찾을 수 없습니다'로 바뀐다) */
export async function closeBattle(code) {
  const clean = normalizeBattleCode(code);
  if (!clean) return false;
  try {
    await deleteDoc(roomRef(clean));
    return true;
  } catch (e) {
    return false;
  }
}

/* ─────────────────────────── 순위 계산 (순수 함수) ─────────────────────────── */

/** 점수 높은 순 → 먼저 끝낸 순 → 먼저 들어온 순 */
export function rankBattlePlayers(players) {
  return [...(players || [])]
    .filter((p) => !p.left)
    .sort(
      (a, b) =>
        (Number(b.score) || 0) - (Number(a.score) || 0)
        || (Number(a.finished_ms) || Number.MAX_SAFE_INTEGER) - (Number(b.finished_ms) || Number.MAX_SAFE_INTEGER)
        || (Number(a.joined_ms) || 0) - (Number(b.joined_ms) || 0),
    )
    .map((p, i) => ({ ...p, rank: i + 1 }));
}

/** 지금 흐르는 문제 번호(가장 멀리 간 학생 기준) — 0-based */
export function battleCurrentIndex(room) {
  const players = (room?.players || []).filter((p) => !p.left);
  const active = players.filter((p) => !p.finished_ms);
  const pool = active.length ? active : players;
  const maxIndex = pool.reduce((m, p) => Math.max(m, Number(p.index) || 0), 0);
  return Math.min(Math.max(0, maxIndex), Math.max(0, (room?.questions || []).length - 1));
}

/** 모두 완주했는가 — 방장 화면이 자동으로 [게임 끝내기]를 부를 수 있게 */
export function allBattlePlayersFinished(room) {
  const players = (room?.players || []).filter((p) => !p.left);
  if (!players.length) return false;
  return players.every((p) => !!p.finished_ms);
}
