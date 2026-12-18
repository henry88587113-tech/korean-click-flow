/**
 * verify-escape-rank-1218.mjs — 🔑 말문클릭 '방탈랭킹' 탭 검증 (로컬 dist 또는 라이브)
 *
 *   node scripts/verify-escape-rank-1218.mjs [baseUrl] [outDir]
 *
 * · 랭킹 페이지 탭 6개(🔑 방탈랭킹 추가) · 코스 필터 5개(전체/입문/초급/중급/TOPIK) 전환
 * · 방탈출 완주 기록(escape_play_logs) 유무와 화면(표/빈 상태) 일치
 * · 기존 종합/단판 탭 무결성(방탈출이 섞이지 않음 — 종합 탭 내용 동일)
 * · 데스크톱(1440) · 모바일(375) 가로 넘침 0 · 영어 화면 번역 · 콘솔 에러 0건
 *
 * 참고: 이 작업 환경은 identitytoolkit.googleapis.com 이 403(ACCESS_DENIED)으로 막혀
 *       Firebase 로그인을 할 수 없어, 로그인 사용자의 실제 완주 저장은
 *       tests/escape-ranking-check.mjs(순수 로직)와 기존 EscapeGame.endRun→recordEscapePlay 경로로 검증한다.
 */
import pw from '/workspace/tools/node_modules/playwright/index.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const EXE = '/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
const DIST = path.resolve('dist');
const LIVE = process.argv[2] || '';
const OUT = path.resolve(process.argv[3] || '/workspace/qa-kcf-escape-rank-1218');
fs.mkdirSync(OUT, { recursive: true });

