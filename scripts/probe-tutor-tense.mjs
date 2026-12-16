// 말문클릭 AI 튜터 — '어제 + 현재형' 입력 시 시제 교정·카운터 확인
import { chromium } from "playwright";
import fs from "node:fs";
const BASE = (process.env.BASE || "https://henry88587113-tech.github.io/korean-click-flow").replace(/\/$/, "");
const OUT = "/workspace/work/korean-click-flow/captures-0611-live";
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROME || "/workspace/tools/pw-chromium/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));

await page.goto(`${BASE}/?v=${Date.now()}#/ai-tutor`, { waitUntil: "commit", timeout: 90000 });
await page.waitForTimeout(10000);
const scene = page.getByRole("button", { name: /일상 회화|자기소개/ }).first();
if (await scene.count()) await scene.click().catch(() => {});
await page.waitForTimeout(8000);
let txt = await page.evaluate(() => document.body.innerText);
console.log("=== after scene ===", txt.split("\n").filter((l) => l.trim()).slice(0, 25).join(" | "));
const inputs = await page.evaluate(() => [...document.querySelectorAll("input, textarea")].map((el, i) => ({ i, tag: el.tagName, type: el.type, ph: el.placeholder, visible: !!(el.offsetWidth || el.offsetHeight) })));
console.log("inputs:", JSON.stringify(inputs));
const box = page.locator('input[placeholder="한국어로 입력하거나 말하세요"]').first();
if (await box.count()) {
  await box.click().catch(() => {});
  await box.fill("저는 어제 학교에 가요").catch(() => {});
  await page.keyboard.press("Enter");
  await page.waitForTimeout(9000);
  txt = await page.evaluate(() => document.body.innerText);
  const counter = (/교정\s*\d+회/.exec(txt) || [""])[0];
  const tense = (/[^\n]*(과거형|갔어요)[^\n]*/.exec(txt) || [""])[0];
  console.log("counter:", counter, "| tense:", tense.slice(0, 120));
  console.log("PASS?", /교정\s*[1-9]/.test(txt), /과거형|갔어요/.test(txt));
} else {
  console.log("no chat input found");
}
await page.screenshot({ path: `${OUT}/tutor-tense.png`, fullPage: false });
console.log("errors:", errors.slice(0, 3).join(" | "));
await browser.close();
