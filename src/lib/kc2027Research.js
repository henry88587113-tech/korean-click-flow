/**
 * kc2027Research.js — 🎓 2027 연구·레벨테스트·반배정·동의 저장 (₩0 · REST · student_history/{key})
 *
 * research-engine `README_SCHEMA.md` §4.5 의 저장 헬퍼를 말문클릭에 그대로 붙인 모듈.
 *   · student_history/{key} (playon-academy Firestore) — 5대 앱 공용 통합 이력 문서에 필드만 추가:
 *       research_consent / research_consent_at / research_consent_version("2027-v1")
 *       placement { class_id: "BEGINNER"|"INTERMEDIATE", assigned_at, assigned_by, basis }
 *       level_tests { pre | mid4 | mid8 | post12 : { score, total, accuracy, form_id, difficulty, taken_at, … } }
 *   · Firestore 보안 규칙 변경 없음 · 새 컬렉션 없음 · 유료 API 0원.
 *   · 읽기(batchGet)는 커스텀 도메인(malmoonclick.com)에서도 그대로 되지만,
 *     쓰기(익명 토큰 signUp → commit)는 playon-academy API 키 referrer 제한으로 커스텀 도메인에서 403 이 난다
 *     → github.io 의 말문 월드 3D 저장소에 올린 `kc2027-writer.html`(허용 referrer · lingo-writer.html 옆)에
 *       postMessage 로 같은 패치를 부탁한다. (korean-click-flow 자체의 github.io 주소는 CNAME 때문에
 *       malmoonclick.com 으로 301 → 허용 referrer 가 아니므로 malmun-3d-town 저장소의 github.io 주소를 쓴다)
 *       (unifiedHistory.js 의 lingo-writer.html 과 같은 방식 · 우리 도메인에서 온 메시지만 처리)
 *   · 이 모듈은 절대 throw 하지 않는다 — 호출부(레벨테스트·동의 토글)는 결과 화면·기존 학습 기능을 지킨다.
 */

export const KC2027_CONSENT_VERSION = "2027-v1";
export const KC2027_STUDENT_HISTORY_PROJECT = "playon-academy";

const FB = {
  projectId: "playon-academy",
  apiKey: "AIzaSyC9HzfiqS21HlJfK31lkr7YpIV4HLUTMqQ",
};
const COLLECTION = "student_history";
const TOKEN_KEY = "uh_anon_token_v1"; // unifiedHistory.js 와 같은 익명 토큰 캐시(같은 도메인 공유)
const TOKEN_TTL = 50 * 60 * 1000;

/** 커스텀 도메인을 거치는 페이지 → 직접 쓰기(403) 건너뛰고 writer 로 바로 */
const WRITER_URL = "https://henry88587113-tech.github.io/malmun-3d-town/kc2027-writer.html";
const WRITER_ORIGIN = "https://henry88587113-tech.github.io";

/** student_history 에 우리가 쓸 수 있는 필드 (그 밖의 필드는 건드리지 않는다)
 *  2026-12-28 — hangul_stamps(⭐ 한글 소리 룰렛 140칸 마스터 도장 · hangulStamps.js) 추가 */
export const KC2027_PATCH_FIELDS = [
  "research_consent", "research_consent_at", "research_consent_version",
  "placement", "level_tests", "hangul_stamps", "updated_at",
];
const KEY_RE = /^(e_[0-9a-f]{32}|c_[a-z0-9][a-z0-9_-]{1,19})$/i;

/* ───────────── REST 변환 (README_SCHEMA §4.5 와 동일) ───────────── */
function toFs(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === "string") return { stringValue: v };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toFs) } };
  if (typeof v === "object") {
    const fields = {};
    for (const [k, x] of Object.entries(v)) { if (x !== undefined) fields[k] = toFs(x); }
    return { mapValue: { fields } };
  }
  return { nullValue: null };
}
function fromFs(v) {
  if (!v || typeof v !== "object") return null;
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return Number(v.doubleValue);
  if ("booleanValue" in v) return !!v.booleanValue;
  if ("nullValue" in v) return null;
  if ("timestampValue" in v) return v.timestampValue;
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(fromFs);
  if ("mapValue" in v) {
    const out = {};
    for (const [k, x] of Object.entries(v.mapValue.fields || {})) out[k] = fromFs(x);
    return out;
  }
  return null;
}
function docToObj(doc) {
  if (!doc) return null;
  const f = (doc && doc.fields) || {};
  const out = {};
  for (const k of Object.keys(f)) out[k] = fromFs(f[k]);
  out.__updateTime = (doc && doc.updateTime) || "";
  return out;
}
const docName = (p) => `projects/${FB.projectId}/databases/(default)/documents/${p}`;

