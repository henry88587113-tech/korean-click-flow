import pw from '/workspace/tools/node_modules/playwright/index.js';
const CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
const BASE = process.env.BASE || 'http://127.0.0.1:8791';
const OUT = process.env.OUT_DIR || '/workspace/work/korean-click-flow/captures-fsrs';
const browser = await pw.chromium.launch({ args: ['--no-sandbox'], executablePath: CHROME });
const ctx = await browser.newContext({ viewport: { width: 430, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 150)));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 150)); });

// 혼자 방탈출 '탈출 완료' 저장을 심어 결과 화면으로 바로 진입한다(로컬 저장만, 서버 무관).
await page.addInitScript(() => {
  localStorage.setItem('malmun_escape_solo_v1', JSON.stringify({
    course: '입문', seed: 123456789, at: Date.now(), start_ms: Date.now() - 95000,
    elapsed_ms: 95000, px: 0, py: 0, open: [], doors: 0, correct: 3, wrong: 1, escaped_ms: 95000,
  }));
});
await page.goto(BASE + '/#/escape', { waitUntil: 'domcontentloaded', timeout: 90000 });
await page.waitForTimeout(3500);
const state = await page.evaluate(() => ({
  hasResult: !!document.querySelector('[data-testid="escape-result"]'),
  text: (document.querySelector('[data-testid="escape-result"]')?.innerText || '').slice(0, 80).replace(/\n+/g, ' | '),
  canvases: [...document.querySelectorAll('canvas')].map((c) => ({ w: c.width, h: c.height, z: getComputedStyle(c).zIndex })),
}));
await page.screenshot({ path: OUT + '/08-escape-confetti.png' });
await page.evaluate(() => localStorage.removeItem('malmun_escape_solo_v1'));
console.log(JSON.stringify({ ...state, errors: errs.slice(0, 5) }, null, 1));
await browser.close();
