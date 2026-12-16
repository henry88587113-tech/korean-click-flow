// 말문클릭 — 2026-12-17 06:11 뮤즈 FAIL 10건 "현재 라이브" 상태 확인용 프로브
// 실행: BASE=... OUT=... node scripts/probe-kcf-0611.mjs
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = (process.env.BASE || "https://henry88587113-tech.github.io/korean-click-flow").replace(/\/$/, "");
const OUT = process.env.OUT || "/workspace/work/korean-click-flow/captures-probe";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  args: ["--no-sandbox"],
  executablePath: process.env.CHROME || "/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell",
});
const ctx = await browser.newContext({ viewport: { width: 430, height: 900 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
const log = (...a) => console.log(...a);

/* 1) Fill blank — 시작 전/후 Q1 텍스트 */
await page.goto(`${BASE}/#/games/fill-blank/beginner`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(6000);
log("== fill-blank intro ==\n" + (await page.evaluate(() => document.body.innerText)).slice(0, 1200));
const start = page.getByRole("button", { name: /^시작/ });
if (await start.count()) { await start.first().click().catch(() => {}); await page.waitForTimeout(2500); }
log("== fill-blank Q1 ==\n" + (await page.evaluate(() => document.body.innerText)).slice(0, 1500));
await page.screenshot({ path: `${OUT}/fill-q1.png` });

/* Q1 보기 4개 텍스트 */
const opts = await page.evaluate(() => [...document.querySelectorAll("button")].map((b) => b.innerText.trim()).filter((t) => t && t.length < 20));
log("== buttons ==", JSON.stringify(opts));

/* 2) Listening Q1 */
await page.goto(`${BASE}/#/games/listening/beginner`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(6000);
const lstart = page.getByRole("button", { name: /^시작/ });
if (await lstart.count()) { await lstart.first().click().catch(() => {}); await page.waitForTimeout(2500); }
log("== listening Q1 ==\n" + (await page.evaluate(() => document.body.innerText)).slice(0, 1500));
await page.screenshot({ path: `${OUT}/listen-q1.png` });

/* 3) Typing — 2문제 푼 뒤 새로고침 */
await page.goto(`${BASE}/#/games/typing/beginner`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(6000);
const tstart = page.getByRole("button", { name: /게임 시작|^시작/ });
if (await tstart.count()) { await tstart.first().click().catch(() => {}); await page.waitForTimeout(2000); }
const sentence = await page.evaluate(() => document.querySelector(".gq-prompt")?.innerText || "");
log("== typing Q1 prompt ==", JSON.stringify(sentence));
await browser.close();
