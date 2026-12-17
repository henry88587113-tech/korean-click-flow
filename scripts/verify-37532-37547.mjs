// 라이브 검증 (2026-12-17) — 말문클릭 AI 아바타 숫자 읽기·한국인 주도 티키타카 + 방탈출 문 분포
// 실행: node scripts/verify-37532-37547.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = (process.env.BASE || 'https://henry88587113-tech.github.io/korean-click-flow').replace(/\/$/, '');
const OUT = '/workspace/work/korean-click-flow/captures-37532';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  args: ['--no-sandbox'],
  executablePath: process.env.CHROME || '/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell',
});

const report = { tutor: {}, escape: {}, tts: [], consoleErrors: [] };
const stamp = Date.now();

/* ───────────────────── 1) AI 아바타 (3턴 이상) ───────────────────── */
{
  const ctx = await browser.newContext({ viewport: { width: 430, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  // 숫자 포함 대화를 몇 번 넣고, 성우 TTS 로 실제 나간 글자를 잡는다
  await ctx.addInitScript(() => {
    window.__ttsTexts = [];
    const orig = window.fetch;
    window.fetch = function patched(input, init) {
      try {
        const url = typeof input === 'string' ? input : input?.url;
        if (url && url.includes('/api/tts')) {
          const t = new URL(url).searchParams.get('text') || '';
          (window.__ttsTexts || []).push(t);
        }
      } catch (e) { /* noop */ }
      return orig.apply(this, arguments);
    };
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => report.consoleErrors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(`console: ${m.text().slice(0, 200)}`); });

  await page.goto(`${BASE}/?v=${stamp}#/ai-tutor?debug=tutor`, { waitUntil: 'commit', timeout: 90000 });
  await page.waitForTimeout(6000);
  // 자유 대화 쪽으로 (없으면 기본 시나리오 그대로)
  const scenario = page.getByRole('button', { name: /자유 대화/ }).first();
  if (await scenario.count()) await scenario.click().catch(() => {});
  await page.waitForTimeout(1500);

  const box = page.locator('input[placeholder="한국어로 입력하거나 말하세요"], textarea[placeholder="한국어로 입력하거나 말하세요"]').first();
  report.tutor.inputFound = await box.count() > 0;
  const turns = [
    '저는 어제 친구랑 불고기를 4,500원어치 먹었어요.',
    '그 식당은 회사 근처에 있어요.',
    '주말에는 보통 집에서 쉬어요.',
  ];
  const replies = [];
  if (report.tutor.inputFound) {
    for (const text of turns) {
      await box.click().catch(() => {});
      await box.fill(text).catch(() => {});
      await page.keyboard.press('Enter');
      await page.waitForTimeout(7000);
      // 선생님 말풍선('다시 듣기' 버튼이 달린 카드)만 골라 읽는다
      const bubbles = await page.evaluate(() => {
        const out = [];
        for (const btn of document.querySelectorAll('button')) {
          if (!String(btn.textContent || '').includes('다시 듣기')) continue;
          const card = btn.closest('div')?.parentElement?.parentElement || btn.parentElement;
          const txt = String(card?.innerText || '').split('\n').map((l) => l.trim()).filter(Boolean);
          if (txt.length) out.push(txt[0]);
        }
        return out;
      });
      replies.push(bubbles);
    }
  }
  await page.screenshot({ path: `${OUT}/ai-tutor-live.png`, fullPage: false });
  report.tutor.replies = replies;
  report.tts = await page.evaluate(() => window.__ttsTexts || []);
  report.tutor.bodyTail = (await page.evaluate(() => document.body.innerText)).split('\n').map((l) => l.trim()).filter(Boolean).slice(-30);
  await ctx.close();
}

/* ───────────────────── 2) 방탈출 — 잠긴 문 분포 ───────────────────── */
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 960 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => report.consoleErrors.push(`escape pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(`escape console: ${m.text().slice(0, 200)}`); });

  await page.goto(`${BASE}/?v=${stamp}#/escape`, { waitUntil: 'commit', timeout: 90000 });
  await page.waitForTimeout(6000);

  for (const course of ['입문', '초급']) {
    const pick = page.locator(`[data-testid="escape-course-${course}"]`).first();
    if (await pick.count()) await pick.click().catch(() => {});
    await page.waitForTimeout(400);
    const start = page.locator('[data-testid="escape-solo-start"]').first();
    if (await start.count()) await start.click().catch(() => {});
    await page.waitForTimeout(6000); // 3·2·1 카운트다운
    const wrap = page.locator('[data-testid="escape-canvas-wrap"]').first();
    if (await wrap.count()) {
      await wrap.screenshot({ path: `${OUT}/escape-${course}.png` });
      await page.screenshot({ path: `${OUT}/escape-${course}-full.png`, fullPage: false });
      report.escape[course] = 'captured';
    } else {
      report.escape[course] = 'canvas not found';
    }
    // 다음 코스로 — 설정 화면으로 돌아간다
    const back = page.getByRole('button', { name: /처음 화면으로|코스 바꾸기/ }).first();
    if (await back.count()) await back.click().catch(() => {});
    await page.waitForTimeout(1500);
  }
  await ctx.close();
}

await browser.close();
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2).slice(0, 6000));
