/**
 * 🚨 user_block(조용한 실패) 신고 로직 검사 — 브라우저 없이 node 로 실행
 *   node tests/user-block-check.mjs
 * 검증: 개인정보 제거(이메일·토큰·비번) · QA/localhost 제외 · 30초 중복 차단 ·
 *       runtime_errors 스키마(category:'user_block', site, action, code, device, source) ·
 *       로그인 팝업 취소 severity:'cancel'
 */
import assert from "node:assert/strict";

const store = new Map();
const sess = new Map();
const makeStorage = (m) => ({
  getItem: (k) => (m.has(k) ? m.get(k) : null),
  setItem: (k, v) => m.set(k, String(v)),
  removeItem: (k) => m.delete(k),
  clear: () => m.clear(),
});

globalThis.localStorage = makeStorage(store);
globalThis.sessionStorage = makeStorage(sess);
globalThis.location = { hostname: "henry88587113-tech.github.io", pathname: "/korean-click-flow/", search: "", hash: "#/topik-mock", href: "https://henry88587113-tech.github.io/korean-click-flow/#/topik-mock" };
globalThis.document = { getElementById: () => null, createElement: () => ({}), head: { appendChild() {} }, body: null };
Object.defineProperty(globalThis, "navigator", {
  value: { userAgent: "Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36", webdriver: false },
  configurable: true,
});
globalThis.window = { matchMedia: () => ({ matches: false }), addEventListener() {}, speechSynthesis: null };

const sent = [];
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.includes("identitytoolkit.googleapis.com")) {
    return { ok: true, status: 200, json: async () => ({ idToken: "tok_test", localId: "anon1" }) };
  }
  if (u.includes("firestore.googleapis.com")) {
    sent.push({ url: u, method: opts.method, body: JSON.parse(opts.body || "{}"), auth: (opts.headers || {}).Authorization || "" });
    return { ok: true, status: 200, json: async () => ({ name: "projects/playon-academy/databases/(default)/documents/runtime_errors/abc" }), text: async () => "" };
  }
  return { ok: false, status: 404, text: async () => "" };
};

const mod = await import("../src/lib/errorReporter.js");
const { reportUserBlock, scrubPii, isQaOrLocal, isCrossOriginScriptError } = mod;

let pass = 0;
let fail = 0;
async function check(name, fn) {
  try {
    await fn();
    pass += 1;
    console.log(`PASS  ${name}`);
  } catch (e) {
    fail += 1;
    console.log(`FAIL  ${name} — ${e.message}`);
  }
}
const field = (body, k) => body?.fields?.[k]?.stringValue;

await check("PII scrub — 이메일·Bearer 토큰·JWT·password= 제거", () => {
  const s = scrubPii("login failed user@test.com Bearer abc.def.ghi password=hunter2 eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijk");
  assert.ok(!/@/.test(s), s);
  assert.ok(!/hunter2/.test(s), s);
  assert.ok(!/abc\.def\.ghi/.test(s), s);
  assert.ok(!/eyJhbGci/.test(s), s);
  assert.ok(s.includes("(이메일)") && s.includes("(토큰)") && s.includes("(가림)"), s);
});

await check("QA/localhost 제외 — ?qa=1 · webdriver · Headless UA · localhost", () => {
  assert.equal(isQaOrLocal(), false);
  globalThis.location.search = "?qa=1";
  assert.equal(isQaOrLocal(), true);
  globalThis.location.search = "";
  globalThis.location.hostname = "localhost";
  assert.equal(isQaOrLocal(), true);
  globalThis.location.hostname = "henry88587113-tech.github.io";
  Object.defineProperty(globalThis, "navigator", { value: { userAgent: "Mozilla/5.0 HeadlessChrome/131", webdriver: true }, configurable: true });
  assert.equal(isQaOrLocal(), true);
  Object.defineProperty(globalThis, "navigator", { value: { userAgent: "Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36", webdriver: false }, configurable: true });
  assert.equal(isQaOrLocal(), false);
});

