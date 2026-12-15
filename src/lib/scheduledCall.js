/**
 * scheduledCall.js — AI 아바타(민준) 「예약 전화」의 0원 구조 엔진. (말문클릭 한국어)
 *
 *  · 예약 정보(시간·반복 요일·대화 주제·ON/OFF)는 로그인 없이 localStorage 에 저장한다.
 *  · 예약 시각이 되면 앱 루트의 15초 워처가 앱 안 전화 수신 화면과 시스템 알림을 띄운다.
 *    (서버 푸시가 아니라 브라우저/PWA 알림이므로, 앱이 완전히 꺼져 있으면 울리지 않는다.
 *     앱이 완전히 종료돼도 울리려면 유료 Web Push 서버나 외부 크론이 필요하다.)
 *  · 벨소리는 Web Audio API 로 만든 부드러운 3음 차임이다. 사용자 제스처(저장 버튼)에서
 *    AudioContext 를 미리 깨워 두면 예약 시각에도 소리가 난다(자동재생 차단 회피).
 *  · 「10초 뒤 테스트 전화 받기」는 짧은 테스트 타이머를 저장해 두고 워처가 그대로 울린다.
 */

export const SCHEDULE_KEY = 'malmun_sched_call_v1';
export const TEST_KEY = 'malmun_sched_call_test_v1';
export const FIRED_KEY = 'malmun_sched_call_fired_v1';

/** 예약 시각이 지나도 이 시간 안이면 한 번 울린다(탭이 잠깐 잠들었을 때 대비) */
export const FIRE_WINDOW_MS = 2 * 60 * 1000;

export const ACCEPT_EVENT = 'malmun:scheduled-call-accept';
export const TEST_EVENT = 'malmun:scheduled-call-test';
export const CHANGE_EVENT = 'malmun:scheduled-call-change';

export const REPEAT_OPTIONS = ['daily', 'weekdays', 'custom', 'once'];

/** 말문클릭 한국어 대화 주제 — koreanTutorEngine.TUTOR_SCENARIOS 와 같은 id */
export const SCENARIO_IDS = ['intro', 'cafe', 'direction', 'topik', 'daily', 'free'];

export function defaultSchedule() {
  return {
    enabled: false,
    hour: 20,
    minute: 0,
    repeat: 'daily',
    days: [1, 2, 3, 4, 5], // 0=일 … 6=토 (custom 일 때만 사용)
    scenario: 'intro',
    updatedAt: 0,
  };
}

function readJson(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (e) {
    return null;
  }
}

function writeJson(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    /* 저장 공간이 없어도 화면은 동작한다 */
  }
}

function normalizeSchedule(raw) {
  const base = defaultSchedule();
  if (!raw || typeof raw !== 'object') return base;
  const hour = Number(raw.hour);
  const minute = Number(raw.minute);
  const repeat = REPEAT_OPTIONS.includes(raw.repeat) ? raw.repeat : base.repeat;
  const days = Array.isArray(raw.days)
    ? raw.days.map((d) => Number(d)).filter((d) => d >= 0 && d <= 6)
    : base.days;
  return {
    enabled: !!raw.enabled,
    hour: Number.isFinite(hour) && hour >= 0 && hour <= 23 ? Math.floor(hour) : base.hour,
    minute: Number.isFinite(minute) && minute >= 0 && minute <= 59 ? Math.floor(minute) : base.minute,
    repeat,
    days: days.length ? Array.from(new Set(days)).sort((a, b) => a - b) : base.days,
    scenario: SCENARIO_IDS.includes(raw.scenario) ? raw.scenario : base.scenario,
    updatedAt: Number(raw.updatedAt) || 0,
  };
}

export function loadSchedule() {
  return normalizeSchedule(readJson(SCHEDULE_KEY));
}

export function saveSchedule(next) {
  const normalized = normalizeSchedule({ ...next, updatedAt: Date.now() });
  writeJson(SCHEDULE_KEY, normalized);
  try {
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: normalized }));
  } catch (e) {
    /* noop */
  }
  return normalized;
}

/* ────────────────────────────── 시간 계산 ────────────────────────────── */

export function dayAllowed(schedule, date) {
  if (!schedule) return false;
  if (schedule.repeat === 'daily') return true;
  if (schedule.repeat === 'weekdays') {
    const d = date.getDay();
    return d >= 1 && d <= 5;
  }
  if (schedule.repeat === 'custom') {
    return Array.isArray(schedule.days) && schedule.days.includes(date.getDay());
  }
  // 1회 — 다음 시각 한 번
  return true;
}

function dateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function fireKey(schedule, date) {
  return `${dateKey(date)} ${String(schedule.hour).padStart(2, '0')}:${String(schedule.minute).padStart(2, '0')}`;
}

function readFired() {
  const raw = readJson(FIRED_KEY);
  return raw && Array.isArray(raw.keys) ? raw.keys : [];
}

export function hasFired(schedule, date) {
  return readFired().includes(fireKey(schedule, date));
}

export function markFired(schedule, date) {
  const key = fireKey(schedule, date);
  const keys = readFired().filter((k) => k !== key).concat(key).slice(-30);
  writeJson(FIRED_KEY, { keys });
  return key;
}

/** 지금 울려야 하는가 */
export function dueNow(schedule, nowMs = Date.now()) {
  if (!schedule || !schedule.enabled) return false;
  const now = new Date(nowMs);
  if (!dayAllowed(schedule, now)) return false;
  const target = new Date(
    now.getFullYear(), now.getMonth(), now.getDate(), schedule.hour, schedule.minute, 0, 0,
  ).getTime();
  const diff = nowMs - target;
  if (diff < 0 || diff > FIRE_WINDOW_MS) return false;
  return !hasFired(schedule, now);
}

/** 다음 전화 시각 (없으면 null) */
export function nextOccurrence(schedule, nowMs = Date.now()) {
  if (!schedule || !schedule.enabled) return null;
  const now = new Date(nowMs);
  // 1회 예약은 "다음 한 번"만 본다
  const horizon = schedule.repeat === 'once' ? 8 : 14;
  for (let i = 0; i < horizon; i += 1) {
    const d = new Date(
      now.getFullYear(), now.getMonth(), now.getDate() + i, schedule.hour, schedule.minute, 0, 0,
    );
    if (i === 0 && d.getTime() + FIRE_WINDOW_MS <= nowMs) continue;
    if (!dayAllowed(schedule, d)) continue;
    if (i === 0 && hasFired(schedule, d) && d.getTime() + FIRE_WINDOW_MS > nowMs) continue;
    return d;
  }
  return null;
}

/** 예약을 1회 소진했으면 끈다 */
export function disableIfOnce(schedule) {
  if (schedule && schedule.repeat === 'once') {
    return saveSchedule({ ...schedule, enabled: false });
  }
  return schedule;
}

/* ────────────────────────────── 테스트 타이머 ────────────────────────────── */

export function requestTestCall(delayMs = 10000, opts = {}) {
  const at = Date.now() + Math.max(1000, Number(delayMs) || 10000);
  const scenario = SCENARIO_IDS.includes(opts.scenario) ? opts.scenario : loadSchedule().scenario;
  writeJson(TEST_KEY, { at, scenario });
  try {
    window.dispatchEvent(new CustomEvent(TEST_EVENT, { detail: { at, scenario } }));
  } catch (e) {
    /* noop */
  }
  return at;
}

/** @returns {{ at:number, scenario:string }|null} */
export function peekTestCall() {
  const raw = readJson(TEST_KEY);
  const at = Number(raw?.at);
  if (!Number.isFinite(at) || at <= 0) return null;
  return { at, scenario: SCENARIO_IDS.includes(raw?.scenario) ? raw.scenario : 'intro' };
}

export function consumeTestCall() {
  writeJson(TEST_KEY, null);
}

/* ────────────────────────────── 알림 ────────────────────────────── */

export function notificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission; // granted | denied | default
}

/** 저장 버튼 같은 사용자 제스처 안에서 호출한다 */
export async function askNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (Notification.permission !== 'default') return Notification.permission;
  try {
    return await Notification.requestPermission();
  } catch (e) {
    return Notification.permission;
  }
}

async function swRegistration() {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker) return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    return reg || null;
  } catch (e) {
    return null;
  }
}

/**
 * 「📞 민준 선생님 전화 왔어요」 시스템 알림. 다른 앱·탭을 보고 있어도 뜬다.
 * 알림을 누르면 sw.js 의 notificationclick 이 #/ai-tutor?incoming_call=1&scenario=... 를 연다.
 */
