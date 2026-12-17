import pw from '/workspace/tools/node_modules/playwright/index.js';
import fs from 'node:fs';

const CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
const BASE = process.env.BASE || 'http://127.0.0.1:8791';
const OUT = process.env.OUT_DIR || '/workspace/work/korean-click-flow/captures-fsrs';
const BLOCK_FONTS = process.env.BLOCK_FONTS === '1';
fs.mkdirSync(OUT, { recursive: true });

const report = { base: BASE, blockFonts: BLOCK_FONTS, checks: {}, errors: [] };
const browser = await pw.chromium.launch({ args: ['--no-sandbox'], executablePath: CHROME });

async function ctxPage(viewport) {
  const ctx = await browser.newContext({ viewport, locale: 'ko-KR', timezoneId: 'Asia/Seoul', deviceScaleFactor: 2 });
  if (BLOCK_FONTS) {
    await ctx.route('**fonts.googleapis.com**', (r) => r.abort());
    await ctx.route('**fonts.gstatic.com**', (r) => r.abort());
  }
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 180)); });
  page.on('pageerror', (e) => errs.push('pageerror: ' + String(e).slice(0, 180)));
  const fonts = [];
  page.on('response', (r) => { if (r.url().includes('noto-script')) fonts.push({ url: r.url().split('/').pop(), status: r.status() }); });
  return { ctx, page, errs, fonts };
}

/* ── 1) 언어 드롭다운 ─────────────────────────────────────────── */
{
  const { ctx, page, errs, fonts } = await ctxPage({ width: 1280, height: 860 });
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForTimeout(2500);
  await page.locator('header button[aria-haspopup="listbox"]').first().click();
  await page.waitForTimeout(600);
  const metrics = await page.evaluate(async () => {
    const out = {};
    const wanted = ['हिन्दी', 'ไทย', 'العربية', 'မြန်မာ', '日本語'];
    document.querySelectorAll('[role="option"] button').forEach((btn) => {
      const native = btn.querySelector('span > span');
      if (!native) return;
      const text = native.textContent.trim();
      if (!wanted.includes(text)) return;
      const r = native.getBoundingClientRect();
      out[text] = { w: Math.round(r.width), h: Math.round(r.height), font: getComputedStyle(native).fontFamily.slice(0, 40) };
    });
    await document.fonts.ready;
    const loaded = {};
    for (const t of wanted) loaded[t] = document.fonts.check('16px "KCF Script"', t);
    return { sizes: out, fontLoaded: loaded };
  });
  report.checks.dropdown = metrics;
  report.checks.fontRequests = fonts;
  await page.screenshot({ path: OUT + '/01-dropdown-desktop.png', clip: { x: 620, y: 0, width: 660, height: 560 } });
  // 모바일 390px
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await page.locator('header button[aria-haspopup="listbox"]').first().click().catch(() => {});
  await page.waitForTimeout(400);
  await page.screenshot({ path: OUT + '/02-dropdown-mobile.png' });
  report.checks.dropdownErrors = errs.slice(0, 6);
  await ctx.close();
}

/* ── 2) 우하단 플로팅 버튼 첫 페인트 위치 ───────────────────────── */
{
  const { ctx, page, errs } = await ctxPage({ width: 390, height: 844 });
  await page.addInitScript(() => {
    window.__fab = [];
    const t0 = performance.now();
    const sample = () => {
      const rect = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
      };
      window.__fab.push({
        t: Math.round(performance.now() - t0),
        bug: rect('#bmn-bug-btn'),
        ai: rect('#ahw-fab'),
        chat: rect('button[aria-label="AI 상담봇 열기"]'),
        vars: getComputedStyle(document.documentElement).getPropertyValue('--ahw-bot-bottom').trim(),
      });
    };
    const iv = setInterval(sample, 50);
    setTimeout(() => clearInterval(iv), 3500);
  });
  await page.goto(BASE + '/', { waitUntil: 'commit', timeout: 90000 });
  await page.waitForTimeout(4200);
  const log = await page.evaluate(() => window.__fab || []);
  const overlaps = [];
  for (const s of log) {
    const items = [['bug', s.bug], ['ai', s.ai], ['chat', s.chat]].filter(([, r]) => r);
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const [na, a] = items[i];
        const [nb, b] = items[j];
        const ox = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
        const oy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
        if (ox > 0 && oy > 0) overlaps.push({ t: s.t, pair: `${na}~${nb}`, ox, oy });
      }
    }
  }
  report.checks.fab = { samples: log.length, overlaps, firstWithAll: log.find((s) => s.bug && s.ai && s.chat) || null, last: log[log.length - 1] };
  report.checks.fabErrors = errs.slice(0, 5);
  await page.screenshot({ path: OUT + '/03-fab-mobile.png' });
  await ctx.close();
}

