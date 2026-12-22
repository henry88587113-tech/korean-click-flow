/**
 * classroomService.js — 교실·불빛길 Firestore 저장/동기화 (korean-click-flow 프로젝트 · 0원)
 *
 * 컬렉션
 *   · classroom_progress/{sid}  : 학생 1명의 반(class_id)과 주차별 4칸 불빛 진행
 *   · study_stamps/{stampId}    : 말문 월드에서 받은 스탬프(점수·오답 수·완료 시각)
 *   두 컬렉션 모두 이메일·이름 없이 불투명 sid 만 저장한다(현재 규칙상 읽기 공개).
 *
 * 다리(bridge)
 *   · 말문 월드(malmun-3d-town)는 같은 도메인 localStorage `mm_classroom_stamps_v1` 에
 *     스탬프를 쌓아 두고, 학생이 말문클릭 마이페이지로 돌아오면 이 모듈이 Firestore 로 올린다.
 */
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  CLASSROOM_BRIDGE_KEYS,
  CLASSROOM_WEEK_COUNT,
  blankProgressDoc,
  classroomSid,
  getClassDef,
  isStepDone,
  normalizeStamp,
  sortStampsDesc,
} from "./classroom";

function safeLocalStorage() {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch (e) {
    return null;
  }
}

function readBridgeQueue() {
  const ls = safeLocalStorage();
  if (!ls) return [];
  try {
    const raw = ls.getItem(CLASSROOM_BRIDGE_KEYS.queue);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}

function writeBridgeQueue(list) {
  const ls = safeLocalStorage();
  if (!ls) return;
  try {
    ls.setItem(CLASSROOM_BRIDGE_KEYS.queue, JSON.stringify(list.slice(0, 200)));
  } catch (e) {
    /* 무시 */
  }
}

function sanitizeDocId(id) {
  return String(id || "").replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 120);
}

function nowIso() {
  return new Date().toISOString();
}

/** 스탬프 문서 ID — 같은 완료를 두 번 세지 않도록 결정적으로 만든다(이메일·이름 없음). */
export function classroomStampDocId(stamp) {
  if (stamp && stamp.id) return sanitizeDocId(stamp.id);
  const ms = Date.parse(stamp.completed_at || "") || Date.now();
  return sanitizeDocId(`st_${stamp.sid}_${stamp.cls}_w${stamp.week}_${ms}`);
}

/** 스탬프 1건을 진행 맵 패치(2단계 불빛)로 바꾼다. */
function stampToProgressPatch(stamp) {
  if (!stamp || !getClassDef(stamp.cls)) return null;
  const week = Math.min(Math.max(Number(stamp.week) || 1, 1), CLASSROOM_WEEK_COUNT);
  return {
    cls: stamp.cls,
    week,
    stepNode: {
      done: true,
      at: stamp.completed_at || nowIso(),
      score: stamp.score,
      wrong_count: stamp.wrong_count,
      accuracy: stamp.accuracy,
      correct: stamp.correct,
      total: stamp.total,
      theme: stamp.theme,
      level: stamp.level,
      stampId: stamp.id,
      mode: stamp.mode || "quiz",
    },
  };
}

function mergePatchIntoProgress(progress, patch) {
  const base = progress && typeof progress === "object" ? { ...progress } : {};
  const clsNode = { ...(base[patch.cls] || {}) };
  const wkKey = `w${patch.week}`;
  clsNode[wkKey] = { ...(clsNode[wkKey] || {}), s2: { ...patch.stepNode } };
  base[patch.cls] = clsNode;
  return base;
}

async function fetchMyStamps(sid) {
  if (!sid) return [];
  try {
    const snap = await getDocs(query(collection(db, "study_stamps"), where("sid", "==", sid)));
    return sortStampsDesc(snap.docs.map((d) => normalizeStamp({ id: d.id, ...d.data() })).filter(Boolean));
  } catch (e) {
    return [];
  }
}

