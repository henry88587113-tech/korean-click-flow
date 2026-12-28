/**
 * errorReporter.js — 실시간 오류 자동 수집 + 🐛 버그 신고 버튼 (4개 사이트 공용)
 *
 * 영고 · 말문클릭 · 플레이온 · 배틀링고에 같은 파일로 들어간다. 고칠 때는 4개 저장소에 함께 반영한다.
 *
 * 왜 Firebase SDK 를 쓰지 않나
 *  · 사이트마다 Firebase 프로젝트가 달라서(영고 speak-young-go-live · 말문클릭 korean-click-flow ·
 *    플레이온 playon-academy · 배틀링고 자체 DB) SDK 앱을 하나 더 띄우면 번들이 커지고 초기화가 꼬인다.
 *  · 대신 playon-academy 의 Firestore REST API 에 익명 세션으로 바로 쓴다. 추가 용량 0KB, 비용 0원.
 *  · Firestore 규칙: 읽기는 공개, 쓰기는 로그인 세션만 — 익명 로그인으로 충족한다.
 *
 * 수집 내용
 *  · runtime_errors : window 'error' · 'unhandledrejection' · React ErrorBoundary 크래시
 *  · bug_reports     : 사용자가 🐛 버튼으로 직접 남긴 신고
 *
 * 안전장치
 *  · 같은 오류는 60초에 1건만 전송(스팸·폭주 방지) — sessionStorage 에도 기록해 새로고침 후에도 유지
 *  · 청크 로드 실패·IndexedDB 오류처럼 폭주하는 오류는 10분에 1건만 전송
 *  · 한 페이지에서 자동 수집은 최대 10건까지
 *  · localhost·127.0.0.1 에서는 보내지 않는다(개발 중 소음 방지)
 *  · 12/19 대회 문서(6b1656b5a577e5fc7dee2f4e) 등 서비스 데이터는 읽지도 쓰지도 않는다.
 *
 * 사용법 (main.jsx)
 *   import { installErrorCollector, BugErrorBoundary, installBugButton } from './lib/errorReporter';
 *   installErrorCollector({ site: 'younggo' });
 *   installBugButton({ site: 'younggo' });
 *   <BugErrorBoundary site="younggo"><App /></BugErrorBoundary>
 */
import React from 'react';

const FB = {
  projectId: 'playon-academy',
  apiKey: 'AIzaSyC9HzfiqS21HlJfK31lkr7YpIV4HLUTMqQ',
};
const SITE_LABELS = {
  younggo: '영고',
  malmun: '말문클릭',
  'korean-click-flow': '말문클릭',
  playon: '플레이온',
  battlelingo: '배틀링고',
};

const DEDUPE_MS = 60 * 1000;
const LONG_DEDUPE_MS = 10 * 60 * 1000; // 청크·저장소 오류처럼 반복 폭주하는 오류는 10분에 1건만
const DEDUPE_STORE_KEY = 'bmn_err_dedupe_v1';
const DEDUPE_STORE_TTL_MS = 30 * 60 * 1000;
const MAX_AUTO_PER_PAGE = 10;
const TOKEN_KEY = 'bmn_error_token_v1';

const sent = new Map(); // messageHash -> ts
let autoCount = 0;
let tokenCache = null;
let tokenExpiry = 0;

/** 반복 폭주하는 오류인가 — 새로고침을 반복해도 같은 보고가 쏟아지지 않게 긴 디듀프 창을 쓴다. */
function isBurstProne(message) {
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError|Loading (?:CSS )?chunk [\w-]+ failed|Failed to load module script|Unable to open database file on disk/i.test(String(message || ''));
}

/** '[React] ' 접두사만 다른 같은 오류를 같은 키로 묶는다. */
function normalizeMessageKey(message) {
  return String(message || '').replace(/^\[React\]\s*/, '').trim();
}