/* ── 3) 오답노트 망각곡선(FSRS) ─────────────────────────────────── */
{
  const { ctx, page, errs } = await ctxPage({ width: 430, height: 950 });
  await page.addInitScript(() => {
    const items = [
      {
        id: 'fill_blank:오늘은날씨가___:추워요',
        gameType: 'fill_blank',
        gameName: '빈칸 채우기',
        prompt: '오늘은 날씨가 ___.',
        userAnswer: '춥기',
        correctAnswer: '추워요',
        explanation: '‘날씨가’ 뒤에는 형용사 활용형 ‘추워요’가 와요.',
        languageType: 'korean',
        options: ['추워요', '춥기', '추운', '춥고'],
        savedAt: new Date(Date.now() - 3 * 86400000).toISOString(),
      },
      {
        id: 'typing:안녕하세요:안녕하세요',
        gameType: 'typing',
        gameName: '타이핑 게임',
        prompt: '안녕하세요',
        userAnswer: '안녕하세오',
        correctAnswer: '안녕하세요',
        explanation: '‘안녕하세요’로 받침 없이 써요.',
        languageType: 'korean',
        options: [],
        savedAt: new Date().toISOString(),
      },
    ];
    localStorage.setItem('kcf.wrong_notebook.v1', JSON.stringify(items));
    localStorage.removeItem('kcf.fsrs.v1');
  });
  await page.goto(BASE + '/#/wrong-notebook', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForTimeout(1200);
  const bannerText = await page.locator('[data-testid="fsrs-due-banner"]').innerText().catch(() => '');
  report.checks.dueBanner = bannerText.replace(/\n+/g, ' | ');
  report.checks.dueBannerOk = /오늘 복습할 문제\s*2개/.test(bannerText.replace(/\n/g, ' '));
  const dueRows = await page.locator('.wan-item__due').allInnerTexts().catch(() => []);
  report.checks.rowDue = dueRows;
  await page.screenshot({ path: OUT + '/04-wrong-notebook-banner.png', fullPage: false });

  await page.locator('[data-testid="fsrs-start-review"]').click();
  await page.waitForTimeout(800);
  // 첫 문제 답 고르기(오답/정답 무관)
  const opt = page.locator('.wrong-review-shell button').filter({ hasText: /추워요|춥기|추운|춥고/ }).first();
  await opt.click().catch(() => {});
  await page.waitForTimeout(600);
  const ratingVisible = await page.locator('[data-testid="fsrs-rating-bar"]').isVisible().catch(() => false);
  const ratingText = await page.locator('[data-testid="fsrs-rating-bar"]').innerText().catch(() => '');
  report.checks.ratingBar = { visible: ratingVisible, text: ratingText.replace(/\n+/g, ' | ') };
  await page.screenshot({ path: OUT + '/05-fsrs-rating-bar.png' });
  if (ratingVisible) {
    await page.locator('[data-testid="fsrs-rate-good"]').click();
    await page.waitForTimeout(700);
  }
  const store = await page.evaluate(() => JSON.parse(localStorage.getItem('kcf.fsrs.v1') || 'null'));
  const card = store?.cards?.['fill_blank:오늘은날씨가___:추워요'];
  report.checks.cardAfterRating = card ? { reps: card.reps, due: card.due, state: card.state } : null;
  await page.screenshot({ path: OUT + '/06-fsrs-after-rating.png' });
  report.checks.fsrsErrors = errs.slice(0, 8);
  await ctx.close();
}

/* ── 4) 고득점 폭죽 ─────────────────────────────────────────────── */
{
  const { ctx, page, errs } = await ctxPage({ width: 430, height: 900 });
  await page.addInitScript(() => {
    // 이 기기에 이미 기록이 있는 상태로 만들고 최고점을 낮게 심는다 → 이번 판은 '기기 신기록'
    // 어떤 점수든 '기기 신기록'이 되도록 최고점을 -1 로 심어 축하 경로를 확정적으로 검증한다.
    localStorage.setItem('kcf.device_best.v1', JSON.stringify({ fill_blank: { bestScore: -1, bestAccuracy: 0, plays: 2 } }));
  });
  await page.goto(BASE + '/#/games/fill-blank/beginner', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForTimeout(1200);
  let answered = 0;
  for (let i = 0; i < 12; i += 1) {
    const buttons = page.locator('.game-stage button, .game-viewport-shell button').filter({ hasNotText: /나가기|신고|듣기|힌트|그만하기|목록/ });
    const n = await buttons.count();
    if (!n) break;
    await buttons.nth(0).click().catch(() => {});
    answered += 1;
    await page.waitForTimeout(700);
    const next = page.getByRole('button', { name: /다음 문제|결과 보기|결과보기/ }).first();
    if (await next.isVisible().catch(() => false)) {
      await next.click().catch(() => {});
      await page.waitForTimeout(500);
    }
    if (await page.locator('[data-testid="result-celebration"]').count()) break;
  }
  await page.waitForTimeout(1200);
  const canvasInfo = await page.evaluate(() => {
    const cs = [...document.querySelectorAll('canvas')];
    return cs.map((c) => ({ w: c.width, h: c.height, z: getComputedStyle(c).zIndex, pos: getComputedStyle(c).position }));
  });
  const chip = await page.locator('[data-testid="result-celebration"]').innerText().catch(() => '');
  report.checks.confetti = { answered, canvases: canvasInfo, chip: chip.replace(/\n+/g, ' | ') };
  await page.screenshot({ path: OUT + '/07-result-celebration.png' });
  report.checks.confettiErrors = errs.slice(0, 8);
  // 테스트가 남긴 기기 기록 정리
  await page.evaluate(() => { localStorage.removeItem('kcf.device_best.v1'); localStorage.removeItem('kcf.wrong_notebook.v1'); localStorage.removeItem('kcf.fsrs.v1'); });
  await ctx.close();
}

await browser.close();
fs.writeFileSync(OUT + '/report.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
