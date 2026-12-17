// 라이브 검증 — 말문클릭 AI 아바타 숫자 읽기 교정 + 한국인 주도형 티키타카 (#37532)
// 실행: node scripts/verify-37532-37547.mjs
//  · 실제 라이브 사이트에서 3턴 대화 → 선생님 답변이 {리액션 + 선생님 한마디 + 질문} 구조인지
//  · 성우 TTS 로 나간 글자가 `4,500원` → `사천오백 원` 으로 바뀌었는지
//  · JSON 통짜가 말해지지 않는지 · 콘솔 오류 0건인지 확인한다.
import pw from '/workspace/tools/node_modules/playwright/index.js';
import fs from 'node:fs';

const { chromium } = pw;
const BASE = (process.env.BASE || 'https://henry88587113-tech.github.io/korean-click-flow').replace(/\/$/, '');
const OUT = '/workspace/work/korean-click-flow/captures-37532';
const CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ['--no-sandbox'], executablePath: CHROME });
const ctx = await browser.newContext({ viewport: { width: 430, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
await ctx.addInitScript(() => {
  window.__tts = [];
  const orig = window.fetch;
  window.fetch = function patched(input) {
    try {
      const url = typeof input === 'string' ? input : input?.url;
      if (url && url.includes('/api/tts')) (window.__tts || []).push(new URL(url).searchParams.get('text') || '');
    } catch (e) { /* noop */ }
    return orig.apply(this, arguments);
  };
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text().slice(0, 160)}`); });

await page.goto(`${BASE}/?v=${Date.now()}#/ai-tutor?debug=tutor`, { waitUntil: 'commit', timeout: 90000 });
await page.waitForTimeout(7000);

const box = page.locator('input[placeholder="한국어로 입력하거나 말하세요"]').first();
const turns = [
  '저는 어제 친구랑 불고기를 4,500원어치 먹었어요.',
  '그 식당은 회사 근처에 있어요.',
  '주말에는 보통 집에서 쉬어요.',
];
const bubbles = [];
for (const text of turns) {
  await box.click().catch(() => {});
  await box.fill(text).catch(() => {});
  await page.keyboard.press('Enter');
  await page.waitForTimeout(7500);
  const last = await page.evaluate(() => {
    // 선생님 말풍선 = '다시 듣기' 버튼을 품은 카드. 가장 마지막 것의 첫 줄(한국어 문장)을 읽는다.
    const cards = [];
    for (const btn of document.querySelectorAll('button')) {
      if (!String(btn.textContent || '').includes('다시 듣기')) continue;
      let node = btn;
      for (let i = 0; i < 4 && node; i += 1) node = node.parentElement;
      const lines = String(node?.innerText || '').split('\n').map((l) => l.trim()).filter(Boolean);
      if (lines.length) cards.push(lines[0]);
    }
    return cards[cards.length - 1] || '';
  });
  bubbles.push(last);
}

await page.waitForTimeout(2500);
const tts = await page.evaluate(() => window.__tts || []);
await page.screenshot({ path: `${OUT}/ai-tutor-live.png`, fullPage: false });

const report = { turns, bubbles, tts, errors, checks: {} };
const joinedTts = tts.join(' || ');
report.checks.noRawNumber = !/\d[\d,]*\s*원/.test(joinedTts); // 성우에게 '4,500원' 이 그대로 가지 않았다
report.checks.convertedNumber = /사천오백 원/.test(joinedTts);
report.checks.noJson = !/"ko"|"en"|"issues"|"fixed"/.test(joinedTts);
report.checks.threeTurnReplies = tts.filter((t) => /[?？]/.test(t)).length >= 2; // 선생님이 먼저 묻는 질문으로 대화를 끌고 갔다
report.checks.noConsoleErrors = errors.length === 0;

await ctx.close();
await browser.close();
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