await check("reportUserBlock — runtime_errors 스키마 · PII 0 · mobile device", async () => {
  const res = await reportUserBlock({
    site: "korean-click-flow",
    action: "login",
    code: "auth/network-request-failed",
    message: "login failed user@test.com password=hunter2 Bearer tok123",
  });
  assert.equal(res.ok, true);
  assert.equal(sent.length, 1);
  const body = sent[0].body;
  assert.equal(field(body, "category"), "user_block");
  assert.equal(field(body, "site"), "korean-click-flow");
  assert.equal(field(body, "site_label"), "말문클릭");
  assert.equal(field(body, "action"), "login");
  assert.equal(field(body, "code"), "auth/network-request-failed");
  assert.equal(field(body, "source"), "user_block");
  assert.equal(field(body, "device"), "mobile");
  assert.equal(field(body, "severity"), "block");
  assert.equal(field(body, "status"), "new");
  assert.ok(sent[0].auth.startsWith("Bearer "));
  const msg = field(body, "message");
  assert.ok(!/user@test\.com/.test(msg) && !/hunter2/.test(msg) && !/tok123/.test(msg), msg);
});

await check("같은 오류 30초 중복 차단 — 다른 action 은 따로 전송", async () => {
  const before = sent.length;
  const dup = await reportUserBlock({ site: "korean-click-flow", action: "login", code: "auth/network-request-failed", message: "login failed user@test.com password=hunter2 Bearer tok123" });
  assert.equal(dup.ok, false);
  assert.equal(dup.skipped, "duplicate");
  assert.equal(sent.length, before);
  const other = await reportUserBlock({ site: "korean-click-flow", action: "game_start", code: "topik-mock-start-failed", message: "[topik-mock] start_failed" });
  assert.equal(other.ok, true);
  assert.equal(sent.length, before + 1);
  assert.equal(field(sent[sent.length - 1].body, "action"), "game_start");
});

await check("로그인 팝업 취소 — severity:'cancel' 로 참고 구분", async () => {
  const res = await reportUserBlock({ site: "korean-click-flow", action: "login", code: "auth/popup-closed-by-user", message: "구글 로그인 팝업을 닫았어요." });
  assert.equal(res.ok, true);
  const body = sent[sent.length - 1].body;
  assert.equal(field(body, "severity"), "cancel");
  assert.equal(field(body, "category"), "user_block");
  const res2 = await reportUserBlock({ site: "korean-click-flow", action: "login", code: "auth/cancelled-popup-request", message: "취소" });
  assert.equal(res2.ok, true);
  assert.equal(field(sent[sent.length - 1].body, "severity"), "cancel");
});

await check("action: score_save / result_save / signup 코드 허용", async () => {
  for (const [action, code] of [["score_save", "result-save-failed"], ["result_save", "topik-mock-save-failed"], ["signup", "auth/email-already-in-use"]]) {
    const r = await reportUserBlock({ site: "korean-click-flow", action, code, message: `${action} failed` });
    assert.equal(r.ok, true, `${action} ${JSON.stringify(r)}`);
    const b = sent[sent.length - 1].body;
    assert.equal(field(b, "action"), action);
    assert.equal(field(b, "code"), code);
    assert.equal(field(b, "category"), "user_block");
  }
});

await check("QA 환경에서는 전송하지 않는다", async () => {
  const before = sent.length;
  Object.defineProperty(globalThis, "navigator", { value: { userAgent: "Mozilla/5.0 HeadlessChrome/131", webdriver: true }, configurable: true });
  const r = await reportUserBlock({ site: "korean-click-flow", action: "login", code: "qa", message: "qa" });
  assert.equal(r.ok, false);
  assert.equal(r.skipped, "qa-or-local");
  assert.equal(sent.length, before);
  Object.defineProperty(globalThis, "navigator", { value: { userAgent: "Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36", webdriver: false }, configurable: true });
});

await check("교차 출처 Script error. 는 무시", () => {
  assert.equal(isCrossOriginScriptError("Script error.", ""), true);
  assert.equal(isCrossOriginScriptError("Script error.", "at foo"), false);
});

console.log(`\n결과: ${pass} PASS / ${fail} FAIL`);
process.exit(fail ? 1 : 0);
