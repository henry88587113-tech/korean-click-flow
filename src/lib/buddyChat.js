/**
 * buddyChat.js — 💬 짝꿍 2분 대화 자동 매칭 (순수 로직 · 무료 규칙 기반 ₩0)
 *
 * · 주 1~2회, 같은 레벨(초급/중급) + 스케줄(요일)이 비슷한 2027 학생끼리 자동 짝짓기.
 * · 같은 레벨에 상대가 없으면 AI 연습 짝꿍(민준 쌤 · 무료 규칙 기반) 폴백.
 * · 오늘의 3문장 대화 카드는 기존 문장은행(sentence_order)의 문장을 그대로 재사용한다.
 * · 2분 타이머(BUDDY_SECONDS=120) · 끝나면 응원/완료 체크 → learning_logs 자동 기록.
 */
import { buildSpeakQuestions, hashSeed, kstDay, kstWeekDates, mulberry32, normalizeLogEntry } from "./autoStudy.js";

export const BUDDY_SESSION_COLLECTION = "buddy_sessions";
export const BUDDY_SECONDS = 120;
export const BUDDY_SENTENCE_COUNT = 3;
export const BUDDY_WEEKLY_GOAL = 2; // 주 1~2회

export const AI_BUDDY = {
  uid: "ai-minjun",
  emoji: "🤖",
  nameKey: "p18.buddy.aiName",
  descKey: "p18.buddy.aiDesc",
};

export const BUDDY_CHEERS = [
  { id: "clap", emoji: "👏", key: "p18.buddy.cheerClap" },
  { id: "heart", emoji: "❤️", key: "p18.buddy.cheerHeart" },
  { id: "fire", emoji: "🔥", key: "p18.buddy.cheerFire" },
];

/** 이번 주(월요일 시작) 키 — YYYY-MM-DD */
export function buddyWeekKey(nowMs = Date.now()) {
  return kstWeekDates(nowMs)[0];
}

export function buddyDateKey(nowMs = Date.now()) {
  return kstDay(nowMs);
}

/** 오늘의 짝꿍 세션 문서 id — {uid}_{YYYY-MM-DD} */
export function buddySessionId(uid, dateKey = kstDay()) {
  return `${uid}_${dateKey}`;
}

/** 02:00 형식 타이머 라벨 */
export function buddyTimerLabel(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * 오늘의 3문장 대화 카드 — 날짜·레벨·학생마다 같은 문장(결정적).
 * @returns {Array<{no:number,id:string,sentence:string,meaning:string}>}
 */
export function buildBuddySentences({ level = "beginner", dateKey = kstDay(), uid = "", banks = {} } = {}) {
  const lvl = level === "intermediate" ? "intermediate" : "beginner";
  const rows = lvl === "intermediate"
    ? [...(banks.orderRowsIntermediate || []), ...(banks.orderRows || [])]
    : [...(banks.orderRows || [])];
  if (!rows.length) return [];
  const rnd = mulberry32(hashSeed(`buddy|${dateKey}|${lvl}|${uid || "guest"}`));
  const qs = buildSpeakQuestions(rows, rnd, BUDDY_SENTENCE_COUNT);
  return qs.slice(0, BUDDY_SENTENCE_COUNT).map((q, i) => ({
    no: i + 1,
    id: q.id,
    sentence: q.sentence,
    meaning: q.meaning || "",
  }));
}

/**
 * 같은 레벨 + 스케줄이 비슷한 짝꿍 1명 자동 선택.
 * 점수: 같은 요일 세트(3/3) > 겹치는 요일 수 > 결정적 해시(같은 주엔 같은 짝꿍)
 * @returns {{uid,name,level,days,overlap,sameDays}|null}
 */
export function pickBuddy({ me = null, pool = [], weekKey = "" } = {}) {
  if (!me || !me.uid) return null;
  const lvl = me.level === "intermediate" ? "intermediate" : "beginner";
  const myDays = Array.isArray(me.days) ? me.days.map(Number) : [];
  const cands = (Array.isArray(pool) ? pool : []).filter((p) => {
    if (!p || !p.uid) return false;
    if (String(p.uid) === String(me.uid)) return false;
    if (p.approved === false) return false;
    const pl = p.level === "intermediate" ? "intermediate" : "beginner";
    return pl === lvl;
  });
  if (!cands.length) return null;
  const scored = cands.map((p) => {
    const days = Array.isArray(p.days) ? p.days.map(Number) : [];
    const overlap = days.filter((d) => myDays.includes(d)).length;
    const sameSet = myDays.length === days.length && overlap === myDays.length && myDays.length > 0 ? 1 : 0;
    return { p, days, overlap, sameSet, hash: hashSeed(`${weekKey}|${me.uid}|${p.uid}`) };
  });
  scored.sort((a, b) => (b.sameSet - a.sameSet) || (b.overlap - a.overlap) || (a.hash - b.hash));
  const best = scored[0];
  return {
    uid: String(best.p.uid),
    name: String(best.p.name || "Student"),
    level: lvl,
    days: best.days,
    overlap: best.overlap,
    sameDays: best.sameSet === 1,
  };
}

/** 짝꿍 세션 문서 정규화 */
export function normalizeBuddySession(raw, id = "") {
  if (!raw || typeof raw !== "object") return null;
  return {
    id: id || String(raw.id || ""),
    owner_user_id: String(raw.owner_user_id || ""),
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.date || "")) ? raw.date : "",
    week_key: String(raw.week_key || ""),
    level: raw.level === "intermediate" ? "intermediate" : "beginner",
    partner_type: raw.partner_type === "student" ? "student" : "ai",
    partner_uid: String(raw.partner_uid || ""),
    partner_name: String(raw.partner_name || "").slice(0, 40),
    sentences: Array.isArray(raw.sentences) ? raw.sentences.map((s) => String(s || "")).filter(Boolean).slice(0, 3) : [],
    timer_seconds: Math.max(0, Number(raw.timer_seconds) || BUDDY_SECONDS),
    completed: raw.completed === true,
    cheer: String(raw.cheer || ""),
    completed_at: String(raw.completed_at || ""),
    created_at: String(raw.created_at || ""),
  };
}

/** 완료 시 learning_logs 에 남길 기록 1건 (source:'game' · area:'speaking' → 코스 3단계 집계와 분리) */
export function buildBuddyLogEntry({ uid, dateKey = kstDay(), level = "beginner", partnerType = "ai", minutes = 2, at = new Date().toISOString() } = {}) {
  return normalizeLogEntry({
    id: `buddy:${dateKey}:${uid || "guest"}`,
    at,
    date: dateKey,
    source: "game",
    game: "buddy_chat",
    area: "speaking",
    level: level === "intermediate" ? "intermediate" : "beginner",
    total: BUDDY_SENTENCE_COUNT,
    correct: BUDDY_SENTENCE_COUNT,
    accuracy: 100,
    score: 100,
    minutes: Math.max(1, Math.min(10, Math.round(Number(minutes) || 2))),
  });
}

/** 이번 주 내 완료 횟수 (주 1~2회 목표 게이지용) */
export function countBuddySessionsThisWeek(sessions = [], nowMs = Date.now()) {
  const weekStart = buddyWeekKey(nowMs);
  const today = buddyDateKey(nowMs);
  const list = (Array.isArray(sessions) ? sessions : []).filter((s) => s && s.completed && s.date >= weekStart && s.date <= today);
  return { count: list.length, goal: BUDDY_WEEKLY_GOAL, dates: list.map((s) => s.date) };
}
