// 말문클릭 — 결과 화면 오답 복습의 '평균 풀이'가 계산되는지 확인
import { chromium } from "playwright";
const BASE = "https://henry88587113-tech.github.io/korean-click-flow";
const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROME || "/workspace/tools/pw-chromium/chrome-linux/chrome" });
const page = await (await browser.newContext({ viewport: { width: 430, height: 900 }, locale: "ko-KR" })).newPage();
await page.goto(`${BASE}/?v=${Date.now()}#/games/fill-blank/beginner`, { waitUntil: "commit", timeout: 90000 });
await page.waitForTimeout(9000);
for (let q = 0; q < 12; q += 1) {
  const btns = page.locator(".game-mobile-problem .grid > button, .game-problem-frame .grid > button");
  if (!(await btns.count())) break;
  await btns.nth(0).click().catch(() => {});
  await page.waitForTimeout(1000);
  const next = page.getByRole("button", { name: /다음 문제|결과 보기/ });
  if (await next.count()) await next.first().click().catch(() => {});
  await page.waitForTimeout(1000);
  if (/게임 결과/.test(await page.evaluate(() => document.body.innerText))) break;
}
const practiceBtn = page.getByRole("button", { name: /틀린 문제만 다시 풀기|오답 복습/ }).first();
if (await practiceBtn.count()) await practiceBtn.click().catch(() => {});
await page.waitForTimeout(2500);
const txt = await page.evaluate(() => document.body.innerText);
const avg = (/평균 풀이[\s\S]{0,20}/.exec(txt) || [""])[0].replace(/\n/g, " ");
console.log("평균 풀이 표기:", JSON.stringify(avg));
console.log(/평균 풀이\s*[—-]/.test(txt) || /평균 풀이[\s\S]{0,6}—/.test(txt) ? "FAIL: 여전히 —" : (/\d+초/.test(avg) ? "PASS: 초 단위 계산됨" : "확인 불가"));
await page.screenshot({ path: "/workspace/work/korean-click-flow/captures-0611-live/wrong-review.png" });
await browser.close();
