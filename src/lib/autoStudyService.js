/**
 * autoStudyService.js — 🎓 2027 자동 학습 저장소 (Firestore + localStorage 폴백 · 0원)
 *
 * 컬렉션 (korean-click-flow 프로젝트 · 기존 보안 규칙 그대로 사용 · 규칙 배포 불필요)
 *   · study_schedules/{uid} : { owner_user_id, level, days:[0..6 × 3개], start_date, week_goal, created_at, updated_at }
 *   · learning_logs/{uid}   : { owner_user_id, start_date, entries:[...최신 1200건], updated_at }
 *
 *   · 문서 id = 로그인 uid, owner_user_id = uid  → 기존 규칙(mine(): resource.data.owner_user_id == uid) 통과.
 *   · 이메일·이름은 저장하지 않는다.
 *   · 로그아웃/오프라인이면 같은 모양을 localStorage(`kcf.study_schedule.v1`, `kcf.learning_logs.v1`)에
 *     보관하고, 다음 로그인 때 id 기준으로 합친다(중복 없음).
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  setDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  aggregateLog,
  kstDay,
  mergeEntries,
  normalizeLogEntry,
  normalizeSchedule,
} from "./autoStudy";

export const STUDY_SCHEDULE_COLLECTION = "study_schedules";
export const LEARNING_LOGS_COLLECTION = "learning_logs";
const LOCAL_SCHEDULE_KEY = "kcf.study_schedule.v1";
const LOCAL_LOGS_KEY = "kcf.learning_logs.v1";
const MAX_ENTRIES = 1200;

function nowIso() {
  return new Date().toISOString();
}

function ownerKey(uid) {
  return uid ? String(uid) : "local";
}

function readLocalMap(key) {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (e) {
    return {};
  }
}

function writeLocalMap(key, map) {
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(key, JSON.stringify(map));
  } catch (e) {
    /* 저장 실패 — 화면은 그대로 동작 */
  }
}

export function readLocalSchedule(uid) {
  const map = readLocalMap(LOCAL_SCHEDULE_KEY);
  const s = normalizeSchedule(map[ownerKey(uid)]);
  return s && s.valid ? s : null;
}

function writeLocalSchedule(uid, schedule) {
  const map = readLocalMap(LOCAL_SCHEDULE_KEY);
  map[ownerKey(uid)] = schedule;
  writeLocalMap(LOCAL_SCHEDULE_KEY, map);
}

export function readLocalLearningLog(uid) {
  const map = readLocalMap(LOCAL_LOGS_KEY);
  const raw = map[ownerKey(uid)];
  if (!raw || typeof raw !== "object") return { start_date: "", entries: [] };
  return { start_date: String(raw.start_date || ""), entries: mergeEntries(raw.entries || [], []) };
}

function writeLocalLearningLog(uid, log) {
  const map = readLocalMap(LOCAL_LOGS_KEY);
  map[ownerKey(uid)] = { start_date: log.start_date || "", entries: (log.entries || []).slice(-MAX_ENTRIES), updated_at: nowIso() };
  writeLocalMap(LOCAL_LOGS_KEY, map);
}

function cleanSchedulePayload(uid, schedule) {
  return {
    owner_user_id: String(uid),
    level: schedule.level,
    days: schedule.days,
    start_date: schedule.start_date,
    week_goal: schedule.days.length,
    created_at: schedule.created_at || nowIso(),
    updated_at: schedule.updated_at || nowIso(),
  };
}

/** 내 스케줄 불러오기 — Firestore 우선, 없으면 localStorage(있으면 Firestore 로 올려 둔다) */
export async function loadMyStudySchedule(uid) {
  const local = readLocalSchedule(uid);
  if (!uid) return local;
  try {
    const snap = await getDoc(doc(db, STUDY_SCHEDULE_COLLECTION, uid));
    if (snap.exists()) {
      const remote = normalizeSchedule(snap.data());
      if (remote && remote.valid) {
        writeLocalSchedule(uid, remote);
        return remote;
      }
    }
  } catch (e) {
    /* 오프라인 등 — 폴백 */
  }
  if (local) {
    try {
      await setDoc(doc(db, STUDY_SCHEDULE_COLLECTION, uid), cleanSchedulePayload(uid, local), { merge: true });
    } catch (e) {
      /* 다음 기회에 */
    }
    return local;
  }
  return null;
}

/** 스케줄 저장 — 요일 3개·레벨. 처음 저장할 때 start_date(시작일)를 오늘로 박는다. */
export async function saveMyStudySchedule(uid, { level, days }) {
  const prev = (await loadMyStudySchedule(uid)) || null;
  const at = nowIso();
  const normalized = normalizeSchedule({
    level,
    days,
    start_date: (prev && prev.start_date) || kstDay(),
    created_at: (prev && prev.created_at) || at,
    updated_at: at,
  });
  if (!normalized || !normalized.valid) return { ok: false, error: "invalid_schedule" };
  const schedule = {
    level: normalized.level,
    days: normalized.days,
    start_date: normalized.start_date,
    created_at: normalized.created_at,
    updated_at: normalized.updated_at,
    valid: true,
  };
  writeLocalSchedule(uid, schedule);
  let synced = false;
  if (uid) {
    try {
      await setDoc(doc(db, STUDY_SCHEDULE_COLLECTION, uid), cleanSchedulePayload(uid, schedule), { merge: true });
      synced = true;
    } catch (e) {
      synced = false;
    }
  }
  return { ok: true, schedule, synced };
}