function inBrowser() { return typeof window !== "undefined" && typeof fetch === "function"; }
function isCustomDomain() {
  try {
    const h = (typeof location !== "undefined" && location.hostname) || "";
    return /(^|\.)malmoonclick\.com$|(^|\.)younggo\.kr$/i.test(h);
  } catch (e) { return false; }
}

function readTokenCache() {
  try {
    const raw = typeof sessionStorage !== "undefined" ? sessionStorage.getItem(TOKEN_KEY) : null;
    if (!raw) return null;
    const j = JSON.parse(raw);
    return j && j.token && Date.now() < (j.exp || 0) ? j : null;
  } catch (e) { return null; }
}
function writeTokenCache(token) {
  try { if (typeof sessionStorage !== "undefined") sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ token, exp: Date.now() + TOKEN_TTL })); } catch (e) { /* 무시 */ }
}
function clearTokenCache() { try { if (typeof sessionStorage !== "undefined") sessionStorage.removeItem(TOKEN_KEY); } catch (e) { /* 무시 */ } }

let tokenMem = "";
let tokenExp = 0;
async function idToken() {
  if (tokenMem && Date.now() < tokenExp) return tokenMem;
  const cached = readTokenCache();
  if (cached) { tokenMem = cached.token; tokenExp = cached.exp; return tokenMem; }
  if (!inBrowser()) return "";
  try {
    const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${FB.apiKey}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ returnSecureToken: true }),
    });
    if (!r.ok) return "";
    const j = await r.json().catch(() => ({}));
    tokenMem = j.idToken || "";
    if (tokenMem) { tokenExp = Date.now() + TOKEN_TTL; writeTokenCache(tokenMem); }
    return tokenMem;
  } catch (e) { return ""; }
}

/** student_history/{key} 문서 하나 읽기 — batchGet(없는 문서도 HTTP 200, 콘솔 404 없음) */
export async function readStudentHistoryDoc(key) {
  if (!inBrowser() || !key) return { ok: false, doc: null };
  try {
    const res = await fetch(`https://firestore.googleapis.com/v1/projects/${FB.projectId}/databases/(default)/documents:batchGet?key=${FB.apiKey}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documents: [docName(`${COLLECTION}/${key}`)] }),
    });
    if (!res.ok) return { ok: false, doc: null };
    const arr = await res.json().catch(() => null);
    const row = Array.isArray(arr) ? arr[0] : null;
    if (!row) return { ok: false, doc: null };
    return { ok: true, doc: row.found ? docToObj(row.found) : null };
  } catch (e) { return { ok: false, doc: null }; }
}

/** 내 2027 연구 상태 — level_tests · placement · research_consent + sessions */
export async function loadStudentResearch(key) {
  const r = await readStudentHistoryDoc(key);
  const doc = r.doc || null;
  return {
    ok: r.ok,
    key,
    level_tests: (doc && doc.level_tests && typeof doc.level_tests === "object") ? doc.level_tests : {},
    placement: (doc && doc.placement && typeof doc.placement === "object") ? doc.placement : null,
    research_consent: !!(doc && doc.research_consent === true),
    research_consent_at: String((doc && doc.research_consent_at) || ""),
    research_consent_version: String((doc && doc.research_consent_version) || ""),
    sessions: Array.isArray(doc && doc.sessions) ? doc.sessions : [],
    updated_at: String((doc && doc.updated_at) || ""),
  };
}

/* ───────────── 직접 commit (github.io 출처) ───────────── */
async function directCommit(key, curUpdateTime, fields) {
  const token = await idToken();
  if (!token) return { ok: false, status: 0 };
  const names = Object.keys(fields);
  const write = {
    update: { name: docName(`${COLLECTION}/${key}`), fields },
    updateMask: { fieldPaths: names },
    currentDocument: curUpdateTime ? { updateTime: curUpdateTime } : { exists: false },
  };
  try {
    const res = await fetch(`https://firestore.googleapis.com/v1/projects/${FB.projectId}/databases/(default)/documents:commit?key=${FB.apiKey}`, {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ writes: [write] }),
    });
    if (res.ok) return { ok: true, status: 200 };
    if (res.status === 401 || res.status === 403) { tokenMem = ""; tokenExp = 0; clearTokenCache(); }
    return { ok: false, status: res.status };
  } catch (e) { return { ok: false, status: 0 }; }
}