function readDedupeStore() {
  try {
    return JSON.parse(sessionStorage.getItem(DEDUPE_STORE_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function writeDedupeStore(store) {
  try {
    sessionStorage.setItem(DEDUPE_STORE_KEY, JSON.stringify(store));
  } catch {
    /* noop */
  }
}

function nowIso() {
  return new Date().toISOString();
}

function isLocal() {
  const h = typeof location !== 'undefined' ? location.hostname : '';
  return h === 'localhost' || h === '127.0.0.1' || h === '' || h.endsWith('.local');
}

function routeOf() {
  try {
    return (location.pathname + location.search + location.hash).slice(0, 300);
  } catch {
    return '';
  }
}

function hash(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i += 1) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return String(h);
}

function stackTop(stack) {
  const line = String(stack || '').split('\n').find((l) => /at\s|@/.test(l) && !/errorReporter/.test(l));
  return String(line || '').trim().slice(0, 200);
}

function throttled(key, message = '') {
  const t = Date.now();
  const ttl = isBurstProne(message) ? LONG_DEDUPE_MS : DEDUPE_MS;
  const last = sent.get(key) || 0;
  if (t - last < ttl) return true;
  // 새로고침(페이지 재로드)으로 메모리 dedupe 가 초기화돼도 같은 탭 세션 안에서는 다시 보내지 않는다.
  const store = readDedupeStore();
  const lastSession = Number(store[key] || 0);
  if (t - lastSession < ttl) {
    sent.set(key, t);
    return true;
  }
  sent.set(key, t);
  for (const k of Object.keys(store)) {
    if (t - Number(store[k] || 0) > DEDUPE_STORE_TTL_MS) delete store[k];
  }
  store[key] = t;
  writeDedupeStore(store);
  return false;
}

async function getIdToken() {
  if (tokenCache && Date.now() < tokenExpiry) return tokenCache;
  // 같은 탭에서 이미 받아 둔 토큰이 있으면 재사용한다.
  try {
    const saved = JSON.parse(sessionStorage.getItem(TOKEN_KEY) || 'null');
    if (saved && saved.token && Date.now() < saved.exp) {
      tokenCache = saved.token;
      tokenExpiry = saved.exp;
      return tokenCache;
    }
  } catch {
    /* sessionStorage 차단 환경 무시 */
  }
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${FB.apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ returnSecureToken: true }),
  });
  if (!res.ok) return '';
  const json = await res.json();
  const token = json.idToken || '';
  if (token) {
    tokenCache = token;
    tokenExpiry = Date.now() + 50 * 60 * 1000;
    try {
      sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ token, exp: tokenExpiry }));
    } catch {
      /* noop */
    }
  }
  return token;
}

function toFields(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v == null || v === '') continue;
    if (k === 'ts' || k === 'created_at') fields[k] = { timestampValue: String(v) };
    else fields[k] = { stringValue: String(v).slice(0, 4000) };
  }
  return fields;
}

