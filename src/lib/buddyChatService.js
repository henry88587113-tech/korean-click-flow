/**
 * buddyChatService.js — 💬 짝꿍 2분 대화 저장소 (Firestore · 기존 규칙 통과 · 0원)
 *
 * 컬렉션 buddy_sessions/{uid}_{YYYY-MM-DD}
 *   { owner_user_id, date, week_key, level, partner_type:'student'|'ai', partner_uid, partner_name,
 *     sentences:[3], timer_seconds:120, completed, cheer, completed_at, created_at }
 *   · 문서 id 가 uid 로 시작하고 owner_user_id = uid → create(로그인)·mine() 규칙 통과.
 *   · 읽기 공개(짝꿍이 오늘 완료했는지 서로 볼 수 있게) — 개인정보(이메일·전화) 없음.
 *   · 짝꿍 자동 매칭용 풀: study_schedules(레벨·요일) + kcc_2027_approvals/recruit_applications_2027(승인) + users(표시 이름).
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { appendLearningLog, loadMyLearningLog, loadMyStudySchedule } from "./autoStudyService.js";
import { loadMyApproval2027 } from "./approval2027Service.js";
import { APPROVAL_COLLECTION, resolveApproval } from "./approval2027.js";
import {
  BUDDY_SESSION_COLLECTION,
  buddyDateKey,
  buddySessionId,
  buddyWeekKey,
  buildBuddyLogEntry,
  normalizeBuddySession,
  pickBuddy,
  BUDDY_SECONDS,
} from "./buddyChat.js";

function nowIso() {
  return new Date().toISOString();
}

function nameFromUser(u, fallback = "") {
  if (!u) return fallback;
  const cand = [u.nickname, u.display_name, u.full_name, u.name];
  for (const c of cand) {
    const s = String(c || "").trim();
    if (s) return s.slice(0, 24);
  }
  if (u.email) return String(u.email).split("@")[0].slice(0, 24);
  return fallback;
}

/** 짝꿍 후보 풀 — 2027 승인 학생 중 스케줄이 있는 학생 (공개 정보만) */
export async function loadBuddyPool() {
  const [schedSnap, approvalSnap, appSnap, usersSnap] = await Promise.all([
    getDocs(collection(db, "study_schedules")).catch(() => null),
    getDocs(collection(db, APPROVAL_COLLECTION)).catch(() => null),
    getDocs(query(collection(db, "recruit_applications_2027"), where("status", "==", "assigned"))).catch(() => null),
    getDocs(collection(db, "users")).catch(() => null),
  ]);
  const users = {};
  if (usersSnap) {
    usersSnap.docs.forEach((d) => {
      users[d.id] = { ...(d.data() || {}), id: d.id };
    });
  }
  const approvals = {};
  if (approvalSnap) approvalSnap.docs.forEach((d) => { approvals[d.id] = { id: d.id, ...(d.data() || {}) }; });
  const appsByUid = {};
  if (appSnap) {
    appSnap.docs.forEach((d) => {
      const a = d.data() || {};
      const uid = String(a.owner_user_id || "");
      if (uid) appsByUid[uid] = { id: d.id, ...a };
    });
  }
  const pool = [];
  if (schedSnap) {
    schedSnap.docs.forEach((d) => {
      const s = d.data() || {};
      const uid = d.id;
      const r = resolveApproval({ approval: approvals[uid] || null, application: appsByUid[uid] || null });
      if (!r.approved) return;
      const days = Array.isArray(s.days) ? s.days.map(Number).filter((n) => n >= 0 && n <= 6).slice(0, 3) : [];
      if (!days.length) return;
      const level = s.level === "intermediate" ? "intermediate" : "beginner";
      const name = nameFromUser(users[uid], `Student ${uid.slice(0, 4)}`);
      pool.push({ uid, name, level, days, approved: true });
    });
  }
  return pool;
}

