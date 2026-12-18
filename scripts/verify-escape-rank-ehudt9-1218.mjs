/**
 * verify-escape-rank-ehudt9-1218.mjs — 말문클릭 라이브 🔑 방탈랭킹에 EHUDT9 실전 기록이
 * 실제로 표시되는지 Playwright 로 확인한다.
 *
 *   node scripts/verify-escape-rank-ehudt9-1218.mjs [baseUrl] [outDir]
 */
import pw from '/workspace/tools/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import path from 'node:path';

const EXE = '/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
const BASE = (process.argv[2] || 'https://henry88587113-tech.github.io/korean-click-flow').replace(/\/+$/, '');
const OUT = path.resolve(process.argv[3] || '/workspace/qa-kcf-escape-rank-ehudt9-1218');
fs.mkdirSync(OUT, { recursive: true });
console.log(`대상: ${BASE}`);

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail: String(detail).slice(0, 500) });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${String(detail).slice(0, 240)}` : ''}`);
};
const attachErrors = (page, sink) => {
  page.on('pageerror', (e) => sink.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') sink.push(m.text().slice(0, 240)); });
};
const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();

const browser = await pw.chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--disable-dev-shm-usage', '--mute-audio', '--js-flags=--v8-pool-size=1'] });
try {
  /* ───────────── 1) 데스크톱 1440 ───────────── */
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' });
  const page = await ctx.newPage();
  const errors = [];
  attachErrors(page, errors);
  await page.goto(`${BASE}/?v=${Date.now()}#/rankings`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForSelector('[role="tablist"]', { timeout: 40000 });
  await page.waitForTimeout(1200);

  // 🔑 방탈랭킹 탭
  await page.locator('[data-testid="ranking-tab-escape"]').click();
  await page.getByText('방탈출을 완주한 기록만 모아서').first().waitFor({ timeout: 20000 });
  await page.waitForFunction(() => {
    const main = document.querySelector('main');
    if (!main) return false;
    if (main.querySelector('[data-testid="escape-rank-table"]')) return true;
    return /아직 방탈출 완주 기록이 없습니다/.test(main.innerText || '');
  }, { timeout: 30000 });
  await page.waitForTimeout(600);

  const escapeText = norm(await page.locator('main').innerText());
  const podiumText = norm(await page.locator('[data-testid="escape-rank-podium"]').innerText().catch(() => ''));
  const rows = (await page.locator('[data-testid="escape-rank-row"]').allInnerTexts()).map(norm);
  console.log('PODIUM:', podiumText);
  console.log('ROWS:', JSON.stringify(rows, null, 1));

  check('🔑 방탈랭킹 탭 열림 · 표 표시', rows.length === 4, `행 ${rows.length}개`);
  check('1등 Minaah · 12:12.1 (732,140ms)', rows[0]?.includes('Minaah') && rows[0]?.includes('12:12.1'), rows[0]);
  check('2등 Brenda · 22:20.8 (1,340,829ms)', rows[1]?.includes('Brenda') && rows[1]?.includes('22:20.8'), rows[1]);
  check('3등 Sulli_설리 · 26:48.6 (1,608,634ms)', rows[2]?.includes('Sulli_설리') && rows[2]?.includes('26:48.6'), rows[2]);
  check('4등 juhume ruth · 43:17.8 (2,597,795ms)', rows[3]?.includes('juhume ruth') && rows[3]?.includes('43:17.8'), rows[3]);
  check('포디움 1~3위 — Minaah · Brenda · Sulli_설리 순서', /Minaah/.test(podiumText) && /Brenda/.test(podiumText) && /Sulli_설리/.test(podiumText) && podiumText.indexOf('Minaah') < podiumText.indexOf('Brenda') && podiumText.indexOf('Brenda') < podiumText.indexOf('Sulli_설리'), podiumText);
  check('점수 410 · 탈출 1회 표시', rows.every((r) => r.includes('410')) && rows.every((r) => /1\s*회/.test(r)), rows[0]);
  check('배틀링고 기록 출처 칩(배틀링고) 표시', rows.every((r) => r.includes('배틀링고')), rows[0]);
  check('미완주 2명(Maria Super · 살마Salma)은 순위에서 제외', !/Maria Super|살마Salma/.test(escapeText), escapeText.slice(0, 120));
  check('프로필 없는 선수의 닉네임이 "학습자"로 떨어지지 않음', !/학습자/.test(rows.join(' ') + ' ' + podiumText), rows.join(' | '));
  const chips = (await page.locator('[data-testid^="escape-rank-course-"]').allInnerTexts()).map(norm);
  check('코스 필터 칩 — 전체 4 · 입문/초급/중급/TOPIK 0', chips.join('|').includes('전체') && /전체\s*4/.test(chips.join(' ')), chips.join(' | '));

  await page.screenshot({ path: path.join(OUT, '01-ehudt9-escape-rank-desktop.png'), fullPage: true });
  await page.locator('[data-testid="escape-rank-podium"]').screenshot({ path: path.join(OUT, '02-ehudt9-podium-desktop.png') }).catch(() => {});
  await page.locator('[data-testid="escape-rank-table"]').screenshot({ path: path.join(OUT, '03-ehudt9-table-desktop.png') }).catch(() => {});

  // 코스 필터 — 입문(0건) 빈 상태, 전체 복귀 시 4건
  await page.locator('[data-testid="escape-rank-course-intro"]').click();
  await page.waitForTimeout(900);
  const introText = norm(await page.locator('main').innerText());
  check('코스 필터 [입문] — 해당 코스 기록 0건 빈 상태', /아직 방탈출 완주 기록이 없습니다/.test(introText), introText.slice(0, 120));
  await page.locator('[data-testid="escape-rank-course-all"]').click();
  await page.waitForTimeout(900);
  const backRows = (await page.locator('[data-testid="escape-rank-row"]').allInnerTexts()).map(norm);
  check('코스 필터 [전체] 복귀 — 4명 그대로', backRows.length === 4 && backRows[0].includes('Minaah'), `행 ${backRows.length}`);

  // 기존 종합 탭 무결성
  await page.locator('[data-testid="ranking-tab-overall"]').click();
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(800);
  const overallText = norm(await page.locator('main').innerText());
  check('기존 [종합] 탭 정상 · 방탈출 기록과 분리', !/최단 탈출|탈출 횟수/.test(overallText) && !/Minaah/.test(overallText), overallText.slice(0, 120));
  check('데스크톱 콘솔 에러 0건', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();

  /* ───────────── 2) 375px 모바일 ───────────── */
  const mctx = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: 'ko-KR', isMobile: true, hasTouch: true });
  const mpage = await mctx.newPage();
  const merrors = [];
  attachErrors(mpage, merrors);
  await mpage.goto(`${BASE}/?v=${Date.now()}#/rankings`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await mpage.waitForSelector('[role="tablist"]', { timeout: 40000 });
  await mpage.locator('[data-testid="ranking-tab-escape"]').scrollIntoViewIfNeeded();
  await mpage.locator('[data-testid="ranking-tab-escape"]').click();
  await mpage.getByText('방탈출을 완주한 기록만 모아서').first().waitFor({ timeout: 20000 });
  await mpage.waitForFunction(() => {
    const main = document.querySelector('main');
    if (!main) return false;
    return main.querySelector('[data-testid="escape-rank-cards"]') || /아직 방탈출 완주 기록이 없습니다/.test(main.innerText || '');
  }, { timeout: 30000 });
  await mpage.waitForTimeout(500);
  const mCards = (await mpage.locator('[data-testid="escape-rank-card"]').allInnerTexts()).map(norm);
  const overflow = await mpage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('375px — 카드 4명(1 Minaah · 2 Brenda · 3 Sulli_설리 · 4 juhume ruth)', mCards.length === 4 && mCards[0].includes('Minaah') && mCards[0].includes('12:12.1') && mCards[1].includes('22:20.8') && mCards[2].includes('26:48.6'), mCards.slice(0, 2).join(' || '));
  check('375px — 가로 넘침 없음', overflow <= 0, `overflow ${overflow}px`);
  await mpage.screenshot({ path: path.join(OUT, '04-ehudt9-escape-rank-375.png'), fullPage: true });
  check('375px 콘솔 에러 0건', merrors.length === 0, merrors.slice(0, 3).join(' | '));
  await mctx.close();
} catch (e) {
  check('검증 스크립트 예외', false, String(e?.stack || e).slice(0, 500));
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ base: BASE, results }, null, 2));
console.log(`\n결과: ${results.length - failed.length}/${results.length} PASS · FAIL ${failed.length}`);
if (failed.length) process.exit(1);
