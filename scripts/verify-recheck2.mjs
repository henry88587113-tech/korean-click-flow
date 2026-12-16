// 말문클릭 방탈출 — ① 이름란에 '-d'가 붙지 않는지 ② 정답 창이 떠 있는 동안 상단 문 수가 즉시 갱신되는지.
// 실행: BASE=http://127.0.0.1:8143 node scripts/verify-recheck2.mjs
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = (process.env.BASE || "http://127.0.0.1:8143").replace(/\/$/, "");
const OUT = process.env.OUT || "/workspace/work/korean-click-flow/captures-recheck2";
fs.mkdirSync(OUT, { recursive: true });

const report = { base: BASE, checks: [], failures: [] };
const check = (name, ok, detail = "") => {
  report.checks.push({ name, ok, detail });
  if (!ok) report.failures.push(`${name}${detail ? ` — ${detail}` : ""}`);
  console.log(`${ok ? "PASS" : "FAIL"} · ${name}${detail ? ` · ${detail}` : ""}`);
};

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 980, height: 900 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource|403|permission/i.test(m.text())) errors.push(m.text()); });

const state = () => page.evaluate(() => window.malmunEscape.state());

// ── ① 이름란에 '-d'가 붙어 미리 채워지는 문제 ─────────────────
await page.goto(`${BASE}/#/escape`, { waitUntil: "domcontentloaded" });
await page.waitForSelector('[data-testid="escape-setup"]', { timeout: 30000 });

// 다른 사이트/예전 세션에서 '-d'가 붙어 저장된 상황을 그대로 만든다.
await page.evaluate(() => localStorage.setItem("malmun_escape_name_v1", "성헌-d"));
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForSelector('[data-testid="escape-nickname"]', { timeout: 30000 });
const prefilled = await page.locator('[data-testid="escape-nickname"]').inputValue();
await page.screenshot({ path: `${OUT}/01-name-prefill.png` });
check("'-d'가 붙어 저장된 이름은 미리 채우지 않는다(기본 이름으로 시작)", prefilled === "학습자 1" && !prefilled.includes("-"), `'${prefilled}'`);
const storedAfter = await page.evaluate(() => localStorage.getItem("malmun_escape_name_v1"));
check("저장된 이름에도 '-d'가 남지 않는다", !String(storedAfter).includes("-"), `'${storedAfter}'`);

// 멀쩡한 이름은 그대로 이어 쓴다(사용자 경험 유지).
await page.evaluate(() => localStorage.setItem("malmun_escape_name_v1", "성헌"));
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForSelector('[data-testid="escape-nickname"]', { timeout: 30000 });
check("정상 이름(성헌)은 그대로 미리 채워진다", (await page.locator('[data-testid="escape-nickname"]').inputValue()) === "성헌", await page.locator('[data-testid="escape-nickname"]').inputValue());

// 이름란에 직접 '-d'를 쳐도 들어가지 않는다.
await page.locator('[data-testid="escape-nickname"]').fill("");
await page.locator('[data-testid="escape-nickname"]').type("성헌-d");
const typed = await page.locator('[data-testid="escape-nickname"]').inputValue();
check("이름란에 '-d'를 입력해도 하이픈은 들어가지 않는다", !typed.includes("-"), `'${typed}'`);
await page.locator('[data-testid="escape-nickname"]').fill("성헌");
await page.waitForTimeout(200);

// ── ② 정답 창이 떠 있는 동안 상단 문 수 즉시 갱신 ────────────────
await page.locator('[data-testid="escape-course-입문"]').first().click().catch(() => {});
await page.locator('[data-testid="escape-solo-start"]').first().click();
await page.waitForFunction(() => window.malmunEscape && window.malmunEscape.state().screen === "play", { timeout: 30000 });
await page.waitForTimeout(3600); // 카운트다운

const hudDoors = () => page.locator('[data-testid="escape-hud-doors"]').innerText();

// 아직 안 연 문까지 걸어간다.
const doorId = await page.evaluate(() => {
  const api = window.malmunEscape;
  const level = api.level();
  const opened = new Set(api.state().opened);
  const door = level.doors.find((d) => !opened.has(d.id));
  return door ? door.id : null;
});
for (let step = 0; step < 80; step += 1) {
  const st = await state();
  if (st.quiz) break;
  const dir = await page.evaluate((id) => {
    const api = window.malmunEscape;
    const level = api.level();
    const door = level.doors.find((d) => d.id === id);
    return door ? api.nextStep(door) : null;
  }, doorId);
  if (!dir) break;
  await page.evaluate((d) => window.malmunEscape.move(d), dir);
  await page.waitForTimeout(120);
}
const q = (await state()).quiz;
check("문 앞에서 미션 창이 열림", Boolean(q), q ? `type=${q.type}` : "no quiz");
const hudBefore = await hudDoors();

if (q) {
  // 검수 API로 정답을 제출한다(입력창 조작과 무관하게 '정답 즉시'만 본다).
  await page.evaluate((answer) => window.malmunEscape.answer(answer), q.answer);
  await page.waitForTimeout(260); // 950ms 뒤에 창이 닫히므로 그 전에 읽는다
  const stillOpen = await page.locator('[data-testid="escape-quiz"]').count();
  const hudDuring = await hudDoors();
  await page.screenshot({ path: `${OUT}/02-hud-during-answer.png` });
  check("정답 창이 떠 있는 동안에도 상단 문 수가 이미 올라가 있다", hudDuring !== hudBefore, `'${hudBefore}' → '${hudDuring}' (창 ${stillOpen ? "열림" : "닫힘"})`);
  check("그 시점에 정답 창은 아직 떠 있다(즉시 갱신 확인 조건)", stillOpen > 0, `quizzes=${stillOpen}`);

  await page.waitForTimeout(1600);
  const afterClose = await hudDoors();
  const st = await state();
  check("창이 닫힌 뒤 문 수·상태 일치", st.doors >= 1 && afterClose === hudDuring, `doors=${st.doors} hud='${afterClose}'`);
}

check("콘솔 오류 없음", errors.length === 0, errors.slice(0, 3).join(" | "));

fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
console.log(`\n${report.checks.filter((c) => c.ok).length}/${report.checks.length} PASS`);
await browser.close();
process.exit(report.failures.length ? 1 : 0);
