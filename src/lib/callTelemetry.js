/**
 * callTelemetry.js — 「예약 전화」 설정·발신 기록을 말문클릭 Firebase 에 남기는 계층.
 *
 * 저장 위치(말문클릭 Firestore 규칙 확인 결과)
 *  · 읽기는 모든 컬렉션이 공개(true)라 관리자/원장 화면이 바로 볼 수 있다.
 *  · 쓰기는 '로그인한 사용자'만 가능하고, 한 번 만든 문서는 만든 사람(owner_user_id)만 고칠 수 있다.
 *    → 그래서 모든 문서에 owner_user_id(지금 로그인한 uid)를 함께 남긴다.
 *  · 로그인하지 않은 기기(체험)에서는 서버 저장이 거부되므로, 기록은 localStorage 에 남기고
 *    화면은 그 기록을 그대로 보여 준다(앱은 멈추지 않는다).
 *
 * 컬렉션
 *   ai_call_schedules/{기기ID}   학생의 예약 설정 1건
 *   ai_call_logs/{시각-난수}     전화 이벤트 1건(울림·수락·완료·부재중 …)
 */
import { collection, doc, getDocs, onSnapshot, query, setDoc, where } from 'firebase/firestore';
import { db, auth } from '@/lib/firebase';

export const SCHEDULE_COL = 'ai_call_schedules';
export const LOG_COL = 'ai_call_logs';

const DEVICE_KEY = 'malmun_call_device_id';
const NAME_KEY = 'malmun_call_name_v1';
const LOCAL_LOG_KEY = 'malmun_call_events_v1';
const LOCAL_LOG_LIMIT = 60;

/* ────────────────────────────── 기기 · 학생 정보 ────────────────────────────── */