async function fetchMyTextbookProgress(uid) {
  const empty = { completedSlugs: new Set(), booksStarted: 0, booksCompleted: 0, totalActiveSeconds: 0 };
  if (!uid) return empty;
  try {
    const snap = await getDocs(query(collection(db, "textbook_learning_progress"), where("owner_user_id", "==", uid)));
    const set = new Set();
    let started = 0;
    let completed = 0;
    let seconds = 0;
    snap.docs.forEach((d) => {
      const row = d.data() || {};
      started += 1;
      seconds += Number(row.total_active_seconds) || 0;
      if (row.status === "completed") {
        completed += 1;
        if (row.textbook_slug || "") set.add(String(row.textbook_slug));
      }
    });
    return { completedSlugs: set, booksStarted: started, booksCompleted: completed, totalActiveSeconds: Math.round(seconds) };
  } catch (e) {
    return empty;
  }
}

/**
 * 말문 월드 다리 대기열(localStorage) → Firestore 동기화.
 * 성공한 항목만 대기열에서 지우고, 실패한 항목은 다음 방문 때 다시 시도한다.
 */
export async function drainClassroomBridge({ uid, sid, progress }) {
  const queue = readBridgeQueue();
  if (!queue.length) return { progress, synced: 0, stamps: [] };
  const mine = queue.filter((it) => it && String(it.sid || "") === sid);
  if (!mine.length) return { progress, synced: 0, stamps: [] };

  const ordered = mine
    .map((raw) => normalizeStamp(raw))
    .filter(Boolean)
    .sort((a, b) => String(a.completed_at || "").localeCompare(String(b.completed_at || "")));

  // progress 문서 모양({ class_id, progress: {…} })을 그대로 유지하면서 진행 맵만 갱신한다.
  const docObj = progress && typeof progress === "object" ? { ...progress } : {};
  let nextProgressMap = docObj.progress && typeof docObj.progress === "object" ? { ...docObj.progress } : {};
  const syncedIds = new Set();
  const syncedStamps = [];

  for (const stamp of ordered) {
    const stampId = classroomStampDocId(stamp);
    const clean = {
      id: stampId,
      sid,
      owner_user_id: uid,
      cls: stamp.cls,
      week: stamp.week,
      theme: stamp.theme,
      level: stamp.level,
      mode: stamp.mode,
      score: stamp.score,
      correct: stamp.correct,
      total: stamp.total,
      wrong_count: stamp.wrong_count,
      accuracy: stamp.accuracy,
      duration_ms: stamp.duration_ms,
      completed_at: stamp.completed_at,
      source: stamp.source,
      // 🎤 0.75x 따라 말하기 누적(말문 월드 다리에서 함께 실려 온 숫자) — 통합 공부 현황 카드 표시용
      shadowAttempts: Number(stamp.shadowAttempts) || 0,
      shadowPassed: Number(stamp.shadowPassed) || 0,
      lastShadowAt: stamp.lastShadowAt || "",
      // 🏃 말문 월드 일상 동사 60 · 3시제 학습이력 — 있으면 함께 저장한다
      ...(stamp.verbStats ? { verbStats: stamp.verbStats } : {}),
      created_date: nowIso(),
    };
    try {
      await setDoc(doc(db, "study_stamps", stampId), clean, { merge: true });
    } catch (e) {
      continue; // 실패한 스탬프는 대기열에 남겨 둔다
    }
    syncedIds.add(String(stamp.id || stampId));
    syncedStamps.push(normalizeStamp(clean));

    const patch = stampToProgressPatch({ ...stamp, id: stampId });
    if (patch) {
      nextProgressMap = mergePatchIntoProgress(nextProgressMap, patch);
      try {
        await setDoc(
          doc(db, "classroom_progress", sid),
          {
            sid,
            owner_user_id: uid,
            class_id: docObj.class_id || stamp.cls,
            progress: { [patch.cls]: { [`w${patch.week}`]: { s2: patch.stepNode } } },
            updated_at: nowIso(),
            last_active_at: stamp.completed_at || nowIso(),
          },
          { merge: true }
        );
      } catch (e) {
        /* 진행 문서 저장 실패는 스탬프 자체와 별개 — 다음 로드에서 다시 계산된다 */
      }
    }
  }

  if (syncedIds.size) {
    const kept = queue.filter((it) => {
      if (!it) return false;
      if (String(it.sid || "") !== sid) return true;
      const id = String(it.id || classroomStampDocId(normalizeStamp(it) || {}));
      return !syncedIds.has(id);
    });
    writeBridgeQueue(kept);
  }

  docObj.progress = nextProgressMap;
  return { progress: docObj, synced: syncedIds.size, stamps: syncedStamps };
}

