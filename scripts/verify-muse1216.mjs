// 말문클릭 — ① 홈 카드 문구(1:1 · Group 제거) ② 혼자 방탈출 복귀 시 경과 타이머 부풀림 수정.
// 실행: BASE=http://127.0.0.1:8162 node scripts/verify-muse1216.mjs
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = (process.env.BASE || "http://127.0.0.1:8162").replace(/\/$/, "");
const OUT = process.env.OUT || "/workspace/work/korean-click-flow/captures-muse1216";
fs.mkdirSync(OUT, { recursive: true });
const report = { base: BASE, checks: [], failures: [] };
const check = (name, ok, detail = "") => {
  report.checks.push({ name, ok, detail });
  if (!ok) report.failures.push(`${name}${detail ? ` — ${detail}` : ""}`);
  console.log(`${ok ? "PASS" : "FAIL"} · ${name}${detail ? ` · ${detail}` : ""}`);
};

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1200, height: 950 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon|Failed to load resource|401|403|permission|net::ERR/i.test(m.text())) errors.push(m.text().slice(0, 200));
});

/* ① 홈 카드 문구 */
await page.goto(`${BASE}/#/`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(5000);
const home = await page.evaluate(() => {
  const t = document.body.innerText;
  return { text: t.slice(0, 1200), hasBattleLingo: /배틀링고|BattleLingo/.test(t) };
});
const legacyTag = /(1:1|١:١|１対１)\s*[·・]\s*(Group|Grupo|Grup|다인원|多人数|그룹)/.test(home.text);
const hasSoloTag = /혼자 연습|Solo practice|ひとり練習|Práctica solo/.test(home.text);
check(
  "홈 카드에 옛 '1:1 · Group' 문구가 남아 있지 않고 혼자 연습으로 안내한다",
  !legacyTag && hasSoloTag,
  `옛 문구=${legacyTag} · 새 문구=${hasSoloTag}`,
);
check("홈 카드가 친구 대결은 배틀링고로 안내한다", home.hasBattleLingo, home.hasBattleLingo ? "배틀링고 안내 있음" : "없음");
await page.screenshot({ path: `${OUT}/01-home-cards.png` });

/* ② 혼자 방탈출 — 복귀 시 경과 타이머가 자리 비운 시간만큼 늘지 않는다 */
await page.goto(`${BASE}/#/escape`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(4500);
const solo = page.getByTestId("escape-solo-start");
if (await solo.count()) {
  await solo.click();
  await page.waitForTimeout(5000);
  const started = await page.evaluate(() => ({
    time: document.querySelector("[data-testid='escape-hud-time']")?.textContent?.trim() || "",
    saved: JSON.parse(localStorage.getItem("malmun_escape_solo_v1") || "null"),
    keys: Object.keys(localStorage).filter((k) => /solo/i.test(k)),
  }));
  check("혼자 방탈출이 시작되고 진행이 저장된다", Boolean(started.saved) || started.keys.length > 0, `시계=${started.time} · keys=${started.keys.join(",") || "없음"}`);

  // 저장된 판을 '한 시간 전에 시작했지만 실제로는 12초만 뛴' 상태로 바꿔 새로고침한다.
  const key = started.keys[0];
  const injected = await page.evaluate((storageKey) => {
    const raw = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (!raw) return null;
    const next = { ...raw, start_ms: Date.now() - 60 * 60 * 1000, elapsed_ms: 12000 };
    localStorage.setItem(storageKey, JSON.stringify(next));
    return storageKey;
  }, key);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(5000);
  const after = await page.evaluate(() => ({
    time: document.querySelector("[data-testid='escape-hud-time']")?.textContent?.trim() || "",
    play: Boolean(document.querySelector("[data-testid='escape-play']")),
    notice: document.querySelector("[data-testid='escape-notice']")?.textContent?.trim() || "",
  }));
  const toSeconds = (text) => {
    const m = String(text).match(/(\d+):(\d+)/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  };
  const secs = toSeconds(after.time);
  check(
    "새로고침 복귀 시 경과 타이머가 자리 비운 시간을 더하지 않는다",
    after.play && secs != null && secs <= 40,
    `시계=${after.time} (${secs}초) · 플레이 화면=${after.play} · 주입=${injected ? "완료" : "실패"}`,
  );
  await page.screenshot({ path: `${OUT}/02-solo-timer-after-refresh.png` });
} else {
  check("혼자 테스트 시작 버튼을 찾는다", false, "버튼 없음");
}

check("콘솔/페이지 오류 없음", errors.length === 0, errors.slice(0, 3).join(" | "));
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify({ ...report, errors }, null, 2));
console.log(`\n결과: ${report.checks.filter((c) => c.ok).length}/${report.checks.length} PASS · 실패 ${report.failures.length}`);
await browser.close();
process.exit(report.failures.length ? 1 : 0);