/** 내 학습 기록 불러오기 — Firestore + localStorage 를 id 기준으로 합친다(중복 없음) */
export async function loadMyLearningLog(uid, { startDate = "" } = {}) {
  const local = readLocalLearningLog(uid);
  let remote = { start_date: "", entries: [] };
  let remoteOk = false;
  if (uid) {
    try {
      const snap = await getDoc(doc(db, LEARNING_LOGS_COLLECTION, uid));
      if (snap.exists()) {
        const d = snap.data() || {};
        remote = { start_date: String(d.start_date || ""), entries: Array.isArray(d.entries) ? d.entries : [] };
      }
      remoteOk = true;
    } catch (e) {
      remoteOk = false;
    }
  }
  const merged = mergeEntries(remote.entries, local.entries);
  const logStart = startDate || remote.start_date || local.start_date || "";
  const mergedChangedLocal = merged.length > remote.entries.length;
  // 기기에만 있던 기록이 있으면 Firestore 로 올려 둔다(다른 기기와도 합쳐지게).
  if (uid && remoteOk && mergedChangedLocal && merged.length) {
    try {
      await setDoc(
        doc(db, LEARNING_LOGS_COLLECTION, uid),
        { owner_user_id: uid, start_date: logStart, entries: merged.slice(-MAX_ENTRIES), updated_at: nowIso() },
        { merge: true }
      );
    } catch (e) {
      /* 다음 기회에 */
    }
  }
  if (merged.length) writeLocalLearningLog(uid, { start_date: logStart, entries: merged });
  return { start_date: logStart, entries: merged, ...aggregateLog(merged, logStart), synced: remoteOk || !uid };
}

/**
 * 기록 1건 추가 — 같은 id 면 다시 넣지 않는다(중복 없음).
 * @param {string} uid
 * @param {object} rawEntry { id, at, date, source, game, area, step, level, total, correct, accuracy, score, minutes }
 */
export async function appendLearningLog(uid, rawEntry, { startDate = "" } = {}) {
  const entry = normalizeLogEntry(rawEntry);
  if (!entry) return { ok: false, error: "invalid_entry", added: false };

  const local = readLocalLearningLog(uid);
  const alreadyLocal = local.entries.some((e) => e.id === entry.id);
  const localNext = alreadyLocal ? local.entries : mergeEntries(local.entries, [entry]);
  if (!alreadyLocal) writeLocalLearningLog(uid, { start_date: local.start_date || startDate, entries: localNext });

  if (!uid) {
    return { ok: true, added: !alreadyLocal, duplicate: alreadyLocal, entry, synced: false, localOnly: true };
  }

  try {
    let added = true;
    const ref = doc(db, LEARNING_LOGS_COLLECTION, uid);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const cur = snap.exists() ? snap.data() || {} : null;
      const entries = Array.isArray(cur && cur.entries) ? cur.entries : [];
      if (entries.some((e) => e && e.id === entry.id)) {
        added = false;
        return;
      }
      const next = mergeEntries(entries, [entry]);
      tx.set(
        ref,
        {
          owner_user_id: uid,
          start_date: (cur && cur.start_date) || startDate || local.start_date || entry.date,
          entries: next.slice(-MAX_ENTRIES),
          updated_at: nowIso(),
        },
        { merge: true }
      );
    });
    // Firestore 성공 → 기기 미러도 서버 기준으로 맞춰 둔다.
    if (added) writeLocalLearningLog(uid, { start_date: local.start_date || startDate, entries: localNext });
    return { ok: true, added, duplicate: !added, entry, synced: true };
  } catch (e) {
    // 오프라인·권한 문제여도 기기에는 남아 있다(다음 로그인 때 합쳐진다).
    return { ok: true, added: true, entry, synced: false, pending: true };
  }
}

/* ───────────── 관리자 ───────────── */

/**
 * 관리자: 학생별 자동 학습 현황 조회.
 * @returns {{ students: Array<{uid,name,email,schedule,log}>, generatedAt:string }}
 */
export async function adminLoadStudyProgress() {
  const [schedSnap, logsSnap, usersSnap] = await Promise.all([
    getDocs(collection(db, STUDY_SCHEDULE_COLLECTION)).catch(() => null),
    getDocs(collection(db, LEARNING_LOGS_COLLECTION)).catch(() => null),
    getDocs(collection(db, "users")).catch(() => null),
  ]);
  const users = {};
  if (usersSnap) {
    usersSnap.docs.forEach((d) => {
      const u = d.data() || {};
      users[d.id] = {
        id: d.id,
        name: u.full_name || u.display_name || u.name || "",
        email: u.email || "",
      };
    });
  }
  const schedules = {};
  if (schedSnap) {
    schedSnap.docs.forEach((d) => {
      const s = normalizeSchedule({ ...d.data(), start_date: (d.data() || {}).start_date });
      if (s) schedules[d.id] = s;
    });
  }
  const logs = {};
  if (logsSnap) {
    logsSnap.docs.forEach((d) => {
      const data = d.data() || {};
      const entries = Array.isArray(data.entries) ? data.entries : [];
      logs[d.id] = { start_date: String(data.start_date || ""), entries, updated_at: String(data.updated_at || "") };
    });
  }
  const uids = [...new Set([...Object.keys(schedules), ...Object.keys(logs)])];
  const students = uids.map((uid) => {
    const u = users[uid] || {};
    const schedule = schedules[uid] || null;
    const log = logs[uid] || { start_date: "", entries: [] };
    return {
      uid,
      name: u.name || "",
      email: u.email || "",
      schedule,
      log,
    };
  });
  return { students, generatedAt: nowIso() };
}