/** 완료한 교재(status=completed)를 읽은 주차의 1단계 불빛으로 자동 반영 */
async function autoMarkCompletedTextbooks({ uid, sid, progress, completedSlugs }) {
  if (!completedSlugs || !completedSlugs.size) return progress;
  const docData = progress && typeof progress === "object" ? { ...progress } : {};
  const classId = docData.class_id;
  if (!classId) return progress;
  const def = getClassDef(classId);
  if (!def) return progress;

  const next = { ...docData, progress: { ...(docData.progress && typeof docData.progress === "object" ? docData.progress : {}) } };
  const nextCls = { ...(next.progress[classId] || {}) };
  const s1Patch = {};
  for (const w of def.weeks) {
    if (!completedSlugs.has(w.bookSlug)) continue;
    if (isStepDone(next.progress, classId, w.week, 1)) continue;
    const at = nowIso();
    const node = { done: true, at, auto: "textbook_completed" };
    const wkKey = `w${w.week}`;
    nextCls[wkKey] = { ...(nextCls[wkKey] || {}), s1: node };
    s1Patch[wkKey] = { s1: node };
  }
  if (!Object.keys(s1Patch).length) return progress;
  next.progress[classId] = nextCls;
  try {
    await setDoc(
      doc(db, "classroom_progress", sid),
      { sid, owner_user_id: uid, updated_at: nowIso(), last_active_at: nowIso(), progress: { [classId]: s1Patch } },
      { merge: true }
    );
  } catch (e) {
    /* 자동 반영 실패는 무시(다음에 다시) */
  }
  return next;
}

/** 동시에 여러 카드(불빛길 · 통합 공부 현황)가 같은 uid 를 부를 때 한 번만 조회한다. */
const MY_CLASSROOM_INFLIGHT = new Map();

/**
 * 마이페이지·교실 페이지가 호출 — 내 교실 상태 전체를 불러오고 다리 대기열을 동기화한다.
 * @returns {{sid:string, progress:object|null, stamps:Array, completedSlugs:Set, textbookStats:{booksStarted:number, booksCompleted:number, totalActiveSeconds:number}}}
 */
export function loadMyClassroom(uid) {
  const key = String(uid || "");
  if (!key) return Promise.resolve(emptyClassroom());
  if (MY_CLASSROOM_INFLIGHT.has(key)) return MY_CLASSROOM_INFLIGHT.get(key);
  const job = loadMyClassroomActual(uid).finally(() => {
    MY_CLASSROOM_INFLIGHT.delete(key);
  });
  MY_CLASSROOM_INFLIGHT.set(key, job);
  return job;
}

function emptyClassroom() {
  return {
    sid: "",
    progress: null,
    stamps: [],
    completedSlugs: new Set(),
    textbookStats: { booksStarted: 0, booksCompleted: 0, totalActiveSeconds: 0 },
  };
}

async function loadMyClassroomActual(uid) {
  const sid = classroomSid(uid);
  if (!sid) return emptyClassroom();

  let progress = null;
  try {
    const snap = await getDoc(doc(db, "classroom_progress", sid));
    progress = snap.exists() ? snap.data() : null;
  } catch (e) {
    progress = null;
  }

  const drain = await drainClassroomBridge({ uid, sid, progress });
  progress = drain.progress || progress;

  let stamps = await fetchMyStamps(sid);
  if (drain.stamps.length) {
    const byId = new Map();
    [...stamps, ...drain.stamps].forEach((s) => byId.set(s.id, s));
    stamps = sortStampsDesc([...byId.values()]);
  }

  const textbook = await fetchMyTextbookProgress(uid);
  progress = await autoMarkCompletedTextbooks({ uid, sid, progress, completedSlugs: textbook.completedSlugs });

  return {
    sid,
    progress,
    stamps,
    completedSlugs: textbook.completedSlugs,
    textbookStats: {
      booksStarted: textbook.booksStarted,
      booksCompleted: textbook.booksCompleted,
      totalActiveSeconds: textbook.totalActiveSeconds,
    },
  };
}

