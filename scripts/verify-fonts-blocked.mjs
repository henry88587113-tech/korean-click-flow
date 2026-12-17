import pw from '/workspace/tools/node_modules/playwright/index.js';
const CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
const BASE = process.env.BASE || 'https://henry88587113-tech.github.io/korean-click-flow';
const OUT = process.env.OUT_DIR || '/workspace/work/korean-click-flow/captures-fsrs-live';
const browser = await pw.chromium.launch({ args: ['--no-sandbox'], executablePath: CHROME });
const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 }, locale: 'ko-KR' });
// 검수 환경과 같은 조건: 구글 폰트 CDN 차단(자체 호스팅 글꼴만으로 그려지는지)
await ctx.route('**fonts.googleapis.com**', (r) => r.abort());
await ctx.route('**fonts.gstatic.com**', (r) => r.abort());
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));
await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 90000 });
await page.waitForTimeout(2500);
await page.locator('header button[aria-haspopup="listbox"]').first().click();
await page.waitForTimeout(500);
const res = await page.evaluate(async () => {
  await document.fonts.ready;
  const out = {};
  document.querySelectorAll('[role="option"] button').forEach((btn) => {
    const n = btn.querySelector('span > span');
    if (!n) return;
    const t = n.textContent.trim();
    if (!['हिन्दी', 'ไทย', 'العربية', 'မြန်မာ', '日本語'].includes(t)) return;
    out[t] = { w: Math.round(n.getBoundingClientRect().width), ok: document.fonts.check('16px "KCF Script"', t) };
  });
  return out;
});
await page.screenshot({ path: OUT + '/09-dropdown-no-google-fonts.png', clip: { x: 620, y: 0, width: 660, height: 560 } });
// 힌디어로 전환해 상단 버튼도 확인
await page.locator('[role="option"] button', { hasText: 'हिन्दी' }).click();
await page.waitForTimeout(800);
const trigger = await page.evaluate(() => {
  const b = document.querySelector('header button[aria-haspopup="listbox"]');
  return { text: b?.innerText.trim(), w: Math.round(b?.getBoundingClientRect().width || 0) };
});
await page.screenshot({ path: OUT + '/10-header-hindi.png', clip: { x: 620, y: 0, width: 660, height: 120 } });
console.log(JSON.stringify({ dropdown: res, trigger, errors: errs.slice(0, 4) }, null, 1));
await browser.close();