async function writeDoc(collection, data) {
  const token = await getIdToken();
  if (!token) return { ok: false, error: 'no-session' };
  const url = `https://firestore.googleapis.com/v1/projects/${FB.projectId}/databases/(default)/documents/${collection}?key=${FB.apiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ fields: toFields(data) }),
  });
  if (res.ok) {
    const json = await res.json().catch(() => ({}));
    return { ok: true, id: String(json.name || '').split('/').pop() };
  }
  if (res.status === 401 || res.status === 403) {
    tokenCache = null;
    tokenExpiry = 0;
    try {
      sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      /* noop */
    }
  }
  const body = await res.text().catch(() => '');
  return { ok: false, error: `${res.status} ${body.slice(0, 120)}` };
}

/**
 * 교차 출처(외부) 스크립트에서 난 오류는 브라우저 보안 정책 때문에
 * 메시지가 정확히 "Script error." / "Script error" 이고 스택이 비어 있다.
 * 사이트 코드와 무관한 외부 확장·스크립트 소음이므로 runtime_errors 로 보내지 않는다.
 */
export function isCrossOriginScriptError(message, stack) {
  const m = String(message || '').trim();
  const s = String(stack || '').trim();
  return (m === 'Script error.' || m === 'Script error') && !s;
}

/** 런타임 오류 1건 기록 (자동 수집) */
export function reportRuntimeError({ site, message, stack, source = 'auto' }) {
  if (isLocal()) return Promise.resolve({ ok: false, skipped: 'local' });
  const msg = String(message || '').slice(0, 800);
  if (!msg) return Promise.resolve({ ok: false, skipped: 'empty' });
  if (isCrossOriginScriptError(msg, stack)) return Promise.resolve({ ok: false, skipped: 'cross-origin' });
  const key = hash(`${site}|${routeOf()}|${normalizeMessageKey(msg)}`);
  if (throttled(key, msg)) return Promise.resolve({ ok: false, skipped: 'duplicate' });
  if (autoCount >= MAX_AUTO_PER_PAGE) return Promise.resolve({ ok: false, skipped: 'limit' });
  autoCount += 1;
  return writeDoc('runtime_errors', {
    site,
    site_label: SITE_LABELS[site] || site,
    route: routeOf(),
    message: msg,
    stack_top: stackTop(stack),
    source,
    ts: nowIso(),
    ua: navigator.userAgent.slice(0, 300),
    status: 'new',
  }).catch(() => ({ ok: false, error: 'network' }));
}

/* ── 🚨 사용자 실시간 막힘(조용한 실패) 신고 ─────────────────────────
 * 빨간 JS 오류 창 없이 조용히 막히는 사용자 실패를 runtime_errors 에
 * category:'user_block' 1줄로 보낸다(playon-academy 스키마 · 관제탑 bmn-monitor).
 *   · target: 로그인/가입 실패 · 게임/코스/시험 시작 실패 · 결과/점수 저장 실패
 *   · 개인정보 0 — 이메일·이름·비밀번호·토큰은 절대 보내지 않는다(scrubPii 로 한 번 더 지운다)
 *   · 같은 실패(action+code+message)는 30초에 1건만 (sessionStorage 로 새로고침 후에도 유지)
 *   · QA/localhost 자동 제외(?qa=1·e2e=1·robot=1·exclude=1·me=1 · navigator.webdriver · Headless UA · bmn_exclude_visit)
 *   · 실패해도 로그인·게임·저장 흐름에는 아무 영향 없음(조용히 무시)
 *   · 로그인 팝업을 사용자가 닫은 경우(auth/popup-closed-by-user · auth/cancelled-popup-request)는
 *     severity:'cancel' 참고 구분으로 보낸다.
 */
const BLOCK_DEDUPE_MS = 30 * 1000;
const BLOCK_MAX_PER_PAGE = 20;
const blockSent = new Map();
let blockCount = 0;
const BLOCK_EXCLUDE_UA_RE = /HeadlessChrome|Playwright|Puppeteer|bot|crawler|spider/i;
const BLOCK_EXCLUDE_URL_RE = /(?:^|[?&#])(?:qa|e2e|robot|exclude|me)=1(?:&|$)/i;
const BLOCK_CANCEL_CODE_RE = /(?:^|[\/])(?:auth\/)?(?:popup-closed-by-user|popup_closed_by_user|cancelled-popup-request|popup_closed)$/i;

export function isQaOrLocal() {
  if (isLocal()) return true;
  try {
    if (typeof location !== 'undefined' && BLOCK_EXCLUDE_URL_RE.test(`${location.search || ''}&${location.hash || ''}`)) return true;
  } catch { /* noop */ }
  try {
    if (typeof navigator !== 'undefined') {
      if (navigator.webdriver === true) return true;
      if (BLOCK_EXCLUDE_UA_RE.test(navigator.userAgent || '')) return true;
    }
  } catch { /* noop */ }
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem('bmn_exclude_visit') === '1') return true;
  } catch { /* noop */ }
  return false;
}

/** 이메일·토큰·비밀번호처럼 보이는 조각은 지운다 — 남는 것은 '어떤 기능이 어떤 코드로 막혔는지' 뿐 */
export function scrubPii(text) {
  let s = String(text || '');
  s = s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '(이메일)');
  s = s.replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer (토큰)');
  s = s.replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}/g, '(토큰)');
  s = s.replace(/(password|passwd|pwd|token|secret|idToken|refreshToken)\s*[=:]\s*\S+/gi, '$1=(가림)');
  return s;
}

function isMobileDevice() {
  try {
    const ua = String(navigator.userAgent || '');
    if (/iPad|iPhone|iPod|Android|Mobile/i.test(ua)) return true;
    if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(max-width: 820px)').matches) return true;
  } catch { /* noop */ }
  return false;
}

/**
 * 사용자 실시간 막힘 신고 — reportUserBlock({ site, action, code, message })
 *  action: login · signup · game_start · score_save · result_save · save …
 */
export function reportUserBlock({ site, action, code = '', message = '' } = {}) {
  try {
    if (isQaOrLocal()) return Promise.resolve({ ok: false, skipped: 'qa-or-local' });
    const act = String(action || 'unknown').slice(0, 40);
    const cd = String(code || '').slice(0, 80);
    const msg = scrubPii(String(message || '')).slice(0, 400);
    const key = `block|${site}|${act}|${cd}|${msg.slice(0, 120)}`;
    const now = Date.now();
    const last = blockSent.get(key) || 0;
    if (now - last < BLOCK_DEDUPE_MS) return Promise.resolve({ ok: false, skipped: 'duplicate' });
    if (blockCount >= BLOCK_MAX_PER_PAGE) return Promise.resolve({ ok: false, skipped: 'limit' });
    blockSent.set(key, now);
    blockCount += 1;
    const severity = BLOCK_CANCEL_CODE_RE.test(cd) ? 'cancel' : 'block';
    return writeDoc('runtime_errors', {
      site,
      site_label: SITE_LABELS[site] || site,
      category: 'user_block',
      action: act,
      code: cd,
      severity,
      device: isMobileDevice() ? 'mobile' : 'pc',
      message: msg || `${act} 실패`,
      route: routeOf(),
      source: 'user_block',
      ts: nowIso(),
      ua: String((typeof navigator !== 'undefined' && navigator.userAgent) || '').slice(0, 300),
      status: 'new',
    }).catch(() => ({ ok: false, error: 'network' }));
  } catch (e) {
    return Promise.resolve({ ok: false, error: String((e && e.message) || e) });
  }
}

/** 사용자가 남긴 버그 신고 */
export function reportUserBug({ site, message, contact = '' }) {
  const text = String(message || '').trim().slice(0, 1000);
  if (!text) return Promise.resolve({ ok: false, error: 'empty' });
  return writeDoc('bug_reports', {
    site,
    site_label: SITE_LABELS[site] || site,
    route: routeOf(),
    message: text,
    contact: String(contact || '').trim().slice(0, 120),
    ts: nowIso(),
    ua: navigator.userAgent.slice(0, 300),
    status: 'new',
  }).catch(() => ({ ok: false, error: 'network' }));
}

/** 문항 신고 — 게임 화면의 🐛 버튼이 바로 부른다(한 번 누르면 접수). */
export function reportQuestionIssue({ site, game = '', question = '', note = '', contact = '' }) {
  const q = String(question || '').trim().slice(0, 300);
  const g = String(game || '').trim().slice(0, 60);
  const message = [g ? `[${g}] ${note || '문항 신고'}` : (note || '문항 신고'), q ? `문제: ${q}` : '문제: (화면에서 읽지 못함)']
    .join(' · ')
    .slice(0, 1000);
  return writeDoc('bug_reports', {
    site,
    site_label: SITE_LABELS[site] || site,
    kind: 'question',
    game: g,
    question,
    route: routeOf(),
    message,
    contact: String(contact || '').trim().slice(0, 120),
    ts: nowIso(),
    ua: navigator.userAgent.slice(0, 300),
    status: 'new',
  }).catch(() => ({ ok: false, error: 'network' }));
}

/** 전역 오류 수집기 설치 — 앱 시작 때 1번 부른다. */
export function installErrorCollector({ site }) {
  if (typeof window === 'undefined' || window.__bmnErrorCollector) return;
  window.__bmnErrorCollector = { site };
  window.addEventListener('error', (event) => {
    // 외부 스크립트 로드 실패도 잡되, Firestore/인증 요청 실패는 소음이 커서 건너뛴다.
    const msg = event?.message || (event?.target && `resource load failed: ${event.target.src || event.target.href || ''}`) || '';
    if (/firestore|identitytoolkit|net::ERR|Failed to load resource/i.test(String(msg))) return;
    const stack = event?.error?.stack || '';
    // 교차 출처 외부 스크립트의 빈 "Script error." 소음은 버린다.
    if (isCrossOriginScriptError(msg, stack)) return;
    reportRuntimeError({ site, message: msg, stack });
  });
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event?.reason;
    const msg = typeof reason === 'string' ? reason : (reason?.message || String(reason || ''));
    if (/firestore|identitytoolkit|net::ERR|AbortError/i.test(String(msg))) return;
    if (isCrossOriginScriptError(msg, reason?.stack || '')) return;
    reportRuntimeError({ site, message: msg || 'unhandledrejection', stack: reason?.stack || '', source: 'promise' });
  });
  // 검수용: 콘솔에서 window.bmnReportError('메시지') 로 1건 보낼 수 있게 한다.
  window.bmnReportError = (message) => reportRuntimeError({ site, message, stack: '', source: 'manual' });
  // 검수용: 콘솔에서 window.bmnReportUserBlock({ action: 'login', code: 'test', message: '…' }) 로 1건 보낼 수 있게 한다.
  window.bmnReportUserBlock = (opts) => reportUserBlock({ site, ...(opts || {}) });
}

/* ── 🔁 청크 로드 실패(새 배포 직후 열린 옛 탭 · 느린 통신) 자동 복구 ─────────────
   새로 배포되면 assets 의 해시 파일 이름이 바뀌고, 느린 통신에서는 청크 요청이 일시 실패할 수 있다.
   "Failed to fetch dynamically imported module: .../chunk-XXXX.js" 가 나면,
   이 사이트의 오래된 서비스워커·Cache Storage 를 지우고 ?_r=<ts> 캐시 버스트로 1회만 완전히 새로 불러온다.
   무한 새로고침을 막기 위해 sessionStorage 에 시도 횟수·시각을 남긴다(같은 세션 최대 2회 · 60초 간격).
   정상 부팅이 12초 이상 유지되면 가드를 풀어 다음 배포 때 다시 자동 복구되게 한다. */
const CHUNK_RELOAD_KEY = 'bmn_chunk_reload_v1'; // { ts, n }
const CHUNK_RELOAD_GAP_MS = 60 * 1000;
const CHUNK_RELOAD_MAX = 2;
const HEALTHY_CLEAR_MS = 12000;

// 사이트별 Cache Storage 접두사 — 같은 origin(github.io)의 다른 사이트 캐시는 절대 지우지 않는다.
const CACHE_PREFIX_BY_SITE = {
  malmun: 'malmunclick-',
  younggo: 'younggo-',
  playon: 'playon-shell-',
  battlelingo: 'battlelingo-',
};

let recoverySite = 'malmun';
let chunkErrorSeen = false;

export function isChunkLoadError(error) {
  const msg = String(error?.message || error || '');
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError|Loading (?:CSS )?chunk [\w-]+ failed|Failed to load module script/i.test(msg);
}

/** 현재 사이트 폴더(scope) 경로 — 예: /korean-click-flow/ */
function siteScopePath() {
  try {
    return new URL('./', location.href).pathname;
  } catch {
    return '/';
  }
}

/** 이 사이트의 서비스워커만 해제한다(같은 origin 의 다른 사이트 SW 는 그대로 둔다). */
function unregisterSiteServiceWorkers() {
  try {
    if (typeof navigator === 'undefined' || !navigator.serviceWorker || !navigator.serviceWorker.getRegistrations) {
      return Promise.resolve();
    }
    const scope = siteScopePath();
    return navigator.serviceWorker.getRegistrations().then((regs) =>
      Promise.all(
        regs
          .filter((r) => {
            try {
              return new URL(r.scope).pathname === scope;
            } catch {
              return false;
            }
          })
          .map((r) => r.unregister().catch(() => false))
      )
    );
  } catch {
    return Promise.resolve();
  }
}

/** 이 사이트의 Cache Storage 만 전부 삭제한다. */
function clearSiteCaches(site) {
  try {
    const prefix = CACHE_PREFIX_BY_SITE[site] || '';
    if (!prefix || typeof caches === 'undefined' || !caches.keys) return Promise.resolve();
    return caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith(prefix)).map((k) => caches.delete(k).catch(() => false)))
    );
  } catch {
    return Promise.resolve();
  }
}

async function clearSiteServiceWorkerAndCaches(site) {
  await Promise.all([unregisterSiteServiceWorkers(), clearSiteCaches(site)]);
  try {
    sessionStorage.removeItem('bmn_error_token_v1');
  } catch {
    /* noop */
  }
}

function navigateFresh() {
  try {
    const u = new URL(location.href);
    u.searchParams.set('_r', String(Date.now()));
    location.replace(u.toString());
  } catch {
    try { location.reload(); } catch { /* noop */ }
  }
}

/** 완전 새로고침: 이 사이트의 SW 해제 + Cache Storage 삭제 + ?_r=<ts> 캐시 버스트 (최대 1.5초만 기다림) */
export async function hardReloadFresh({ site = recoverySite } = {}) {
  await Promise.race([
    clearSiteServiceWorkerAndCaches(site),
    new Promise((resolve) => setTimeout(resolve, 1500)),
  ]);
  navigateFresh();
}

/** [새로고침] 버튼용 — 사용자가 직접 눌렀을 때는 가드를 초기화하고 완전 새로고침한다. */
export function manualFreshReload({ site = recoverySite } = {}) {
  try { sessionStorage.removeItem(CHUNK_RELOAD_KEY); } catch { /* noop */ }
  return hardReloadFresh({ site });
}

/** 청크 로드 실패 시 1회만 자동 강제 새로고침 — 최근에 이미 시도했거나 횟수를 넘으면 false (무한 새로고침 방지) */
export function reloadOnceForChunkError(site = recoverySite) {
  chunkErrorSeen = true;
  try {
    const now = Date.now();
    let state = { ts: 0, n: 0 };
    try {
      state = JSON.parse(sessionStorage.getItem(CHUNK_RELOAD_KEY) || 'null') || state;
    } catch {
      state = { ts: 0, n: 0 };
    }
    if (Number(state.n) >= CHUNK_RELOAD_MAX) return false;
    if (Number(state.ts) && now - Number(state.ts) < CHUNK_RELOAD_GAP_MS) return false;
    sessionStorage.setItem(CHUNK_RELOAD_KEY, JSON.stringify({ ts: now, n: Number(state.n || 0) + 1 }));
  } catch (e) {
    // sessionStorage 를 쓸 수 없으면 무한 새로고침 위험이 있어 자동 새로고침하지 않는다.
    return false;
  }
  hardReloadFresh({ site });
  return true;
}

/** 캐시 버스트용 임시 쿼리(?_r=)를 주소창에서 지워 깔끔하게 되돌린다. */
function stripCacheBustParam() {
  try {
    const u = new URL(location.href);
    if (!u.searchParams.has('_r')) return;
    u.searchParams.delete('_r');
    const clean = u.pathname + (u.search ? u.search : '') + u.hash;
    window.history.replaceState(window.history.state, '', clean);
  } catch {
    /* noop */
  }
}

/** 청크 로드 실패 자동 복구 설치 — main.jsx 에서 한 번 호출한다. */
export function installChunkLoadRecovery({ site = 'malmun' } = {}) {
  if (typeof window === 'undefined') return;
  recoverySite = site;
  stripCacheBustParam();
  // 자동 새로고침 후 12초 동안 청크 오류 없이 정상이면 가드를 푼다(다음 배포 때 다시 복구되도록).
  try {
    if (sessionStorage.getItem(CHUNK_RELOAD_KEY)) {
      setTimeout(() => {
        if (!chunkErrorSeen) {
          try { sessionStorage.removeItem(CHUNK_RELOAD_KEY); } catch { /* noop */ }
        }
      }, HEALTHY_CLEAR_MS);
    }
  } catch {
    /* noop */
  }
  // Vite 가 dynamic import 프리로드 실패 때 쏘는 이벤트
  window.addEventListener('vite:preloadError', (event) => {
    try { event.preventDefault(); } catch { /* noop */ }
    reloadOnceForChunkError(site);
  });
  window.addEventListener('unhandledrejection', (event) => {
    if (isChunkLoadError(event?.reason)) {
      try { event.preventDefault(); } catch { /* noop */ }
      reloadOnceForChunkError(site);
    }
  });
  window.addEventListener('error', (event) => {
    if (isChunkLoadError(event?.error || event?.message)) reloadOnceForChunkError(site);
  }, true);
}

/* ── React 크래시 경계 ─────────────────────────────────────── */
export class BugErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { crashed: false };
  }

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  componentDidCatch(error, info) {
    const site = this.props.site || 'unknown';
    reportRuntimeError({
      site,
      message: `[React] ${error?.message || error}`,
      stack: `${error?.stack || ''}\n${info?.componentStack || ''}`,
      source: 'boundary',
    });
    // lazy 페이지 청크 로드 실패면 오래된 SW 캐시를 지우고 1회 자동 새로고침해 새 배포본을 받는다.
    if (isChunkLoadError(error)) reloadOnceForChunkError(site);
  }

  render() {
    if (!this.state.crashed) return this.props.children;
    const site = this.props.site || recoverySite;
    return React.createElement(
      'div',
      {
        style: {
          minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center',
          justifyContent: 'center', gap: 12, padding: 24, textAlign: 'center',
          fontFamily: 'system-ui, -apple-system, "Malgun Gothic", sans-serif',
        },
      },
      React.createElement('div', { style: { fontSize: 44 } }, '🛠️'),
      React.createElement('div', { style: { fontSize: 18, fontWeight: 800, color: '#0f172a' } },
        '화면을 그리는 중 문제가 생겼어요'),
      React.createElement('div', { style: { fontSize: 15, fontWeight: 700, color: '#334155' } },
        'Something went wrong while opening this page'),
      React.createElement('div', { style: { fontSize: 13, color: '#64748b', lineHeight: 1.6 } },
        '이 내용은 자동으로 개발팀에 전달됐습니다. 아래 새로고침 버튼을 누르면 최신 버전으로 다시 불러옵니다.'),
      React.createElement('div', { style: { fontSize: 13, color: '#64748b', lineHeight: 1.6 } },
        'The details were sent to our team automatically. Tap Refresh to load the latest version.'),
      React.createElement(
        'button',
        {
          type: 'button',
          'data-testid': 'bmn-error-refresh',
          onClick: () => { manualFreshReload({ site }); },
          style: {
            border: 0, borderRadius: 12, padding: '12px 22px', fontWeight: 800, fontSize: 15,
            background: '#0f172a', color: '#fff', cursor: 'pointer', marginTop: 4,
          },
        },
        '🔄 새로고침 · Refresh',
      ),
    );
  }
}

/* ── 🐛 버그 신고 버튼 ─────────────────────────────────────── */
const CSS = `
.bmn-bug-btn{position:fixed;right:10px;bottom:calc(10px + env(safe-area-inset-bottom));z-index:2147483000;
  width:40px;height:40px;border:0;border-radius:999px;padding:0;
  display:inline-flex;align-items:center;justify-content:center;font-size:18px;line-height:1;
  background:rgba(15,23,42,.66);color:#fff;cursor:pointer;
  box-shadow:0 3px 12px rgba(2,6,23,.26);opacity:.72;transition:opacity .15s,transform .15s,background .15s;
  font-family:inherit;-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}
.bmn-bug-btn:hover{opacity:1;transform:translateY(-1px);background:rgba(15,23,42,.9)}
.bmn-bug-btn:active{transform:translateY(0)}
@media print{.bmn-bug-btn{display:none}}
.bmn-bug-back{position:fixed;inset:0;z-index:2147483001;background:rgba(2,6,23,.55);display:flex;
  align-items:flex-end;justify-content:center;padding:14px}
.bmn-bug-card{width:100%;max-width:440px;background:#fff;border-radius:18px;padding:16px;box-shadow:0 18px 48px rgba(2,6,23,.32);
  font-family:system-ui,-apple-system,"Malgun Gothic",sans-serif;color:#0f172a}
.bmn-bug-card h3{margin:0 0 4px;font-size:16px;font-weight:900}
.bmn-bug-card p{margin:0 0 10px;font-size:12px;color:#64748b;line-height:1.5}
.bmn-bug-card textarea,.bmn-bug-card input{width:100%;box-sizing:border-box;border:1.5px solid #e2e8f0;border-radius:11px;
  padding:10px 11px;font-size:13px;font-family:inherit;outline:none;margin-bottom:8px;background:#f8fafc;color:#0f172a}
.bmn-bug-card textarea:focus,.bmn-bug-card input:focus{border-color:#0ea5e9;background:#fff}
.bmn-bug-row{display:flex;gap:8px;margin-top:2px}
.bmn-bug-row button{flex:1;border:0;border-radius:12px;padding:12px;font-size:13.5px;font-weight:900;cursor:pointer;font-family:inherit}
.bmn-bug-send{background:#0f172a;color:#fff}
.bmn-bug-send[disabled]{opacity:.55;cursor:default}
.bmn-bug-cancel{background:#eef2f7;color:#334155}
.bmn-bug-done{font-size:13px;font-weight:800;color:#047857;background:#ecfdf5;border:1px solid #a7f3d0;
  border-radius:11px;padding:11px;text-align:center;margin-bottom:8px}
`;

function injectCss() {
  if (document.getElementById('bmn-bug-style')) return;
  const style = document.createElement('style');
  style.id = 'bmn-bug-style';
  style.textContent = CSS;
  document.head.appendChild(style);
}

/** 버그 신고 버튼·입력창 문구 — 사이트 언어(<html lang>)에 맞춰 한국어/영어 (그 밖의 언어는 영어) */
const BUG_UI = {
  ko: {
    title: '버그 신고', tip: '버그 신고 — 불편한 점을 알려 주세요', head: '🐛 버그 신고',
    desc: '불편한 점을 한 줄로 알려 주세요. 지금 화면 주소와 함께 개발팀에 바로 전달됩니다.',
    msgPh: '예) 방탈출 3번 문에서 정답을 맞혔는데 안 열려요', contactPh: '연락처(선택) — 답을 받고 싶으면 적어 주세요',
    cancel: '취소', send: '보내기', empty: '내용을 한 줄 적어 주세요', sending: '보내는 중…',
    done: '✅ 접수됐습니다. 고맙습니다!', fail: '전송이 안 됐어요. 잠시 뒤 다시 시도해 주세요.',
  },
  en: {
    title: 'Report a bug', tip: 'Report a bug — tell us what went wrong', head: '🐛 Report a bug',
    desc: 'Describe the problem in one line. It is sent to the team together with the current page address.',
    msgPh: 'e.g. The answer was right at door 3 but the door did not open', contactPh: 'Contact (optional) — leave it if you want a reply',
    cancel: 'Cancel', send: 'Send', empty: 'Please write one line first', sending: 'Sending…',
    done: '✅ Received. Thank you!', fail: 'Could not send. Please try again in a moment.',
  },
};
function bugUi() {
  try {
    const l = String((typeof document !== 'undefined' && document.documentElement.getAttribute('lang')) || 'ko').toLowerCase();
    return l.startsWith('ko') ? BUG_UI.ko : BUG_UI.en;
  } catch (_) {
    return BUG_UI.ko;
  }
}

/** 🐛 버그 신고 버튼 + 입력창 설치 */
export function installBugButton({ site }) {
  if (typeof document === 'undefined' || document.getElementById('bmn-bug-btn')) return;
  injectCss();
  const btn = document.createElement('button');
  btn.id = 'bmn-bug-btn';
  btn.className = 'bmn-bug-btn';
  btn.type = 'button';
  const syncLabels = () => {
    const T = bugUi();
    btn.title = T.tip;
    btn.setAttribute('aria-label', T.title);
  };
  syncLabels();
  btn.innerHTML = '<span aria-hidden="true">🐛</span>';
  // 사이트 언어가 바뀌면 버튼 라벨도 따라 바꾼다 (영어 모드에서 한국어 aria/title 잔존 방지)
  try {
    let last = String(document.documentElement.getAttribute('lang') || '');
    new MutationObserver(() => {
      const cur = String(document.documentElement.getAttribute('lang') || '');
      if (cur !== last) { last = cur; syncLabels(); }
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  } catch (_) {}

  const open = () => {
    const U = bugUi();
    const back = document.createElement('div');
    back.className = 'bmn-bug-back';
    back.innerHTML = `
      <div class="bmn-bug-card" role="dialog" aria-modal="true" aria-label="${U.title}">
        <h3>${U.head}</h3>
        <p>${U.desc}</p>
        <div class="bmn-bug-done" style="display:none"></div>
        <textarea id="bmn-bug-msg" rows="3" maxlength="1000" placeholder="${U.msgPh}"></textarea>
        <input id="bmn-bug-contact" type="text" maxlength="120" placeholder="${U.contactPh}" />
        <div class="bmn-bug-row">
          <button type="button" class="bmn-bug-cancel" id="bmn-bug-cancel">${U.cancel}</button>
          <button type="button" class="bmn-bug-send" id="bmn-bug-send">${U.send}</button>
        </div>
      </div>`;
    document.body.appendChild(back);
    const msgEl = back.querySelector('#bmn-bug-msg');
    const contactEl = back.querySelector('#bmn-bug-contact');
    const sendEl = back.querySelector('#bmn-bug-send');
    const doneEl = back.querySelector('.bmn-bug-done');
    const close = () => back.remove();
    msgEl.focus();
    back.addEventListener('click', (e) => { if (e.target === back) close(); });
    back.querySelector('#bmn-bug-cancel').addEventListener('click', close);
    sendEl.addEventListener('click', async () => {
      const text = msgEl.value.trim();
      if (!text) { msgEl.focus(); msgEl.placeholder = U.empty; return; }
      sendEl.disabled = true;
      sendEl.textContent = U.sending;
      const res = await reportUserBug({ site, message: text, contact: contactEl.value });
      sendEl.disabled = false;
      sendEl.textContent = U.send;
      if (res.ok) {
        doneEl.style.display = 'block';
        doneEl.textContent = U.done;
        msgEl.value = '';
        contactEl.value = '';
        setTimeout(close, 1600);
      } else {
        doneEl.style.display = 'block';
        doneEl.style.background = '#fef2f2';
        doneEl.style.borderColor = '#fecaca';
        doneEl.style.color = '#b91c1c';
        doneEl.textContent = U.fail;
      }
    });
  };

  btn.addEventListener('click', open);
  document.body.appendChild(btn);
}
