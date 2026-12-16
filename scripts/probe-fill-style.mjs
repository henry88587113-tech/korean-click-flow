// 말문클릭 빈칸 — 보기 스타일 누수(흐림) 재현 프로브: 6문항을 풀며 보기 상태를 기록한다.
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = (process.env.BASE || "https://henry88587113-tech.github.io/korean-click-flow").replace(/\/$/, "");
const OUT = process.env.OUT || "/workspace/work/korean-click-flow/captures-probe";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  args: ["--no-sandbox"],
  executablePath: process.env.CHROME || "/workspace/tools/pw-chromium/chrome-linux/chrome",
});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();

await page.goto(`${BASE}/#/games/fill-blank/beginner`, { waitUntil: "commit", timeout: 90000 });
await page.waitForTimeout(9000);
const startBtn = page.getByRole("button", { name: /^시작/ });
if (await startBtn.count()) { await startBtn.first().click().catch(() => {}); await page.waitForTimeout(2000); }

const readOptions = () =>
  page.evaluate(() => {
    const prompt = document.querySelector(".game-mobile-problem p.break-keep, .game-mobile-problem p, .game-problem-frame p")?.innerText || "";
    return {
      bodyHead: document.body.innerText.split("\n").slice(0, 3).join(" | "),
      prompt,
      options: [...document.querySelectorAll(".game-mobile-problem .grid > button, .game-problem-frame .grid > button")].map((b) => {
        const cs = getComputedStyle(b);
        return { text: b.innerText.trim(), disabled: b.disabled, color: cs.color, opacity: cs.opacity, bg: cs.backgroundColor };
      }),
    };
  });

for (let q = 0; q < 6; q += 1) {
  const snap = await readOptions();
  console.log(`Q${q + 1}`, JSON.stringify(snap.options));
  await page.screenshot({ path: `${OUT}/fill-walk-q${q + 1}.png` });
  // 첫 보기 클릭 → 다음 문제 버튼(오답) 또는 자동 이동(정답)
  const buttons = page.locator(".game-mobile-problem .grid > button, .game-problem-frame .grid > button");
  const n = await buttons.count();
  if (!n) break;
  await buttons.nth(0).click().catch(() => {});
  await page.waitForTimeout(1400);
  const nextBtn = page.getByRole("button", { name: /다음 문제/ });
  if (await nextBtn.count()) { await nextBtn.first().click().catch(() => {}); }
  await page.waitForTimeout(1400);
}
await browser.close();
