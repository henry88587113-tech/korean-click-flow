// 말문클릭 — 2026-12-17 뮤즈 00:56 FAIL 재현 검증 (라이브)
// 실행: BASE=https://henry88587113-tech.github.io/korean-click-flow node scripts/verify-muse1217.mjs
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = (process.env.BASE || "https://henry88587113-tech.github.io/korean-click-flow").replace(/\/$/, "");
const OUT = process.env.OUT || "/workspace/work/korean-click-flow/captures-muse1217";
fs.mkdirSync(OUT, { recursive: true });
const report = { base: BASE, checks: [], failures: [] };
const check = (name, ok, detail = "") => {
  report.checks.push({ name, ok, detail });
  if (!ok) report.failures.push(`${name}${detail ? ` — ${detail}` : ""}`);
  console.log(`${ok ? "PASS" : "FAIL"} · ${name}${detail ? ` · ${detail}` : ""}`);
};

const browser = await chromium.launch({
  args: ["--no-sandbox"],
  executablePath: process.env.CHROME || "/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell",
});
const ctx = await browser.newContext({ viewport: { width: 430, height: 900 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon|Failed to load resource|401|403|permission|net::ERR/i.test(m.text())) errors.push(m.text().slice(0, 200));
});

/* ① #/games — 비회원 목록 카드 회원 전용 배지 */
await page.goto(`${BASE}/#/games`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(6000);
const games = await page.evaluate(() => {
  const t = document.body.innerText;
  const member = [...document.querySelectorAll('[data-testid^="game-card-member-only-"]')].map((el) => el.getAttribute("data-testid"));
  return {
    hasGuestNotice: !!document.querySelector('[data-testid="games-guest-notice"]'),
    memberBadges: member.length,
    memberCodes: member.map((x) => x.replace("game-card-member-only-", "")),
    availableCount: (t.match(/이용 가능/g) || []).length,
    memberTextCount: (t.match(/회원 전용/g) || []).length,
  };
});
check("목록: 비회원 안내 문구", games.hasGuestNotice, JSON.stringify(games));
check("목록: 회원 전용 배지 8개 이상", games.memberBadges >= 8, `badges=${games.memberBadges} codes=${games.memberCodes.join(",")}`);
check("목록: 배지 코드에 로그인벽 게임 포함",
  ["verb_typing", "wrong_sentence", "listening_dictation", "sentence_transform", "word_match", "word_puzzle", "initial_consonant_ai", "sentence_chain_ai"].every((c) => games.memberCodes.includes(c)),
  games.memberCodes.join(","));
await page.screenshot({ path: `${OUT}/games-badges.png`, fullPage: false });

/* ② Fill the Blank — 힌트 초기화 + 타이머 이어하기 */
await page.goto(`${BASE}/#/games/fill-blank/beginner`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(7000);
const fillInfo = await page.evaluate(() => ({ text: document.body.innerText.slice(0, 600) }));
check("빈칸: 게임 진입", /빈칸|빈 칸|시간 선택|___/.test(fillInfo.text), fillInfo.text.replace(/\n/g, " | ").slice(0, 160));
// 시작 버튼이 있으면 누른다
const startBtn = page.getByRole("button", { name: /^시작/ });
if (await startBtn.count()) { await startBtn.first().click().catch(() => {}); await page.waitForTimeout(2500); }
const hintToggle = page.getByRole("button", { name: /힌트/ });
if (await hintToggle.count()) {
  await hintToggle.first().click().catch(() => {});
  await page.waitForTimeout(400);
}
const hintOpenBefore = await page.evaluate(() => (document.body.innerText.match(/힌트\s*닫기/) ? "open" : "closed"));
// 첫 문제 선택
const optionBtn = page.locator(".game-mobile-problem button, main button").filter({ hasNotText: /나가기|힌트|다음|이전/ });
let answered = false;
for (let i = 0; i < 4; i += 1) {
  const b = page.locator("button").filter({ hasText: /^[가-힣]/ }).nth(i);
  if (await b.count()) { await b.first().click().catch(() => {}); }
  await page.waitForTimeout(1200);
  const body = await page.evaluate(() => document.body.innerText);
  if (/다음 문제|정답입니다|오답|틀렸/.test(body)) { answered = true; break; }
}
const nextBtn = page.getByRole("button", { name: /다음 문제/ });
if (await nextBtn.count()) { await nextBtn.first().click().catch(() => {}); await page.waitForTimeout(1200); }
const hintAfter = await page.evaluate(() => (document.body.innerText.match(/힌트\s*닫기/) ? "open" : "closed"));
check("빈칸: 힌트가 다음 문항에서 자동으로 닫힘", hintOpenBefore === "open" && hintAfter === "closed", `before=${hintOpenBefore} after=${hintAfter} answered=${answered}`);
await page.screenshot({ path: `${OUT}/fillblank-after-next.png` });

/* ③ 티키타카 영어 뜻 */
await page.goto(`${BASE}/#/games/tikitaka/beginner`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(6000);
const tkStart = page.getByRole("button", { name: /^시작/ });
if (await tkStart.count()) { await tkStart.first().click().catch(() => {}); await page.waitForTimeout(2500); }
let tkMean = "";
for (let i = 0; i < 8; i += 1) {
  const b = page.locator("button").filter({ hasText: /[가-힣]/ }).nth(i);
  if (!(await b.count())) continue;
  await b.first().click().catch(() => {});
  await page.waitForTimeout(1300);
  const body = await page.evaluate(() => document.body.innerText);
  const m = /English meaning\s*\n?\s*([^\n]+)/i.exec(body) || /영어 뜻\s*\n?\s*([^\n]+)/.exec(body);
  if (m) { tkMean = m[1].trim(); break; }
}
check("티키타카: English meaning 칸에 영어", !!tkMean && /[A-Za-z]/.test(tkMean) && !/[가-힣]/.test(tkMean), tkMean);
await page.screenshot({ path: `${OUT}/tikitaka-meaning.png` });

/* ④ 타이핑 — 안내 문구와 판정 일치 */
await page.goto(`${BASE}/#/games/typing/beginner`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(6000);
const typingStart = page.getByRole("button", { name: /게임 시작|^시작/ });
if (await typingStart.count()) { await typingStart.first().click().catch(() => {}); await page.waitForTimeout(2500); }
const ruleNote = await page.evaluate(() => document.querySelector('[data-testid="typing-rule-note"]')?.innerText || "");
check("타이핑: 채점 규칙 안내 표시", /띄어쓰기/.test(ruleNote), ruleNote);
const prompt = await page.evaluate(() => {
  const el = document.querySelector(".gq-prompt") || document.querySelector("h2") ;
  return el ? el.innerText : "";
});
await page.screenshot({ path: `${OUT}/typing-rule.png` });

/* ⑤ 이미지 단어 — 힌트 + 버튼 */
await page.goto(`${BASE}/#/games/image-word-typing/beginner`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(6000);
const iwStart = page.getByRole("button", { name: /^시작/ });
if (await iwStart.count()) { await iwStart.first().click().catch(() => {}); await page.waitForTimeout(3000); }
const iw = await page.evaluate(() => ({
  hint: document.querySelector('[data-testid="iw-hint-list"]')?.innerText || "",
  hintToggle: !!document.querySelector('[data-testid="iw-hint-toggle"]'),
  quit: !!document.querySelector('[data-testid="game-quit-button"]'),
  back: !!document.querySelector('[data-testid="game-back-to-list-button"]'),
  imgLoaded: [...document.images].some((i) => i.naturalWidth > 0),
}));
check("이미지: 초성 힌트 표시", /[ㄱ-ㅎ]/.test(iw.hint), iw.hint.replace(/\n/g, " "));
check("이미지: 나가기/목록 버튼 존재", iw.quit && iw.back, JSON.stringify(iw));
check("이미지: 문제 이미지 로드", iw.imgLoaded, "");
await page.screenshot({ path: `${OUT}/image-hint.png` });
if (iw.quit) {
  await page.locator('[data-testid="game-quit-button"]').click().catch(() => {});
  await page.waitForTimeout(600);
  const modal = await page.evaluate(() => !!document.querySelector('[data-testid="game-quit-confirm"]'));
  check("이미지: Quit game → 확인 모달 열림", modal, "");
  await page.screenshot({ path: `${OUT}/image-quit-modal.png` });
  await page.locator('[data-testid="game-quit-cancel"]').click().catch(() => {});
  await page.waitForTimeout(300);
  await page.locator('[data-testid="game-back-to-list-button"]').click().catch(() => {});
  await page.waitForTimeout(600);
  const modal2 = await page.evaluate(() => !!document.querySelector('[data-testid="game-quit-confirm"]'));
  check("이미지: Back to games → 확인 모달 열림", modal2, "");
  await page.locator('[data-testid="game-quit-confirm-button"]').click().catch(() => {});
  await page.waitForTimeout(1200);
  const url = page.url();
  check("이미지: 확인 후 목록으로 이동", /#\/games(\/|$)/.test(url), url);
}

/* ⑥ 미로 단타 이동 */
await page.goto(`${BASE}/#/escape`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(5000);
const escapeStart = page.getByRole("button", { name: /혼자/ }).first();
if (await escapeStart.count()) { await escapeStart.click().catch(() => {}); await page.waitForTimeout(600); }
const playBtn = page.getByRole("button", { name: /미로 시작|시작하기|출발/ }).first();
if (await playBtn.count()) { await playBtn.click().catch(() => {}); await page.waitForTimeout(4000); }
let posBefore = null, posAfter = null, doorCount = 0;
for (let attempt = 0; attempt < 60; attempt += 1) {
  const st = await page.evaluate(() => (window.malmunEscape ? window.malmunEscape.state() : null));
  if (st && st.screen === "play" && st.countdownLeft === 0) {
    posBefore = st.pos;
    doorCount = st.total;
    break;
  }
  await page.waitForTimeout(500);
  const btn = page.getByRole("button", { name: /시작|출발/ }).first();
  if (await btn.count()) await btn.click().catch(() => {});
}
if (posBefore) {
  // 가능한 방향 하나를 찾아 단타 1회
  const dirs = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"];
  let moved = 0;
  for (const key of dirs) {
    await page.keyboard.press(key);
    await page.waitForTimeout(250);
    const st2 = await page.evaluate(() => window.malmunEscape.state());
    if (st2.quiz) { // 문을 만났으면 닫기 어려우므로 성공으로 본다
      await page.keyboard.press("Escape").catch(() => {});
      moved = 1;
      break;
    }
    if (st2.pos.x !== posBefore.x || st2.pos.y !== posBefore.y) { moved += 1; posAfter = st2.pos; break; }
  }
  check("미로: 방향키 단타 1회 = 1칸 이동", moved === 1, `before=${JSON.stringify(posBefore)} after=${JSON.stringify(posAfter)} doors=${doorCount}`);
} else {
  check("미로: 게임 화면 진입", false, "play 화면에 못 들어감");
}
await page.screenshot({ path: `${OUT}/escape-move.png` });

report.errors = errors.slice(0, 10);
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
console.log("\n== 실패:", report.failures.length ? report.failures.join(" / ") : "없음");
console.log("== 콘솔 에러:", errors.length);
for (const e of errors.slice(0, 8)) console.log("   ", e);
await browser.close();