/* ───────────── writer iframe (커스텀 도메인 → github.io 대신 쓰기) ───────────── */
let writerFrame = null;
let writerLoaded = false;
let writerSeq = 0;
let writerBound = false;
const writerWaiters = [];

function bindWriter() {
  if (writerBound || typeof window === "undefined") return;
  writerBound = true;
  window.addEventListener("message", (e) => {
    try {
      if (!writerFrame || e.source !== writerFrame.contentWindow) return;
      const d = e.data;
      if (!d || typeof d !== "object" || d.type !== "KC2027_RESEARCH_PATCH_RESULT") return;
      for (let i = writerWaiters.length - 1; i >= 0; i -= 1) {
        if (writerWaiters[i].id === d.id) { const w = writerWaiters.splice(i, 1)[0]; w.resolve(!!d.ok); }
      }
    } catch (err) { /* 무시 */ }
  });
}

function patchViaWriter(key, fields) {
  return new Promise((resolve) => {
    try {
      if (!inBrowser() || !key || !fields) return resolve(false);
      bindWriter();
      if (!writerFrame) {
        const f = document.createElement("iframe");
        f.src = WRITER_URL;
        f.title = "kc2027-research-writer";
        f.setAttribute("aria-hidden", "true");
        f.tabIndex = -1;
        f.style.cssText = "position:fixed;left:-9999px;top:0;width:4px;height:4px;border:0;opacity:0;pointer-events:none";
        f.addEventListener("load", () => { writerLoaded = true; });
        document.body.appendChild(f);
        writerFrame = f;
      }
      const id = ++writerSeq;
      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true;
        for (let i = writerWaiters.length - 1; i >= 0; i -= 1) if (writerWaiters[i].id === id) writerWaiters.splice(i, 1);
        resolve(!!ok);
      };
      const timer = setTimeout(() => finish(false), 9000);
      writerWaiters.push({ id, resolve: (ok) => { clearTimeout(timer); finish(ok); } });
      const send = () => {
        try { writerFrame.contentWindow.postMessage({ type: "KC2027_RESEARCH_PATCH", id, key, fields }, WRITER_ORIGIN); }
        catch (err) { clearTimeout(timer); finish(false); }
      };
      if (writerLoaded) send();
      else writerFrame.addEventListener("load", send, { once: true });
    } catch (err) { resolve(false); }
  });
}

/**
 * student_history/{key} 에 우리 필드만 병합 저장 (README_SCHEMA §4.5 patchStudentDoc).
 * @param {string} key  통합 이력 키 (uh_key_v1 · e_… / c_…)
 * @param {(cur:object)=>(object|null)} mutate  현재 문서(없으면 {}) → 새 값 객체 (null 이면 쓰지 않음)
 * @param {string[]} fieldPaths  쓸 필드 (KC2027_PATCH_FIELDS 부분집합)
 */
