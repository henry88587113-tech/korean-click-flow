// 말문클릭 티키타카 — '오늘 날씨가 어때요?' 보기에서 '정말 조용해요'가 사라졌는지 라이브 확인
import { chromium } from "playwright";
const BASE = "https://henry88587113-tech.github.io/korean-click-flow";
const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROME || "/workspace/tools/pw-chromium/chrome-linux/chrome" });
const page = await (await browser.newContext({ viewport: { width: 430, height: 900 }, locale: "ko-KR" })).newPage();
const seen = [];
for (let round = 0; round < 4; round += 1) {
  await page.goto(`${BASE}/?v=${Date.now()}#/games/tikitaka/beginner`, { waitUntil: "commit", timeout: 90000 });
  await page.waitForTimeout(8000);
  const start = page.getByRole("button", { name: /^시작/ });
  if (await start.count()) await start.first().click().catch(() => {});
  await page.waitForTimeout(2500);
  for (let q = 0; q < 10; q += 1) {
    const data = await page.evaluate(() => {
      const t = document.body.innerText;
      const m = t.match(/([^\n]*어때요\?|[^\n]*\?)\n([\s\S]{0,300})/);
      const btns = [...document.querySelectorAll(".game-mobile-problem .grid > button, .game-problem-frame .grid > button, main button")]
        .map((b) => b.innerText.trim()).filter((x) => x.endsWith(".") || x.endsWith("요"));
      return { text: t.slice(0, 400), opts: btns };
    });
    if (/날씨가 어때요/.test(data.text)) seen.push({ round, q, opts: data.opts, text: data.text.split("\n").slice(0, 12).join(" | ") });
    const btns = page.locator(".game-mobile-problem .grid > button, .game-problem-frame .grid > button");
    if (!(await btns.count())) break;
    await btns.nth(0).click().catch(() => {});
    await page.waitForTimeout(1100);
    const next = page.getByRole("button", { name: /다음 문제|결과/ }).first();
    if (await next.count()) await next.first().click().catch(() => {});
    await page.waitForTimeout(1100);
  }
}
console.log("weather-question sightings:", seen.length);
for (const s of seen.slice(0, 4)) console.log("  ", JSON.stringify(s).slice(0, 300));
const flat = JSON.stringify(seen);
console.log(seen.length === 0 ? "NOT-OBSERVED(라운드에서 안 나옴)" : (flat.includes("정말 조용해요") ? "FAIL: 조용해요 남음" : "PASS: 조용해요 없음"));
await browser.close();