export function getDeviceId() {
  try {
    const saved = localStorage.getItem(DEVICE_KEY);
    if (saved) return saved;
    const id = `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(DEVICE_KEY, id);
    return id;
  } catch (e) {
    return 'd-anonymous';
  }
}

/** 학생이 카드에서 직접 적은 표시 이름(관리자 화면에서 누구인지 보이게) */
export function getSavedName() {
  try {
    return String(localStorage.getItem(NAME_KEY) || '').trim();
  } catch (e) {
    return '';
  }
}

export function setSavedName(name) {
  try {
    const v = String(name || '').trim().slice(0, 40);
    if (v) localStorage.setItem(NAME_KEY, v);
    else localStorage.removeItem(NAME_KEY);
    return v;
  } catch (e) {
    return '';
  }
}

/** 지금 이 브라우저에서 학습 중인 학생 — 로그인 이름 > 직접 적은 이름 > 게스트 */
export function getIdentity() {
  const user = (() => {
    try { return auth.currentUser || null; } catch (e) { return null; }
  })();
  const name = String(
    user?.displayName || getSavedName() || (user?.email ? String(user.email).split('@')[0] : '') || '게스트',
  ).slice(0, 60);
  return {
    student_name: name,
    student_email: String(user?.email || ''),
    student_user_id: String(user?.uid || ''),
    student_role: 'learner',
  };
}

/** Firestore 문서 ID 로 쓸 수 있게 정리(':' '.' '-' 는 허용, '/' 는 금지) */
export function safeId(key) {
  return String(key || 'unknown').replace(/[^A-Za-z0-9_.:-]/g, '_').slice(0, 180);
}

export function timezoneName() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch (e) {
    return '';
  }
}

/** 지금 로그인한 사용자(서버 쓰기 가능 여부) — 없으면 null */
export function currentAuthUser() {
  try {
    return auth.currentUser || null;
  } catch (e) {
    return null;
  }
}

/* ────────────────────────────── 로컬 기록(항상) ────────────────────────────── */

export function readLocalEvents() {
  try {
    const raw = localStorage.getItem(LOCAL_LOG_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return [];
  }
}

function appendLocalEvent(event) {
  try {
    const list = readLocalEvents();
    list.push(event);
    const trimmed = list.slice(-LOCAL_LOG_LIMIT);
    localStorage.setItem(LOCAL_LOG_KEY, JSON.stringify(trimmed));
  } catch (e) {
    /* noop */
  }
}

/* ────────────────────────────── 서버 저장 ────────────────────────────── */

/** 로그인한 사용자일 때만 서버에 쓴다(비로그인 체험은 로컬 기록만). */
export async function pushScheduleToCloud(schedule) {
  const identity = getIdentity();
  const deviceId = getDeviceId();
  const data = {
    __updated: Date.now(),
    device_id: deviceId,
    ...identity,
    enabled: !!schedule.enabled,
    hour: Number(schedule.hour) || 0,
    minute: Number(schedule.minute) || 0,
    repeat: String(schedule.repeat || 'daily'),
    days: Array.isArray(schedule.days) ? schedule.days.map(Number) : [],
    scenario: String(schedule.scenario || 'intro'),
    timezone: timezoneName(),
    updated_at: Date.now(),
  };
  if (identity.student_user_id) data.owner_user_id = identity.student_user_id;
  try {
    await setDoc(doc(db, SCHEDULE_COL, safeId(deviceId)), data, { merge: true });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e?.code || e?.message || 'write_failed' };
  }
}

/**
 * 전화 이벤트 1건 기록.
 * @param {'scheduled'|'test_requested'|'ringing'|'answered'|'declined'|'missed'|'completed'} event
 * @param {object} [opts] { scenario, test, detail, durationMs }
 */
export async function logCallEvent(event, opts = {}) {
  const at = Date.now();
  const deviceId = getDeviceId();
  const identity = getIdentity();
  const id = safeId(`${at}-${Math.random().toString(36).slice(2, 7)}`);
  const row = {
    id,
    __updated: at,
    device_id: deviceId,
    ...identity,
    event: String(event),
    scenario: String(opts.scenario || 'intro'),
    test: !!opts.test,
    detail: String(opts.detail || ''),
    duration_ms: Number(opts.durationMs) || 0,
    minutes: Number(opts.minutes) || 0,
    source: String(opts.source || ''),
    transcript_saved: !!opts.transcriptSaved,
    at,
    at_iso: new Date(at).toISOString(),
    timezone: timezoneName(),
  };
  appendLocalEvent(row);
  if (!identity.student_user_id) return { ok: false, id, error: 'not_signed_in' };
  row.owner_user_id = identity.student_user_id;
  try {
    await setDoc(doc(db, LOG_COL, id), row);
    return { ok: true, id };
  } catch (e) {
    return { ok: false, id, error: e?.code || e?.message || 'write_failed' };
  }
}

/* ────────────────────────────── 관리자 조회 ────────────────────────────── */

function rowsOf(snap) {
  return (snap?.docs || []).map((d) => ({ id: d.id, ...(d.data() || {}) }));
}

function byNewest(a, b) {
  return (Number(b.at) || Number(b.updated_at) || 0) - (Number(a.at) || Number(a.updated_at) || 0);
}

/** 한 번 읽기 (새로고침 버튼·실시간 실패 시 폴백) */
export async function fetchCallOverview() {
  const [scheduleSnap, logSnap] = await Promise.all([
    getDocs(query(collection(db, SCHEDULE_COL))),
    getDocs(query(collection(db, LOG_COL), where('at', '>', 0))),
  ]);
  return {
    schedules: rowsOf(scheduleSnap).sort(byNewest),
    logs: rowsOf(logSnap).sort(byNewest),
  };
}

/**
 * 관리자 실시간 구독 — 예약·이벤트가 바뀌면 즉시 콜백한다.
 * @returns {() => void} 구독 해제
 */
export function subscribeCallOverview(onData, onError) {
  let closed = false;
  let unsubs = [];
  let schedules = [];
  let logs = [];
  const firstReady = { s: false, l: false };

  const emit = () => {
    if (closed) return;
    onData?.({
      schedules: schedules.slice().sort(byNewest),
      logs: logs.slice().sort(byNewest),
      partial: !(firstReady.s && firstReady.l),
    });
  };

  try {
    unsubs.push(onSnapshot(collection(db, SCHEDULE_COL), (snap) => {
      schedules = rowsOf(snap);
      firstReady.s = true;
      emit();
    }, (err) => onError?.(err)));
    unsubs.push(onSnapshot(query(collection(db, LOG_COL), where('at', '>', 0)), (snap) => {
      logs = rowsOf(snap);
      firstReady.l = true;
      emit();
    }, (err) => onError?.(err)));
  } catch (err) {
    onError?.(err);
  }

  return () => {
    closed = true;
    unsubs.forEach((u) => {
      try { u(); } catch (e) { /* noop */ }
    });
    unsubs = [];
  };
}

/* ────────────────────────────── 화면용 요약 ────────────────────────────── */

export const STATUS_META = {
  scheduled: { label: '대기중(예약됨)', color: 'blue' },
  test_requested: { label: '테스트 예약', color: 'amber' },
  ringing: { label: '전화 울림', color: 'amber' },
  answered: { label: '통화 수락', color: 'green' },
  declined: { label: '거절', color: 'red' },
  missed: { label: '부재중', color: 'red' },
  completed: { label: '통화 완료', color: 'green' },
};

/** 기기별로 예약 + 최근 이벤트를 합쳐 관리자 표 행을 만든다 */
export function buildOverviewRows(schedules, logs) {
  const map = new Map();
  (schedules || []).forEach((s) => {
    const key = s.device_id || s.id;
    map.set(key, { device_id: key, schedule: s, events: [], last: null });
  });
  (logs || []).forEach((l) => {
    const key = l.device_id || 'unknown';
    if (!map.has(key)) map.set(key, { device_id: key, schedule: null, events: [], last: null });
    const row = map.get(key);
    row.events.push(l);
  });
  const rows = Array.from(map.values());
  rows.forEach((r) => {
    r.events.sort(byNewest);
    r.last = r.events[0] || null;
  });
  rows.sort((a, b) => {
    const at = Number(a.last?.at) || Number(a.schedule?.updated_at) || 0;
    const bt = Number(b.last?.at) || Number(b.schedule?.updated_at) || 0;
    return bt - at;
  });
  return rows;
}