export async function patchStudentDoc(key, mutate, fieldPaths, retries = 3) {
  if (!key || !KEY_RE.test(String(key))) return { ok: false, error: "invalid-key" };
  if (!inBrowser()) return { ok: false, error: "no-browser" };
  const paths = (fieldPaths || []).filter((p) => KC2027_PATCH_FIELDS.includes(p));

  for (let attempt = 0; attempt < retries; attempt += 1) {
    const rd = await readStudentHistoryDoc(key);
    if (!rd.ok) { if (attempt + 1 < retries) continue; return { ok: false, error: "read-failed" }; }
    const cur = rd.doc;
    let out;
    try { out = mutate(cur ? { ...cur } : {}); } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
    if (out === null || out === undefined) return { ok: true, skipped: true };

    const values = {};
    for (const p of paths) if (out[p] !== undefined) values[p] = out[p];
    if (!Object.keys(values).length) return { ok: true, skipped: true };

    // 1) 커스텀 도메인 → writer 로 바로
    if (isCustomDomain()) {
      const ok = await patchViaWriter(key, values);
      if (ok) return { ok: true, via: "writer" };
      if (attempt + 1 < retries) continue;
      return { ok: false, error: "writer-failed" };
    }

    // 2) 직접 commit (github.io 출처)
    const fields = {};
    for (const [k, v] of Object.entries(values)) fields[k] = toFs(v);
    if (!cur) { fields.key = { stringValue: String(key) }; fields.v = { integerValue: "1" }; }
    const res = await directCommit(key, cur && cur.__updateTime ? cur.__updateTime : "", fields);
    if (res.ok) return { ok: true, via: "direct" };
    if (res.status === 409 || res.status === 400) continue; // 다른 앱이 먼저 썼다 → 다시 읽고 재시도
    // 3) 직접 쓰기가 막히면(403 등) writer 로 대신
    const okW = await patchViaWriter(key, values);
    if (okW) return { ok: true, via: "writer" };
    if (attempt + 1 < retries) continue;
    return { ok: false, error: `commit-failed-${res.status || 0}` };
  }
  return { ok: false, error: "retry-exhausted" };
}

/* ───────────── Wave 3-B 호출 3종 (README_SCHEMA §4.5 와 같은 이름·모양) ───────────── */

/**
 * ① 레벨테스트 저장: stage = "pre" | "mid4" | "mid8" | "post12"
 * result: { score, total, accuracy?, form_id, difficulty?, taken_at, exam_id?, elapsed_sec? }
 */
export function saveLevelTest(key, stage, result) {
  const st = String(stage || "pre");
  const record = { ...result, stage: st };
  return patchStudentDoc(key, (cur) => {
    const lt = { ...(cur.level_tests && typeof cur.level_tests === "object" ? cur.level_tests : {}) };
    lt[st] = record;
    return { level_tests: lt, updated_at: new Date().toISOString() };
  }, ["level_tests", "updated_at"]);
}

/**
 * ② 반배정 저장 — 최종 반배정은 관리자가 바꿀 수 있다.
 *   · auto(level_test_auto): 이미 관리자가 손댄 배정(assigned_by !== level_test_auto)이 있으면 덮어쓰지 않는다.
 */
export async function savePlacement(key, classId, opts = {}) {
  const cid = String(classId || "").toUpperCase().startsWith("INT") ? "INTERMEDIATE"
    : String(classId || "").toUpperCase().startsWith("BEG") ? "BEGINNER" : "";
  if (!cid) return { ok: false, error: "invalid-class" };
  const basis = String(opts.basis || "level_test_pre");
  const by = String(opts.by || "level_test_auto");
  const onlyIfAuto = opts.onlyIfAuto !== false;
  if (onlyIfAuto) {
    const rd = await readStudentHistoryDoc(key);
    const curPlacement = rd.ok && rd.doc && rd.doc.placement;
    if (curPlacement && curPlacement.assigned_by && curPlacement.assigned_by !== "level_test_auto") {
      return { ok: true, skipped: true, reason: "admin-locked" };
    }
  }
  return patchStudentDoc(key, () => ({
    placement: {
      class_id: cid,
      assigned_at: new Date().toISOString(),
      assigned_by: by,
      basis,
    },
    updated_at: new Date().toISOString(),
  }), ["placement", "updated_at"]);
}

/** ③ 익명 연구 활용 동의/철회 — 동의:true · 철회:false (언제든 다시 누르면 됨 · 버전 2027-v1) */
export function setResearchConsent(key, agree) {
  const nowIso = new Date().toISOString();
  return patchStudentDoc(key, () => ({
    research_consent: !!agree,
    research_consent_at: nowIso,
    research_consent_version: KC2027_CONSENT_VERSION,
    updated_at: nowIso,
  }), ["research_consent", "research_consent_at", "research_consent_version", "updated_at"]);
}

export const __kc2027ResearchInternals = { toFs, fromFs, docToObj, KEY_RE, WRITER_URL };
