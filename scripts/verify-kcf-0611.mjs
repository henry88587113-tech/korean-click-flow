// 말문클릭 — 2026-12-17 06:11 뮤즈 FAIL 10건 라이브 재현 검증 (배포 후)
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = (process.env.BASE || "https://henry88587113-tech.github.io/korean-click-flow").replace(/\/$/, "");
const OUT = process.env.OUT || "/workspace/work/korean-click-flow/captures-0611-live";
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} · ${name}${detail ? ` · ${detail}` : ""}`);
};
const bust = `?v=${Date.now()}`;

const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROME || "/workspace/tools/pw-chromium/chrome-linux/chrome" });
const ctx = await browser.newContext({ viewport: { width: 430, height: 900 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));

const opts = () => page.evaluate(() =>
  [...document.querySelectorAll(".game-mobile-problem .grid > button, .game-problem-frame .grid > button")].map((b) => ({
    text: b.innerText.trim(), color: getComputedStyle(b).color, disabled: b.disabled,
  }))
);
const bodyText = () => page.evaluate(() => document.body.innerText);

/* ① 빈칸 초급 — 정답 전 예문(Example) 미노출 */
await page.goto(`${BASE}/${bust}#/games/fill-blank/beginner`, { waitUntil: "commit", timeout: 90000 });
await page.waitForTimeout(9000);
let txt = await bodyText();
check("빈칸 Q1: 답하기 전 예문(정답 포함) 미노출", !/예문|Example/.test(txt) && !/저는 집에서 밥을 먹어요/.test(txt), txt.split("\n").slice(0, 12).join(" | ").slice(0, 200));
await page.screenshot({ path: `${OUT}/fill-q1.png` });

/* ② 빈칸 진행 — 보기 상태 누수(회색 잔상) 없음 */
let dim = [];
let promptsSeen = [];
for (let q = 0; q < 6; q += 1) {
  const list = await opts();
  promptsSeen.push((await bodyText()).split("\n").find((l) => l.includes("___")) || "");
  const grey = list.filter((o) => !o.disabled && /rgb\(148, 163, 184\)|rgb\(100, 116, 139\)/.test(o.color));
  if (grey.length) dim.push({ q: q + 1, grey: grey.map((g) => g.text) });
  const btns = page.locator(".game-mobile-problem .grid > button, .game-problem-frame .grid > button");
  if (!(await btns.count())) break;
  await btns.nth(q % 3).click().catch(() => {});
  await page.waitForTimeout(1500);
  const next = page.getByRole("button", { name: /다음 문제/ });
  if (await next.count()) await next.first().click().catch(() => {});
  await page.waitForTimeout(1500);
}
check("빈칸: 다음 문항에 이전 보기의 회색/흐림 상태가 남지 않음", dim.length === 0, JSON.stringify(dim));
check("빈칸: 축약형 쌍 보기 없음(마시어요/배우어요류)", !/마시어요|배우어요|만나어요|가어요|쉬여요|크어요|춥어요|걸리어요|드리어요/.test(promptsSeen.join(" ") + JSON.stringify(await opts())), promptsSeen.slice(0, 3).join(" / "));

/* ③ 빈칸 10문항 완주 → 결과 화면 평균 시간 = Total ÷ 문항수 */
for (let guard = 0; guard < 14; guard += 1) {
  const btns = page.locator(".game-mobile-problem .grid > button, .game-problem-frame .grid > button");
  if (await page.getByText("게임 결과").count()) break;
  if (!(await btns.count())) { await page.waitForTimeout(800); continue; }
  await btns.nth(0).click().catch(() => {});
  await page.waitForTimeout(1300);
  const next = page.getByRole("button", { name: /다음 문제|결과 보기/ });
  if (await next.count()) await next.first().click().catch(() => {});
  await page.waitForTimeout(1300);
}
txt = await bodyText();
const totalM = /(?:푼 시간|Elapsed|Total time)\s*[:\n]?\s*(\d+)\s*분?\s*(\d+)?\s*초?/i.exec(txt) || /(\d+)분\s*(\d+)초/.exec(txt);
const avgM = /(?:평균|Avg)[^0-9\n]{0,12}(\d+(?:\.\d+)?)\s*초/i.exec(txt);
check("빈칸 결과: 평균 시간이 Total ÷ 문항수와 일치", !!totalM && !!avgM, `total=${totalM?.[0]} avg=${avgM?.[0]}`);
if (totalM && avgM) {
  const totalSec = Number(totalM[1]) * 60 + Number(totalM[2] || 0);
  const avg = Number(avgM[1]);
  check("빈칸 결과: 숫자 검산(±0.6초)", Math.abs(totalSec / 10 - avg) <= 0.6, `${totalSec}/10=${(totalSec / 10).toFixed(1)} vs ${avg}`);
}
await page.screenshot({ path: `${OUT}/fill-result.png` });

