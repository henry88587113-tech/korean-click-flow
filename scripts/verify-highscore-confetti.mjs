import pw from '/workspace/tools/node_modules/playwright/index.js';
const CHROME = '/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
const BASE = process.env.BASE || 'https://henry88587113-tech.github.io/korean-click-flow';
const OUT = process.env.OUT_DIR || '/workspace/work/korean-click-flow/captures-fsrs-live';
const b = await pw.chromium.launch({ args: ['--no-sandbox'], executablePath: CHROME });
const ctx = await b.newContext({ viewport: { width: 430, height: 900 }, locale: 'ko-KR', deviceScaleFactor: 2 });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 140)); });

// 첫 판이 아닌 상태 + 넘을 수 없는 최고점 → '기기 신기록'이 아니라 '정답률 90% 돌파' 축하 경로만 타는지 확인
await p.addInitScript(() => {
  localStorage.setItem('kcf.device_best.v1', JSON.stringify({ typing: { bestScore: 5000, bestAccuracy: 100, plays: 2 } }));
});
await p.goto(BASE + '/#/games/typing/beginner', { waitUntil: 'domcontentloaded', timeout: 90000 });
await p.waitForTimeout(2500);
await p.getByRole('button', { name: '게임 시작' }).click();
await p.waitForTimeout(2000);

const input = p.locator('input[placeholder="여기에 문장을 입력하세요."]').first();
let answered = 0;
let lastPrompt = '';
for (let i = 0; i < 12; i += 1) {
  // 새 문제가 화면에 그려질 때까지 기다린다(이전 문제 문장을 그대로 읽으면 오답이 된다).
  let prompt = '';
  for (let t = 0; t < 12; t += 1) {
    const now = await p.evaluate(() => {
      const txt = document.body.innerText;
      const m = txt.match(/아래 문장을 그대로 입력하세요\.\s*\n\s*([^\n]+)/);
      return m ? m[1].trim() : '';
    });
    if (now && now !== lastPrompt) { prompt = now; break; }
    await p.waitForTimeout(300);
  }
  if (!prompt) break;
  lastPrompt = prompt;
  if (!(await input.isVisible().catch(() => false))) break;
  await input.fill(prompt);
  await p.getByRole('button', { name: '제출' }).click().catch(() => {});
  answered += 1;
  await p.waitForTimeout(1100);
  const nxt = p.getByRole('button', { name: /다음 문제|결과 보기/ }).first();
  if (await nxt.isVisible().catch(() => false)) { await nxt.click().catch(() => {}); await p.waitForTimeout(1400); }
  if (await p.locator('[data-testid="result-celebration"]').count()) break;
  if (await p.getByText('게임 결과', { exact: false }).count()) break;
}
const env = await p.evaluate(() => ({ hidden: document.hidden, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches, canvasNow: document.querySelectorAll('canvas').length, bodyHasCanvas: document.body.innerHTML.includes('<canvas') }));
console.log('env', JSON.stringify(env));
let maxCanvas = 0;
for (let i = 0; i < 15; i += 1) {
  const n = await p.evaluate(() => document.querySelectorAll('canvas').length);
  if (n > maxCanvas) maxCanvas = n;
  await p.waitForTimeout(200);
}
const res = await p.evaluate(() => ({
  chip: (document.querySelector('[data-testid="result-celebration"]')?.innerText || '').replace(/\n+/g, ' | '),
  attr: document.querySelector('[data-testid="result-celebration"]')?.getAttribute('data-celebration') || null,
  canvases: [...document.querySelectorAll('canvas')].map((c) => ({ id: c.id, w: c.width, h: c.height, z: getComputedStyle(c).zIndex })),
  score: (document.body.innerText.match(/게임 결과\s*\n\s*(\S+)/) || [])[1] || '',
  accuracy: (document.body.innerText.match(/정확도\s*\n?\s*(\d+)%/) || [])[1] || '',
  body: document.body.innerText.slice(0, 400).replace(/\n+/g, ' | '),
}));
await p.screenshot({ path: OUT + '/15-highscore-confetti.png' });
await p.evaluate(() => localStorage.removeItem('kcf.device_best.v1'));
console.log(JSON.stringify({ answered, maxCanvas, ...res, errors: errs.slice(0, 5) }, null, 1));
await b.close();
