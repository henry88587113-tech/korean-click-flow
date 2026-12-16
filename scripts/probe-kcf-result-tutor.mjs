// 말문클릭 — 결과 화면 평균시간 / AI 튜터 교정 카운터 라이브 확인(2건 집중)
import { chromium } from "playwright";
import fs from "node:fs";
const BASE = (process.env.BASE || "https://henry88587113-tech.github.io/korean-click-flow").replace(/\/$/, "");
const OUT = "/workspace/work/korean-click-flow/captures-0611-live";
fs.mkdirSync(OUT, { recursive: true });
const bust = `?v=${Date.now()}`;
const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROME || "/workspace/tools/pw-chromium/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 430, height: 900 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();

/* 빈칸 10문항 완주 → 결과 텍스트 덤프 */
await page.goto(`${BASE}/${bust}#/games/fill-blank/beginner`, { waitUntil: "commit", timeout: 90000 });
await page.waitForTimeout(9000);
for (let q = 0; q < 12; q += 1) {
  const btns = page.locator(".game-mobile-problem .grid > button, .game-problem-frame .grid > button");
  if (!(await btns.count())) break;
  await btns.nth(0).click().catch(() => {});
  await page.waitForTimeout(1100);
  const next = page.getByRole("button", { name: /다음 문제|결과 보기/ });
  if (await next.count()) await next.first().click().catch(() => {});
  await page.waitForTimeout(1100);
  if (/게임 결과/.test(await page.evaluate(() => document.body.innerText))) break;
}
console.log("=== RESULT ===");
console.log((await page.evaluate(() => document.body.innerText)).slice(0, 900));
await page.screenshot({ path: `${OUT}/fill-result-2.png` });

/* AI 튜터 */
await page.goto(`${BASE}/${bust}#/ai-tutor`, { waitUntil: "commit", timeout: 90000 });
await page.waitForTimeout(11000);
console.log("=== TUTOR (before) ===");
console.log((await page.evaluate(() => document.body.innerText)).slice(0, 700));
const inputs = await page.evaluate(() => [...document.querySelectorAll("input, textarea")].map((el) => ({ tag: el.tagName, type: el.type, ph: el.placeholder, testid: el.getAttribute("data-testid") })));
console.log("inputs:", JSON.stringify(inputs));
fs.writeFileSync(`${OUT}/tutor-dom.json`, JSON.stringify(inputs, null, 2));
await page.screenshot({ path: `${OUT}/tutor-before.png` });
await browser.close();
