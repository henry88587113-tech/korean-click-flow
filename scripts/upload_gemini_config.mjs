#!/usr/bin/env node
/**
 * upload_gemini_config.mjs — 말문클릭 AI 튜터의 실시간 Gemini 설정을 Firestore 에 올린다.
 *
 * - API 키는 환경변수 GEMINI_FREE_LIVE_KEY 에서만 읽는다(소스·로그·커밋에 값이 남지 않는다).
 * - 저장 위치: Firestore `app_settings/gemini_tutor` (말문클릭 전용 프로젝트 korean-click-flow)
 * - 프론트엔드는 이 문서를 읽어 Gemini 를 호출하고, 문서가 없거나 호출이 실패하면 내장 엔진으로 넘어간다.
 *
 * 실행:
 *   GEMINI_FREE_LIVE_KEY=... node scripts/upload_gemini_config.mjs
 *   GEMINI_FREE_LIVE_KEY=... node scripts/upload_gemini_config.mjs --check   (저장된 문서 확인)
 */
const PROJECT = 'korean-click-flow';
const API_KEY = 'AIzaSyClwPnSFcLPbn3-urvwyhShoa_hBb-QlRQ';
const ADMIN_EMAIL = process.env.MALMUNCLICK_ADMIN_EMAIL || '';
const ADMIN_PASSWORD = process.env.MALMUNCLICK_ADMIN_PASSWORD || '';
const DB = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const DOC_PATH = 'app_settings/gemini_tutor';

const MODEL = 'gemini-3.5-flash-lite';
const TRIAL_LIMIT = 5;

const secret = process.env.GEMINI_FREE_LIVE_KEY;
const checkOnly = process.argv.includes('--check');

function fsValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  return { stringValue: String(v) };
}

async function signIn() {
  let res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD, returnSecureToken: true }),
  });
  const body = await res.json();
  if (!res.ok || !body.idToken) throw new Error(`admin 로그인 실패: ${JSON.stringify(body).slice(0, 300)}`);
  return body.idToken;
}

async function readDoc() {
  const res = await fetch(`${DB}/${DOC_PATH}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`문서 읽기 실패 ${res.status}`);
  return res.json();
}

function mask(key) {
  const s = String(key || '');
  if (s.length < 10) return '***';
  return `${s.slice(0, 4)}…${s.slice(-4)} (${s.length}자)`;
}

if (checkOnly) {
  const doc = await readDoc();
  if (!doc) {
    console.log('문서 없음:', DOC_PATH);
    process.exit(1);
  }
  const f = doc.fields || {};
  console.log('문서:', DOC_PATH);
  console.log('  provider :', f.provider?.stringValue);
  console.log('  model    :', f.model?.stringValue);
  console.log('  endpoint :', f.endpoint?.stringValue);
  console.log('  trial    :', f.trial_limit?.integerValue);
  console.log('  enabled  :', f.enabled?.booleanValue);
  console.log('  api_key  :', mask(f.api_key?.stringValue));
  console.log('  updated  :', f.updated_at?.stringValue);
  if (secret) console.log('  env와 동일:', f.api_key?.stringValue === secret);
  process.exit(0);
}

if (!secret || secret.length < 20) {
  console.error('GEMINI_FREE_LIVE_KEY 환경변수가 필요합니다. (값은 출력하지 않습니다)');
  process.exit(1);
}

const token = await signIn();
const fields = {
  provider: fsValue('google-gemini'),
  model: fsValue(MODEL),
  endpoint: fsValue('https://generativelanguage.googleapis.com/v1beta/models'),
  api_key: fsValue(secret),
  trial_limit: fsValue(TRIAL_LIMIT),
  enabled: fsValue(true),
  note: fsValue('말문클릭 AI 한국어 선생님 하늘 — 실시간 대화(무료 티어). 일반 유저는 브라우저당 5회 체험 후 내장 엔진.'),
  updated_at: fsValue(new Date().toISOString()),
};

const maskPaths = Object.keys(fields).map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join('&');
const res = await fetch(`${DB}/${DOC_PATH}?${maskPaths}`, {
  method: 'PATCH',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  body: JSON.stringify({ fields }),
});
if (!res.ok) {
  console.error('저장 실패', res.status, (await res.text()).slice(0, 500));
  process.exit(1);
}
console.log('저장 완료:', DOC_PATH, '· model', MODEL, '· trial', TRIAL_LIMIT, '· key', mask(secret));
