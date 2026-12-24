/**
 * thursdayEscapeService.js — 🚪 목요일 방탈출 저장소 (Firestore · 기존 escape_rooms 공개 규칙 그대로 · 0원)
 *
 *   · escape_rooms/thu_{CODE}                    → 방 문서 (문제 5문항·학생별 진행도·상태)
 *   · escape_rooms/thu_rec_{week}_{slot}_{pid}   → 출석·점수 기록(완주 시 갱신, 최고 점수 유지)
 *
 *   escape_rooms 는 기존 규칙의 guestCols(읽기 공개·쓰기 허용)라서
 *   로그인하지 않은 학생(줌 수업 링크로 바로 입장)도 참여할 수 있고 규칙 배포가 필요 없다.
 *   (대결방 battle_ 접두사와 같은 방식 — 방탈출 6자리 코드 문서와 겹치지 않게 thu_ 접두사를 쓴다.)
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  ESCAPE_RECORD_ENTITY,
  ESCAPE_ROOM_COLLECTION,
  ESCAPE_ROOM_ENTITY,
  ESCAPE_SET_MAX,
  THURSDAY_SLOTS,
  makeThursdayRoomCode,
  normalizeThursdayCode,
  normalizeThursdayRecord,
  normalizeThursdayRoom,
  recordDocId,
  roomDocId,
  scoreForCorrect,
  slotById,
} from "./thursdayEscape";

function nowMs() {
  return Date.now();
}

function roomRef(code) {
  return doc(db, ESCAPE_ROOM_COLLECTION, roomDocId(code));
}

/** 학생 화면용 — 코드로 방 읽기 */
export async function getThursdayRoom(code) {
  const clean = normalizeThursdayCode(code);
  if (!clean) return null;
  try {
    const snap = await getDoc(doc(db, ESCAPE_ROOM_COLLECTION, roomDocId(clean)));
    if (!snap.exists()) return null;
    const data = snap.data() || {};
    if (data.__entity !== ESCAPE_ROOM_ENTITY) return null;
    return normalizeThursdayRoom(data, snap.id);
  } catch (e) {
    return null;
  }
}

/**
 * 강사 [🚀 방탈출 시작] — 이번 주·슬롯 고정 방에 추출한 5문항을 세팅하고 바로 연다.
 * 다시 누르면 새 라운드(학생 진행도 초기화)로 다시 시작한다.
 */
export async function startThursdayRoom({ weekStart, slot, questions, sources, studentCount, createdBy = "" }) {
  const s = slotById(slot);
  const code = makeThursdayRoomCode(weekStart, s.id);
  const now = nowMs();
  const payload = {
    __entity: ESCAPE_ROOM_ENTITY,
    code,
    weekStart,
    slot: s.id,
    course: s.course,
    title: `목요일 ${s.course}반 방탈출`,
    status: "live",
    round: now,
    createdAt: now,
    startedAt: now,
    endedAt: 0,
    createdBy: String(createdBy || ""),
    questions: (questions || []).slice(0, ESCAPE_SET_MAX),
    sources: sources || { wrong: 0, course: 0, bank: 0 },
    studentCount: Number(studentCount) || 0,
    players: {},
  };
  try {
    await setDoc(doc(db, ESCAPE_ROOM_COLLECTION, roomDocId(code)), payload);
    return { ok: true, code, room: normalizeThursdayRoom(payload, roomDocId(code)) };
  } catch (e) {
    return { ok: false, error: String(e?.code || e?.message || "start_failed") };
  }
}

export async function endThursdayRoom(code) {
  const clean = normalizeThursdayCode(code);
  if (!clean) return { ok: false, error: "invalid" };
  try {
    await updateDoc(doc(db, ESCAPE_ROOM_COLLECTION, roomDocId(clean)), { status: "ended", endedAt: nowMs() });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e?.code || e?.message || "end_failed") };
  }
}

/** 출석 기록 — 처음 입장할 때 1번 만든다(이후 재입장은 덮어쓰지 않음) */
async function ensureAttendanceRecord(room, player) {
  if (!room?.weekStart) return;
  const recId = recordDocId(room.weekStart, room.slot, player.pid);
  try {
    const ref = doc(db, ESCAPE_ROOM_COLLECTION, recId);
    const snap = await getDoc(ref);
    if (snap.exists()) return;
    await setDoc(ref, {
      __entity: ESCAPE_RECORD_ENTITY,
      weekStart: room.weekStart,
      slot: room.slot,
      roomCode: room.code,
      pid: player.pid,
      name: player.name,
      uid: player.uid || "",
      joinedAt: player.joinedAt || nowMs(),
      finishedAt: 0,
      correct: 0,
      total: (room.questions || []).length || ESCAPE_SET_MAX,
      score: 0,
      durationMs: 0,
      attempts: 1,
    });
  } catch (e) {
    /* 출석 기록 실패해도 게임은 계속된다 */
  }
}