const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.ico': 'image/x-icon',
};
let server = null;
if (!LIVE) {
  server = http.createServer((req, res) => {
    const clean = decodeURIComponent((req.url || '/').split('?')[0].split('#')[0]);
    let file = path.join(DIST, clean === '/' ? 'index.html' : clean);
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
}
const BASE = (LIVE || `http://127.0.0.1:${server.address().port}`).replace(/\/+$/, '');
console.log(`대상: ${BASE}`);

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail: String(detail).slice(0, 400) });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${String(detail).slice(0, 220)}` : ''}`);
};
const attachErrors = (page, sink) => {
  page.on('pageerror', (e) => sink.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') sink.push(m.text().slice(0, 240)); });
};
const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();

async function escapeLogCount() {
  try {
    const res = await fetch('https://firestore.googleapis.com/v1/projects/korean-click-flow/databases/(default)/documents/escape_play_logs?pageSize=100');
    const body = await res.json();
    return (body.documents || []).filter((d) => d.fields?.escaped?.booleanValue !== false).length;
  } catch (e) {
    return -1;
  }
}

const browser = await pw.chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--disable-dev-shm-usage', '--mute-audio'] });
let logCount = -1;
try {
  logCount = await escapeLogCount();
  console.log(`escape_play_logs 완주 기록: ${logCount}건`);

  /* ───────────── 1) 데스크톱 1440 ───────────── */
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' });
  const page = await ctx.newPage();
  const errors = [];
  attachErrors(page, errors);
  await page.goto(`${BASE}/?v=${Date.now()}#/rankings`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForSelector('[role="tablist"]', { timeout: 40000 });
  await page.waitForTimeout(1200);
  const tabs = (await page.locator('[role="tab"]').allInnerTexts()).map((s) => s.trim());
  check('탭 목록에 🔑 방탈랭킹 추가(총 6개)', tabs.length === 6 && tabs[5].includes('방탈랭킹'), tabs.join(' | '));

  // 종합 탭 — 기존 랭킹이 정상 표시되는지 (데이터 로딩 대기)
  await page.waitForFunction(() => {
    const t = document.querySelector('main')?.innerText || '';
    return /위|점/.test(t) && !document.querySelector('[aria-busy="true"]');
  }, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(800);
  const overallBefore = norm(await page.locator('main').innerText());
  const overallHasRows = await page.locator('table tbody tr').count();
  check('기존 [종합] 탭 정상 표시', (await page.locator('[role="tab"][aria-selected="true"]').innerText()).includes('종합') && overallHasRows > 0, `행 ${overallHasRows}개 · ${overallBefore.slice(0, 80)}`);
  await page.screenshot({ path: path.join(OUT, '01-overall-desktop.png'), fullPage: false });

  // 단판 탭
  await page.locator('[data-testid="ranking-tab-single"]').click();
  await page.waitForTimeout(1200);
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), { timeout: 20000 }).catch(() => {});
  const singleActive = (await page.locator('[role="tab"][aria-selected="true"]').innerText()).trim();
  check('기존 [단판] 탭 정상 전환', singleActive.includes('단판') && page.url().includes('#/rankings'), singleActive);

  // 🔑 방탈랭킹 탭
  await page.locator('[data-testid="ranking-tab-escape"]').click();
  const escapeNotice = page.getByText('방탈출을 완주한 기록만 모아서');
  await escapeNotice.first().waitFor({ timeout: 20000 });
  // 데이터 로딩 완료 대기 (스켈레톤/빈 상태/표 중 하나가 떠야 함)
  await page.waitForFunction(() => {
    const main = document.querySelector('main');
    if (!main) return false;
    if (main.querySelector('[data-testid="escape-rank-table"]')) return true;
    const t = main.innerText || '';
    return /아직 방탈출 완주 기록이 없습니다/.test(t);
  }, { timeout: 30000 });
  await page.waitForTimeout(500);
  const escapeText = norm(await page.locator('main').innerText());
  const filterCount = await page.locator('[data-testid^="escape-rank-course-"]').count();
  const chips = (await page.locator('[data-testid^="escape-rank-course-"]').allInnerTexts()).map(norm);
  check('코스 필터 5개(전체/입문/초급/중급/TOPIK)', filterCount === 5 && chips.join('|').includes('전체') && chips.join('|').includes('TOPIK'), chips.join(' | '));
  check('방탈랭킹 안내 문구 표시', /최단 탈출 시간이 빠른 순/.test(escapeText));

  const hasTable = (await page.locator('[data-testid="escape-rank-table"]').count()) > 0;
  if (logCount > 0) {
    const rows = (await page.locator('[data-testid="escape-rank-row"]').allInnerTexts()).map(norm);
    check('방탈출 완주 기록 표 표시(기록 수와 일치)', hasTable && rows.length > 0 && rows[0].includes('최단') === false, `행 ${rows.length}개 · ${rows[0]?.slice(0, 80)}`);
    check('표 머리글 — 최단 탈출 · 점수 · 탈출 횟수', /최단 탈출/.test(escapeText) && /탈출 횟수/.test(escapeText) && /점수/.test(escapeText), escapeText.slice(0, 140));
  } else {
    check('기록 0건 — 빈 상태 문구 + 방탈출 도전하기 CTA', /아직 방탈출 완주 기록이 없습니다/.test(escapeText) && (await page.locator('a[href="#/escape"]').count()) > 0, escapeText.slice(escapeText.indexOf('방탈랭킹'), escapeText.indexOf('방탈랭킹') + 150));
  }
  await page.screenshot({ path: path.join(OUT, '02-escape-rank-all-desktop.png'), fullPage: true });

  // 코스 필터 전환 — 입문 → 초급 → 중급 → TOPIK → 전체
  const filterBtn = (k) => page.locator(`[data-testid="escape-rank-course-${k}"]`);
  let filterOk = 0;
  for (const key of ['intro', 'basic', 'intermediate', 'topik', 'all']) {
    await filterBtn(key).click();
    await page.waitForTimeout(700);
    await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), { timeout: 15000 }).catch(() => {});
    const pressed = await filterBtn(key).getAttribute('aria-pressed');
    if (pressed === 'true') filterOk += 1;
    if (key === 'intro') await page.screenshot({ path: path.join(OUT, '03-escape-rank-intro-desktop.png'), fullPage: true });
    if (key === 'topik' && logCount === 0) await page.screenshot({ path: path.join(OUT, '04-escape-rank-topik-empty-desktop.png'), fullPage: true });
  }
  check('코스 필터 5종 모두 전환 동작(aria-pressed)', filterOk === 5, `${filterOk}/5`);

  // 기존 종합 탭 무결성 — 돌아왔을 때 내용이 그대로
  await page.locator('[data-testid="ranking-tab-overall"]').click();
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(900);
  const overallAfter = norm(await page.locator('main').innerText());
  const overallRowsAfter = await page.locator('table tbody tr').count();
  check('기존 [종합] 탭 무결성 — 방탈렁킹과 분리되어 그대로', overallRowsAfter === overallHasRows && !/최단 탈출|탈출 횟수/.test(overallAfter), `행 ${overallHasRows}→${overallRowsAfter}`);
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
  await mpage.waitForTimeout(400);
  const overflow = await mpage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  const mCards = await mpage.locator('[data-testid="escape-rank-card"]').count();
  check('375px — 방탈랭킹 표시(카드 목록 또는 빈 상태)', logCount > 0 ? mCards > 0 : /아직 방탈출 완주 기록이 없습니다/.test(norm(await mpage.locator('main').innerText())));
  check('375px — 가로 넘침 없음', overflow <= 0, `overflow ${overflow}px`);
  await mpage.locator('[data-testid="escape-rank-course-basic"]').click();
  await mpage.waitForTimeout(700);
  const mPressed = await mpage.locator('[data-testid="escape-rank-course-basic"]').getAttribute('aria-pressed');
  const mOverflow2 = await mpage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('375px — 코스 필터 전환 · 넘침 없음', mPressed === 'true' && mOverflow2 <= 0, `pressed=${mPressed} overflow=${mOverflow2}`);
  await mpage.screenshot({ path: path.join(OUT, '05-escape-rank-375.png'), fullPage: true });
  await mpage.locator('[data-testid="ranking-tab-overall"]').click();
  await mpage.waitForTimeout(1000);
  check('375px — 기존 [종합] 탭 정상', (await mpage.locator('[role="tab"][aria-selected="true"]').innerText()).includes('종합'));
  check('375px 콘솔 에러 0건', merrors.length === 0, merrors.slice(0, 3).join(' | '));
  await mctx.close();

  /* ───────────── 3) 영어 화면 i18n ───────────── */
  const ectx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-US' });
  const epage = await ectx.newPage();
  const eerrors = [];
  attachErrors(epage, eerrors);
  await epage.addInitScript(() => { try { localStorage.setItem('malmoonclick_lang_v1', 'en'); } catch (e) {} });
  await epage.goto(`${BASE}/?v=${Date.now()}#/rankings`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await epage.waitForSelector('[role="tablist"]', { timeout: 40000 });
  await epage.locator('[data-testid="ranking-tab-escape"]').click();
  await epage.getByText(/Only completed escape runs are counted/).first().waitFor({ timeout: 20000 });
  await epage.waitForFunction(() => {
    const main = document.querySelector('main');
    if (!main) return false;
    return main.querySelector('[data-testid="escape-rank-table"]') || /No completed escape runs yet/.test(main.innerText || '');
  }, { timeout: 30000 });
  const enText = norm(await epage.locator('main').innerText());
  check('영어 화면 — Escape Ranking 탭·필터·안내 번역', /Escape Ranking/.test(enText) && /Intro/.test(enText) && /Beginner/.test(enText) && /Intermediate/.test(enText) && !/p2\.ranking\./.test(enText), enText.slice(0, 140));
  await epage.screenshot({ path: path.join(OUT, '06-escape-rank-en-desktop.png'), fullPage: true });
  check('영어 화면 콘솔 에러 0건', eerrors.length === 0, eerrors.slice(0, 3).join(' | '));
  await ectx.close();
} catch (e) {
  check('검증 스크립트 예외', false, String(e?.stack || e).slice(0, 500));
} finally {
  await browser.close();
  if (server) server.close();
}

const failed = results.filter((r) => !r.ok);
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ base: BASE, logCount, results }, null, 2));
console.log(`\n결과: ${results.length - failed.length}/${results.length} PASS · FAIL ${failed.length}`);
if (failed.length) process.exit(1);