export async function getBuddySession(uid, dateKey = buddyDateKey()) {
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, BUDDY_SESSION_COLLECTION, buddySessionId(uid, dateKey)));
    if (!snap.exists()) return null;
    return normalizeBuddySession(snap.data(), snap.id);
  } catch (e) {
    return null;
  }
}

export async function loadMyBuddySessions(uid) {
  if (!uid) return [];
  try {
    const snap = await getDocs(query(collection(db, BUDDY_SESSION_COLLECTION), where("owner_user_id", "==", String(uid)), limit(60)));
    return snap.docs
      .map((d) => normalizeBuddySession(d.data(), d.id))
      .filter(Boolean)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  } catch (e) {
    return [];
  }
}

/**
 * 내 짝꿍 상태 한 번에: 내 스케줄·승인·오늘 세션 + 자동 매칭(없으면 AI 폴백) + 짝꿍 오늘 완료 여부.
 */
export async function loadMyBuddyData(uid, email = "", nowMs = Date.now()) {
  const dateKey = buddyDateKey(nowMs);
  const weekKey = buddyWeekKey(nowMs);
  const [schedule, approval, sessions, pool, todaySession] = await Promise.all([
    loadMyStudySchedule(uid),
    loadMyApproval2027(uid, email),
    loadMyBuddySessions(uid),
    loadBuddyPool().catch(() => []),
    getBuddySession(uid, dateKey),
  ]);
  const me = {
    uid,
    level: (schedule && schedule.level) || "beginner",
    days: (schedule && schedule.days) || [],
    approved: approval.approved === true,
  };
  const partner = approval.approved ? pickBuddy({ me, pool, weekKey }) : null;
  let partnerSession = null;
  if (partner) partnerSession = await getBuddySession(partner.uid, dateKey);
  return {
    dateKey,
    weekKey,
    me,
    approval,
    schedule,
    partner, // null → AI 폴백
    partnerSession,
    todaySession,
    sessions,
  };
}

/**
 * 완료 체크 — 짝꿍 세션 저장 + learning_logs 자동 기록(같은 날 중복 없음).
 */
export async function completeBuddySession({
  uid,
  level = "beginner",
  partner = null,
  partnerType = "ai",
  partnerName = "",
  sentences = [],
  cheer = "clap",
  timerSeconds = BUDDY_SECONDS,
  nowMs = Date.now(),
} = {}) {
  if (!uid) return { ok: false, error: "no_uid" };
  const dateKey = buddyDateKey(nowMs);
  const weekKey = buddyWeekKey(nowMs);
  const at = new Date(nowMs).toISOString();
  const partnerTypeFinal = partner && partner.uid ? "student" : (partnerType === "student" ? "ai" : "ai");
  const payload = {
    owner_user_id: String(uid),
    date: dateKey,
    week_key: weekKey,
    level: level === "intermediate" ? "intermediate" : "beginner",
    partner_type: partnerTypeFinal,
    partner_uid: partner && partner.uid ? String(partner.uid) : "ai-minjun",
    partner_name: String((partner && partner.name) || partnerName || "Minjun AI").slice(0, 40),
    sentences: (Array.isArray(sentences) ? sentences : []).map((s) => String(s || "")).slice(0, 3),
    timer_seconds: Math.max(0, Math.round(Number(timerSeconds) || BUDDY_SECONDS)),
    completed: true,
    cheer: String(cheer || "").slice(0, 20),
    completed_at: at,
    created_at: at,
  };
  try {
    await setDoc(doc(db, BUDDY_SESSION_COLLECTION, buddySessionId(uid, dateKey)), payload, { merge: true });
  } catch (e) {
    /* 저장 실패해도 학습 기록은 시도 */
  }
  const entry = buildBuddyLogEntry({ uid, dateKey, level, partnerType: partnerTypeFinal, minutes: 2, at });
  let logResult = { ok: false };
  try {
    logResult = await appendLearningLog(uid, entry, { startDate: "" });
  } catch (e) {
    logResult = { ok: false };
  }
  return { ok: true, session: normalizeBuddySession(payload, buddySessionId(uid, dateKey)), entry, logResult };
}

export { nowIso };
