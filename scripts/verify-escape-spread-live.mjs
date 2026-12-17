// 라이브 검증 — 방탈출 잠긴 문이 미로 전체에 고르게 퍼졌는지 (#37547)
// 실행: node scripts/verify-escape-spread-live.mjs
import pw from '/workspace/tools/node_modules/playwright/index.js';
import fs from 'node:fs';
import { ESCAPE_COURSES, buildEscapeLevel, doorSpreadStats } from '../src/lib/escapeMaze.js';

const { chromium } = pw;
const BASE = (process.env.BASE || 'https://henry88587113-tech.github.io/korean-click-flow').replace(/\/$/, '');
const OUT = '/workspace/work/korean-click-flow/captures-37532';
const CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ['--no-sandbox'], executablePath: CHROME });
const report = {};

for (const course of ['입문', '초급']) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 1500 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });

  await page.goto(`${BASE}/?v=${Date.now()}#/escape`, { waitUntil: 'commit', timeout: 90000 });
  await page.waitForTimeout(6000);
  await page.locator(`[data-testid="escape-course-${course}"]`).first().click({ timeout: 15000 });
  await page.waitForTimeout(500);
  await page.locator('[data-testid="escape-solo-start"]').first().click({ timeout: 15000 });
  await page.waitForTimeout(6500); // 3·2·1 카운트다운

  const saved = await page.evaluate(() => {
    try { return JSON.parse(localStorage.getItem('malmun_escape_solo_v1') || 'null'); } catch (e) { return null; }
  });
  const hud = await page.evaluate(() => document.body.innerText.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 12));
  const wrap = page.locator('[data-testid="escape-canvas-wrap"]').first();
  await wrap.screenshot({ path: `${OUT}/escape-${course}-doors.png` });
  await page.screenshot({ path: `${OUT}/escape-${course}-full.png`, fullPage: false });

  const level = saved?.seed ? buildEscapeLevel(saved.course, saved.seed) : null;
  report[course] = {
    saved,
    hud,
    doors: level?.doors || null,
    spread: level ? doorSpreadStats(level) : null,
    expectedDoors: ESCAPE_COURSES.find((c) => c.id === (saved?.course || course))?.doors ?? null,
    errors,
  };
  console.log(`\n== ${course} ==  저장된 판: ${JSON.stringify(saved)}`);
  console.log('HUD:', hud.slice(0, 6).join(' | '));
  if (level) {
    console.log('문 위치:', level.doors.map((d) => `${d.id}(${d.x},${d.y})`).join(' '));
    console.log('분포:', JSON.stringify(doorSpreadStats(level)));
  }
  console.log('콘솔 오류:', errors.length ? errors.join(' / ') : '0건');
  await ctx.close();
}

await browser.close();
fs.writeFileSync(`${OUT}/escape-report.json`, JSON.stringify(report, null, 2));