/* ④ 듣기 Q1 — 자동재생이 횟수를 깎지 않음 + 영어 뜻 미노출 */
await page.goto(`${BASE}/${bust}#/games/listening/beginner`, { waitUntil: "commit", timeout: 90000 });
await page.waitForTimeout(9000);
txt = await bodyText();
const remain = /남은 횟수\s*(\d)\s*\/\s*3/.exec(txt);
check("듣기 Q1: 자동재생 후에도 남은 횟수 3/3", !!remain && remain[1] === "3", remain?.[0] || txt.slice(0, 120).replace(/\n/g, " | "));
check("듣기 Q1: 답하기 전 영어 뜻 미노출", !/영어 뜻|English meaning/i.test(txt), txt.split("\n").slice(0, 10).join(" | "));
await page.screenshot({ path: `${OUT}/listen-q1.png` });

/* ⑤ 타이핑 — 2문항 뒤 새로고침해도 이어짐 */
await page.goto(`${BASE}/${bust}#/games/typing/beginner`, { waitUntil: "commit", timeout: 90000 });
await page.waitForTimeout(9000);
const startBtn = page.getByRole("button", { name: /게임 시작|^시작/ });
if (await startBtn.count()) await startBtn.first().click().catch(() => {});
await page.waitForTimeout(2000);
const solve = async () => {
  const target = await page.evaluate(() => document.querySelector(".game-text-problem p:nth-of-type(2)")?.innerText
    || document.querySelector(".gq-prompt")?.innerText
    || (document.body.innerText.match(/\n([^\n]*[가-힣][^\n]*[.?!])\n/) || [])[1] || "");
  const input = page.locator('input[type="text"], input:not([type])').first();
  if (!target || !(await input.count())) return false;
  await input.fill(target.trim()).catch(() => {});
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1800);
  return true;
};
let solved = 0;
for (let i = 0; i < 4 && solved < 2; i += 1) { if (await solve()) solved += 1; }
const before = await bodyText();
const beforeIdx = /(\d+)\s*\/\s*10/.exec(before)?.[0] || "";
await page.reload({ waitUntil: "commit", timeout: 90000 });
await page.waitForTimeout(9000);
const after = await bodyText();
const afterIdx = /(\d+)\s*\/\s*10/.exec(after)?.[0] || "";
const introAgain = /게임 시작|문장을 정확히 입력/.test(after) && !/문제 \d+ \/ 10|\d+ \/ 10/.test(after);
check("타이핑: 새로고침 후 시작 화면으로 돌아가지 않고 이어짐", !introAgain && afterIdx === beforeIdx && afterIdx !== "1 / 10", `before=${beforeIdx} after=${afterIdx} intro=${introAgain}`);
check("타이핑: 이어하기 안내 표시", /이어서 계속합니다/.test(after), after.split("\n").filter((l) => l.includes("이어")).join(" "));
await page.screenshot({ path: `${OUT}/typing-resume.png` });

/* ⑥ AI 튜터 — 시제 교정 카운터 */
await page.goto(`${BASE}/${bust}#/ai-tutor`, { waitUntil: "commit", timeout: 90000 });
await page.waitForTimeout(10000);
const chatInput = page.locator('input[type="text"], textarea').first();
if (await chatInput.count()) {
  await chatInput.fill("저는 어제 학교에 가요").catch(() => {});
  await page.keyboard.press("Enter");
  await page.waitForTimeout(6000);
  txt = await bodyText();
  check("AI 튜터: 시제 교정 카운터 1회 이상", /교정\s*[1-9]\d*회/.test(txt), (/교정\s*\d+회/.exec(txt) || [""])[0]);
  check("AI 튜터: 과거형 교정 설명 표시", /갔어요|과거형/.test(txt), (/[^\n]*과거형[^\n]*/.exec(txt) || [""])[0].slice(0, 80));
} else {
  check("AI 튜터: 입력창 찾기", false, "입력창 없음");
}
await page.screenshot({ path: `${OUT}/tutor-tense.png` });

console.log("== 에러:", errors.length, errors.slice(0, 3).join(" | "));
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify({ results, errors: errors.slice(0, 5) }, null, 2));
console.log("== FAIL:", results.filter((r) => !r.ok).map((r) => r.name).join(", ") || "없음");
await browser.close();