export async function showIncomingNotification({ title, body, scenario = 'intro', test = false }) {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const hash = `#/ai-tutor?incoming_call=1&scenario=${encodeURIComponent(scenario)}${test ? '&test=1' : ''}`;
  const url = new URL(hash, document.baseURI).toString();
  const options = {
    body,
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
    tag: 'malmun-scheduled-call',
    renotify: true,
    requireInteraction: true,
    vibrate: [400, 180, 400, 180, 600],
    data: { url, scenario, test },
  };

  const reg = await swRegistration();
  if (reg && typeof reg.showNotification === 'function') {
    try {
      await reg.showNotification(title, options);
      return true;
    } catch (e) {
      /* 아래 기본 Notification 으로 */
    }
  }
  try {
    // eslint-disable-next-line no-new
    new Notification(title, { ...options, data: undefined });
    return true;
  } catch (e) {
    return false;
  }
}

export async function closeIncomingNotification() {
  const reg = await swRegistration();
  if (!reg || typeof reg.getNotifications !== 'function') return;
  try {
    const list = await reg.getNotifications({ tag: 'malmun-scheduled-call' });
    list.forEach((n) => n.close());
  } catch (e) {
    /* noop */
  }
}

/* ────────────────────────────── 벨소리 (Web Audio) ────────────────────────────── */

let audioCtx = null;
let ringTimer = null;
let ringNodes = [];

function getCtx() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  return audioCtx;
}

/** 사용자 제스처 안에서 호출 — 이후 자동으로 벨소리를 낼 수 있게 오디오 잠금을 푼다 */
export function primeRingtone() {
  const ctx = getCtx();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
}

function chime(ctx) {
  const notes = [
    { f: 659.25, at: 0 }, // E5
    { f: 830.61, at: 0.2 }, // G#5
    { f: 987.77, at: 0.4 }, // B5
  ];
  const base = ctx.currentTime + 0.02;
  notes.forEach(({ f, at }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = f;
    gain.gain.setValueAtTime(0.0001, base + at);
    gain.gain.linearRampToValueAtTime(0.16, base + at + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, base + at + 0.9);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(base + at);
    osc.stop(base + at + 1.0);
    ringNodes.push(osc);
  });
}

/**
 * 벨소리 시작. 자동재생이 막혀 있으면 조용히 아무 일도 하지 않는다(화면·진동은 그대로).
 * @returns {{ stop: () => void }}
 */
export function startRingtone() {
  const stop = () => {
    if (ringTimer) {
      clearInterval(ringTimer);
      ringTimer = null;
    }
    ringNodes.forEach((node) => {
      try { node.stop(); } catch (e) { /* noop */ }
      try { node.disconnect(); } catch (e) { /* noop */ }
    });
    ringNodes = [];
  };
  const ctx = getCtx();
  if (!ctx) return { stop };
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  stop();
  chime(ctx);
  ringTimer = setInterval(() => chime(ctx), 2400);
  return { stop };
}

/* ────────────────────────────── 기타 ────────────────────────────── */

export function vibrateIncoming() {
  try {
    if (navigator.vibrate) navigator.vibrate([400, 180, 400, 180, 600]);
  } catch (e) {
    /* noop */
  }
}

export function stopVibrate() {
  try {
    if (navigator.vibrate) navigator.vibrate(0);
  } catch (e) {
    /* noop */
  }
}

/** 한국어 전화 인사 — 예약 전화를 받으면 민준 선생님이 먼저 건네는 말.
 *  openerKo(그 시나리오의 첫 문장)을 넘기면 인사와 첫 문장을 '한 번의 발화'로 합친다. */
export function buildPhoneGreeting(topicKo, openerKo) {
  const topic = String(topicKo || '한국어 회화').trim();
  // 조사 '으로/로' — 받침이 있으면 '으로'(카페 주문→으로), 없으면 '로'(자기소개→로)
  const last = topic.charCodeAt(topic.length - 1);
  const batchim = last >= 0xac00 && last <= 0xd7a3 ? (last - 0xac00) % 28 !== 0 : false;
  const head = `안녕하세요! 민준 선생님의 예약 한국어 통화예요. 오늘은 ${topic}${batchim ? '으로' : '로'} 이야기해요.`;
  const opener = String(openerKo || '').trim();
  if (!opener) return `${head} 잘 들려요? 그럼 시작해 볼까요?`;
  return `${head} ${opener}`;
}