/** 반 선택(초급반/중급반) — 처음이면 문서를 만들고, 바꾸면 class_id 만 바꾼다. */
export async function chooseClassroomClass(uid, cls) {
  const def = getClassDef(cls);
  if (!def) throw new Error("invalid_class");
  const sid = classroomSid(uid);
  const existing = await getDoc(doc(db, "classroom_progress", sid)).catch(() => null);
  if (existing && existing.exists()) {
    const patch = { class_id: cls, updated_at: nowIso(), last_active_at: nowIso() };
    await setDoc(doc(db, "classroom_progress", sid), patch, { merge: true });
    return { ...existing.data(), ...patch };
  }
  const fresh = blankProgressDoc({ sid, uid, cls });
  await setDoc(doc(db, "classroom_progress", sid), fresh);
  return fresh;
}

/** 불빛 1칸 켜기(완료 표시) */
export async function markClassroomStep({ uid, cls, week, step, extra = {} }) {
  const sid = classroomSid(uid);
  const at = nowIso();
  const node = { done: true, at, ...extra };
  const patch = {
    sid,
    owner_user_id: uid,
    class_id: cls,
    updated_at: at,
    last_active_at: at,
    progress: { [cls]: { [`w${week}`]: { [`s${step}`]: node } } },
  };
  await setDoc(doc(db, "classroom_progress", sid), patch, { merge: true });
  return { cls, week, step, node };
}

/** 교실 페이지에 한 번 들어오며 마지막 활동 시각을 남긴다(관리자 신호등 🟡/🔴 판정용) */
export async function touchClassroomActivity(uid, cls) {
  const sid = classroomSid(uid);
  try {
    await setDoc(doc(db, "classroom_progress", sid), { sid, owner_user_id: uid, class_id: cls, updated_at: nowIso(), last_active_at: nowIso() }, { merge: true });
  } catch (e) {
    /* 무시 */
  }
}

/* ───────────── 관리자 전용 ───────────── */

export async function adminLoadClassroom() {
  const [progSnap, stampSnap, usersSnap] = await Promise.all([
    getDocs(collection(db, "classroom_progress")).catch(() => null),
    getDocs(collection(db, "study_stamps")).catch(() => null),
    getDocs(collection(db, "users")).catch(() => null),
  ]);
  const rows = progSnap ? progSnap.docs.map((d) => ({ id: d.id, ...d.data() })) : [];
  const stamps = stampSnap ? stampSnap.docs.map((d) => normalizeStamp({ id: d.id, ...d.data() })).filter(Boolean) : [];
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
  return { rows, stamps: sortStampsDesc(stamps), users };
}

/** 관리자: ④ 목요일 Zoom 게임 시험 불빛을 켜거나 끈다(선생님 확인). */
export async function adminSetZoomExam({ uid, sid, cls, week, done }) {
  const at = nowIso();
  await setDoc(
    doc(db, "classroom_progress", sid),
    {
      sid,
      owner_user_id: uid,
      updated_at: at,
      last_active_at: at,
      progress: { [cls]: { [`w${week}`]: { s4: { done: !!done, at, by: "teacher" } } } },
    },
    { merge: true }
  );
}

/** 관리자: QA·테스트 학생 기록 정리(진행 문서 + 스탬프) */
export async function adminDeleteClassroomStudent(sid, stampIds = []) {
  await deleteDoc(doc(db, "classroom_progress", sid));
  for (const id of stampIds) {
    try {
      await deleteDoc(doc(db, "study_stamps", id));
    } catch (e) {
      /* 하나 실패해도 계속 */
    }
  }
}