/** 학생 입장 — 자기 pid 칸만 merge 로 쓴다 */
export async function joinThursdayRoom(code, { pid, name, uid = "" }) {
  const clean = normalizeThursdayCode(code);
  const safePid = String(pid || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
  if (!clean || !safePid) return { ok: false, error: "invalid" };
  const room = await getThursdayRoom(clean);
  if (!room) return { ok: false, error: "not_found" };
  if (room.status === "ended") return { ok: false, error: "ended", room };
  const nick = String(name || "").trim().slice(0, 20) || "Guest";
  const existing = room.players[safePid] || null;
  const player = existing
    ? { ...existing, name: nick, uid: uid || existing.uid || "" }
    : {
        pid: safePid,
        name: nick,
        uid: String(uid || ""),
        joinedAt: nowMs(),
        score: 0,
        correct: 0,
        answered: 0,
        total: room.questions.length || ESCAPE_SET_MAX,
        progress: 0,
        lastCorrect: null,
        finishedAt: 0,
        durationMs: 0,
      };
  try {
    await updateDoc(roomRef(clean), { [`players.${safePid}`]: player });
    await ensureAttendanceRecord(room, player);
    return { ok: true, room: { ...room, players: { ...room.players, [safePid]: player } }, player };
  } catch (e) {
    return { ok: false, error: String(e?.code || e?.message || "join_failed"), room };
  }
}

/** 문제 하나 풀 때마다 내 진행도 저장(내 칸만) */
export async function saveThursdayProgress(code, pid, player) {
  const clean = normalizeThursdayCode(code);
  const safePid = String(pid || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
  if (!clean || !safePid || !player) return { ok: false };
  try {
    await updateDoc(roomRef(clean), {
      [`players.${safePid}`]: {
        pid: safePid,
        name: String(player.name || "").slice(0, 24) || "Guest",
        uid: String(player.uid || ""),
        joinedAt: Number(player.joinedAt) || nowMs(),
        score: Number(player.score) || 0,
        correct: Number(player.correct) || 0,
        answered: Number(player.answered) || 0,
        total: Number(player.total) || ESCAPE_SET_MAX,
        progress: Number(player.progress) || 0,
        lastCorrect: typeof player.lastCorrect === "boolean" ? player.lastCorrect : null,
        finishedAt: Number(player.finishedAt) || 0,
        durationMs: Number(player.durationMs) || 0,
      },
    });
    return { ok: true };
  } catch (e) {
    return { ok: false };
  }
}

/** 완주 — 방 진행도 + 이번 주 기록(출석·점수·열공 랭킹) 저장. 최고 점수는 유지한다. */
export async function finishThursdayPlayer(code, pid, { correct = 0, total = ESCAPE_SET_MAX, durationMs = 0, name = "", uid = "" } = {}) {
  const clean = normalizeThursdayCode(code);
  const safePid = String(pid || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
  if (!clean || !safePid) return { ok: false, error: "invalid" };
  const room = await getThursdayRoom(clean);
  if (!room) return { ok: false, error: "not_found" };
  const now = nowMs();
  const score = scoreForCorrect(correct);
  const prev = room.players[safePid] || { pid: safePid, name, uid, joinedAt: now };
  const player = {
    ...prev,
    name: String(name || prev.name || "").slice(0, 24) || "Guest",
    uid: String(uid || prev.uid || ""),
    score: Math.max(Number(prev.score) || 0, score),
    correct: Math.max(Number(prev.correct) || 0, Number(correct) || 0),
    answered: Number(total) || ESCAPE_SET_MAX,
    total: Number(total) || ESCAPE_SET_MAX,
    progress: 1,
    finishedAt: Number(prev.finishedAt) || now,
    durationMs: Number(prev.durationMs) > 0 ? Math.min(Number(prev.durationMs), Math.max(0, Number(durationMs) || 0) || Number(prev.durationMs)) : Math.max(0, Number(durationMs) || 0),
  };
  try {
    await updateDoc(roomRef(clean), { [`players.${safePid}`]: player });
  } catch (e) { /* 방 진행도 저장 실패해도 기록은 남긴다 */ }

  // 주간 기록(출석·점수·열공 랭킹)
  const recId = recordDocId(room.weekStart, room.slot, safePid);
  try {
    const ref = doc(db, ESCAPE_ROOM_COLLECTION, recId);
    const snap = await getDoc(ref);
    const old = snap.exists() ? normalizeThursdayRecord(snap.data(), recId) : null;
    const rec = {
      __entity: ESCAPE_RECORD_ENTITY,
      weekStart: room.weekStart,
      slot: room.slot,
      roomCode: room.code,
      pid: safePid,
      name: player.name,
      uid: player.uid || "",
      joinedAt: old?.joinedAt || prev.joinedAt || now,
      finishedAt: now,
      correct: Math.max(old?.correct || 0, Number(correct) || 0),
      total: Number(total) || ESCAPE_SET_MAX,
      score: Math.max(old?.score || 0, score),
      durationMs: old?.durationMs > 0 ? Math.min(old.durationMs, Number(durationMs) || old.durationMs) : Math.max(0, Number(durationMs) || 0),
      attempts: (old?.attempts || 0) + 1,
    };
    await setDoc(ref, rec);
    return { ok: true, record: normalizeThursdayRecord(rec, recId), score };
  } catch (e) {
    return { ok: false, error: String(e?.code || e?.message || "record_failed"), score };
  }
}

/** 이번 주 방탈출 기록 전체 (출석·점수) */
export async function loadThursdayRecords(weekStart) {
  if (!weekStart) return [];
  try {
    const snap = await getDocs(
      query(collection(db, ESCAPE_ROOM_COLLECTION), where("weekStart", "==", String(weekStart)))
    );
    return snap.docs
      .map((d) => (d.data()?.__entity === ESCAPE_RECORD_ENTITY ? normalizeThursdayRecord(d.data(), d.id) : null))
      .filter(Boolean);
  } catch (e) {
    return [];
  }
}

/** 관리자 — 이번 주 슬롯 2개(초급반·중급반) 방 상태를 한 번에 */
export async function adminLoadThursdayRooms(weekStart) {
  const out = {};
  await Promise.all(
    THURSDAY_SLOTS.map(async (s) => {
      const code = makeThursdayRoomCode(weekStart, s.id);
      const room = await getThursdayRoom(code);
      out[s.id] = { code, room };
    })
  );
  return out;
}
