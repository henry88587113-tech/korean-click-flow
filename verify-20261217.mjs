// 2026-12-17 라이브 재검증 — 뮤즈 3건 · 1기기 제한 UI · 4대 안전망(문항 신고)
// 실행: LD_LIBRARY_PATH=... node verify-20261217.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';

const CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
const KCF = 'https://henry88587113-tech.github.io/korean-click-flow';
const SYG = 'https://henry88587113-tech.github.io/speak-young-go';
const OUT = '/workspace/work/korean-click-flow/captures-20261217';
fs.mkdirSync(OUT, { recursive: true });

const report = { checks: [], failures: [] };
const check = (name, ok, detail = '') => {
  report.checks.push({ name, ok, detail });
  if (!ok) report.failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
  console.log(`${ok ? 'PASS' : 'FAIL'} · ${name}${detail ? ` · ${detail}` : ''}`);
};

const browser = await chromium.launch({ args: ['--no-sandbox'], executablePath: CHROME });

async function newPage(viewport = { width: 430, height: 900 }) {
  const ctx = await browser.newContext({ viewport, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/favicon|Failed to load resource|401|403|permission|net::ERR|FirebaseError|Messaging/i.test(m.text())) {
      errors.push(m.text().slice(0, 200));
    }
  });
  return { ctx, page, errors };
}

const stamp = Date.now();

/* ───────────────────────── 말문클릭 ───────────────────────── */
{
  const { ctx, page, errors } = await newPage();
  await page.goto(`${KCF}/?v=${stamp}#/`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(5000);

  // 1) 랭킹 — 종합(누적)과 단판(최고점)
  await page.goto(`${KCF}/?v=${stamp}#/rankings`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  // 해시 라우트 직접 진입이 빈 화면이면 홈에서 클릭해 들어간다(기존 동작).
  let rows = await page.locator('table tbody tr').count();
  if (rows === 0) {
    await page.goto(`${KCF}/?v=${stamp}#/`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(3000);
    await page.getByRole('link', { name: '랭킹' }).first().click().catch(() => {});
    await page.waitForTimeout(2500);
    rows = await page.locator('table tbody tr').count();
  }
  const overallText = await page.locator('table tbody').innerText().catch(() => '');
  const zeroPlay = (overallText.match(/0회/g) || []).length;
  check('말문클릭 랭킹 · 통계 표시', rows > 0, `행 ${rows}`);
  check('말문클릭 랭킹 · 플레이 0회 없음', zeroPlay === 0, `0회 ${zeroPlay}건`);
  check('말문클릭 랭킹 · 갱신일 표시', /\d{4}\.\d{2}\.\d{2}/.test(overallText), '');
  check('말문클릭 랭킹 · 국가 표시', overallText.includes('대한민국'), '');
  await page.screenshot({ path: `${OUT}/kcf-rankings-overall.png`, fullPage: false });

  const overallRows = await page.locator('table tbody tr').evaluateAll((trs) => trs.map((tr) => tr.innerText.replace(/\n/g, ' ')));
  await page.getByRole('tab', { name: '단판' }).click().catch(() => {});
  await page.waitForTimeout(2500);
  const singleRows = await page.locator('table tbody tr').evaluateAll((trs) => trs.map((tr) => tr.innerText.replace(/\n/g, ' ')));
  check('말문클릭 랭킹 · 종합/단판 목록이 다름', JSON.stringify(overallRows) !== JSON.stringify(singleRows), `종합 ${overallRows[0] || '-'} / 단판 ${singleRows[0] || '-'}`);
  await page.screenshot({ path: `${OUT}/kcf-rankings-single.png`, fullPage: false });

  // 2) 빈칸 — 답하기 전 예문 노출 없음 / 답한 뒤 예문 공개
  await page.goto(`${KCF}/?v=${stamp}#/`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);
  await page.goto(`${KCF}/?v=${stamp}#/games/fill-blank/beginner`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(4000);
  const beforeText = await page.locator('main').innerText().catch(() => '');
  check('말문클릭 빈칸 · 진입', beforeText.includes('빈칸'), '');
  check('말문클릭 빈칸 · 답 전 예문 없음', !/예문\s*[:：]/.test(beforeText) && !beforeText.includes('Example'), '');
  const reportBtn = page.getByTestId('quick-question-report');
  check('말문클릭 · 🐛 문항 신고 버튼', await reportBtn.count() > 0, '');
  await page.screenshot({ path: `${OUT}/kcf-fill-blank-before.png`, fullPage: false });
  const firstOpt = page.locator('[data-idx="0"]').first();
  if (await firstOpt.count()) {
    await firstOpt.click();
    await page.waitForTimeout(2500);
    const afterText = await page.locator('main').innerText().catch(() => '');
    check('말문클릭 빈칸 · 답 뒤 예문 표시', /예문/.test(afterText) || afterText.includes('Example') || afterText.includes('정답'), afterText.slice(0, 60).replace(/\n/g, ' '));
    await page.screenshot({ path: `${OUT}/kcf-fill-blank-after.png`, fullPage: false });
  }
  // 3) 기기 제한 UI — 로그인 화면 관리자 해제
  await page.goto(`${KCF}/?v=${stamp}#/login`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  const loginText = await page.locator('body').innerText();
  check('말문클릭 · 1기기 1계정 안내/관리자 해제', loginText.includes('관리자·테스트 기기 해제') && loginText.includes('1개 계정'), '');
  await page.screenshot({ path: `${OUT}/kcf-login-device-limit.png`, fullPage: false });

  check('말문클릭 콘솔 에러 0', errors.length === 0, errors.slice(0, 3).join(' / '));
  await ctx.close();
}

/* ───────────────────────── 영고 ───────────────────────── */
{
  const { ctx, page, errors } = await newPage();
  await page.goto(`${SYG}/?v=${stamp}#/game/fill-blank?level=beginner&mode=quiz`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(7000);

  const hasReport = await page.getByTestId('quick-question-report').count();
  check('영고 · 🐛 문항 신고 버튼', hasReport > 0, '');

  // 10문항 — 매번 첫 보기 클릭(일부러 틀리게 섞임), 자동 다음 문제 대기
  let answered = 0;
  for (let i = 0; i < 12; i += 1) {
    const opts = page.locator('main button[data-idx]');
    const n = await opts.count();
    if (!n) break;
    await opts.first().click({ timeout: 5000 }).catch(() => {});
    answered += 1;
    await page.waitForTimeout(1700);
    const body = await page.locator('body').innerText();
    if (body.includes('다시 풀기') || body.includes('오답노트') && body.includes('정답률')) break;
  }
  const resultText = await page.locator('main').innerText().catch(() => '');
  check('영고 빈칸 · 1판 완주', answered >= 10, `${answered}문항 클릭`);

  // 오답노트 — 상단 통계가 목록과 일치하는지
  await page.goto(`${SYG}/?v=${stamp}#/wrong-notebook`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3500);
  const nbText = await page.locator('main').innerText().catch(() => '');
  const stats = await page.getByTestId('wrong-notebook-stats').innerText().catch(() => '');
  const items = await page.getByTestId('wrong-note-item').count();
  const attempted = Number((await page.getByTestId('wrong-stats-attempted').innerText().catch(() => '0')).replace(/[^\d]/g, ''));
  const wrong = Number((await page.getByTestId('wrong-stats-wrong').innerText().catch(() => '0')).replace(/[^\d]/g, ''));
  const accuracy = (await page.getByTestId('wrong-stats-accuracy').innerText().catch(() => '')).trim();
  check('영고 오답노트 · 목록에 오답 있음', items > 0, `${items}개`);
  check('영고 오답노트 · 전체 푼 문제 > 0', attempted > 0, `전체 ${attempted}`);
  check('영고 오답노트 · 오답 수 = 목록 수', wrong === items, `오답 ${wrong} / 목록 ${items}`);
  check('영고 오답노트 · 정답률 표시', /\d+%/.test(accuracy), accuracy);
  await page.screenshot({ path: `${OUT}/syg-wrong-notebook.png`, fullPage: false });
  console.log('   [오답노트 통계]', stats.replace(/\n/g, ' '));

  check('영고 콘솔 에러 0', errors.length === 0, errors.slice(0, 3).join(' / '));
  await ctx.close();
}

await browser.close();
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 1));
console.log(`\n결과: PASS ${report.checks.filter((c) => c.ok).length} / FAIL ${report.failures.length}`);
if (report.failures.length) console.log('실패:', report.failures.join('\n'));
