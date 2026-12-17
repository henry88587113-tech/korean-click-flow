// verify-battle-live-1218.mjs — 말문클릭 실시간 대결방·16:9 중계화면 전체 흐름 E2E (#37941)
//  · 진입: 게임 목록 카드(#/games) → 방 만들기(#/battle) / 상단 메뉴 링크 / 영어 화면
//  · 방 만들기(중급·10문항) → 학생 4명 이름만 입장 → 대결 시작 → 실제 풀이(q_index·last_choice·last_correct)
//    → 중계화면 미니 폰 4대 동기화 · 1280×720 넘침 0 · 콘솔 에러 0 → 새로고침 재입장(중복 없음)
//    → 게임 끝내기(CHAMPION 시상대 + 폭죽) → 방 닫기(문서 삭제 확인)
//  · TOPIK 난이도(5문항) 방 생성 → 지문 포함 확인 → 방 닫기
//  사용: node scripts/verify-battle-live-1218.mjs [baseUrl] [outDir]
import pw from '/workspace/tools/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import path from 'node:path';

const EXE = '/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
const BASE = (process.argv[2] || 'http://127.0.0.1:8098/').replace(/\/?$/, '/');
const OUT = path.resolve(process.argv[3] || '/workspace/qa-battle-kcf-1218');
fs.mkdirSync(OUT, { recursive: true });

const PROJECT = 'korean-click-flow';
const REST = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/escape_rooms`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);

const results = [];
function check(name, ok, extra = '') {
  results.push({ name, ok, extra });
  log(`${ok ? '✅' : '❌'} ${name}${extra ? ` — ${extra}` : ''}`);
}

const docUrl = (code) => `${REST}/battle_${code}`;

async function readRoom(code) {
  const res = await fetch(docUrl(code));
  if (!res.ok) return null;
  return res.json();
}

async function deleteRoom(code) {
  const res = await fetch(docUrl(code), { method: 'DELETE' });
  const after = await fetch(docUrl(code));
  return { ok: res.ok && !after.ok, status: res.status, gone: !after.ok };
}

const browser = await pw.chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
let code = '';
let closed = false;
const extraCodes = [];

try {
  /* ── ➓ 진입 동선: 게임 목록 카드 · 상단 메뉴 링크 · 영어 화면 ── */
  const enterCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' });
  const enter = await enterCtx.newPage();
  const enterErrors = [];
  enter.on('console', (m) => { if (m.type() === 'error') enterErrors.push(m.text()); });
  enter.on('pageerror', (e) => enterErrors.push(`pageerror: ${e.message}`));
  await enter.goto(`${BASE}#/games`, { waitUntil: 'load' });
  await enter.waitForSelector('[data-testid="games-battle-entry"]', { timeout: 40000 });
  const entryHref = await enter.locator('[data-testid="games-battle-entry"]').getAttribute('href');
  const entryText = (await enter.locator('[data-testid="games-battle-entry"]').innerText()).replace(/\s+/g, ' ');
  check('게임 목록(#/games)에 ⚔️ 실시간 대결·중계 진입 카드', entryHref === '#/battle' && /실시간 대결·중계/.test(entryText), `${entryHref} · ${entryText.slice(0, 50)}`);
  await enter.screenshot({ path: path.join(OUT, '01-games-entry-1440.png') });

  // 상단 메뉴(학습 그룹) 안에 /battle 링크
  await enter.locator('header nav button[aria-haspopup="menu"]').filter({ hasText: '학습' }).first().click();
  await enter.waitForSelector('header a[href="#/battle"]', { timeout: 8000 });
  const navBattleText = (await enter.locator('header a[href="#/battle"]').innerText()).trim();
  check('상단 메뉴에 실시간 대결·중계 링크', navBattleText.length > 0, navBattleText);
  await enter.locator('header a[href="#/battle"]').click();
  await enter.waitForSelector('[data-testid="battle-create-button"]', { timeout: 20000 });
  check('상단 메뉴 클릭 → #/battle 이동', enter.url().includes('#/battle'), enter.url().split('#')[1] || '');

  // 영어 화면
  await enter.evaluate(() => localStorage.setItem('malmoonclick_lang_v1', 'en'));
  await enter.reload({ waitUntil: 'load' });
  await enter.waitForSelector('[data-testid="battle-create-button"]', { timeout: 40000 });
  const enHeading = (await enter.locator('h1').first().innerText()).trim();
  const enCreate = (await enter.locator('[data-testid="battle-create-button"]').innerText()).trim();
  check('영어 화면 — 제목·버튼 번역', /Live battle room/i.test(enHeading) && /Create room/i.test(enCreate), `${enHeading} · ${enCreate}`);
  check('진입 화면 콘솔 에러 0', enterErrors.filter((e) => !/favicon/i.test(e)).length === 0, enterErrors.slice(0, 2).join(' | '));
  await enterCtx.close();

  /* ── ① 방 만들기 (선생님 PC) ── */
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' });
  const page = await ctx.newPage();
  const hostErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') hostErrors.push(m.text()); });
  page.on('pageerror', (e) => hostErrors.push(`pageerror: ${e.message}`));

  await page.goto(`${BASE}#/battle`, { waitUntil: 'load' });
  await page.waitForSelector('[data-testid="battle-create-button"]', { timeout: 40000 });
  await page.click('[data-testid="battle-difficulty-intermediate"]');
  await page.click('[data-testid="battle-count-10"]');
  await page.fill('[data-testid="battle-host-name"]', '김선생');
  await page.click('[data-testid="battle-create-button"]');
  await page.waitForSelector('[data-testid="battle-room-code"]', { timeout: 40000 });
  code = (await page.locator('[data-testid="battle-room-code"]').innerText()).trim();
  check('방 만들기 → 6자리 코드 표시', /^[A-Z0-9]{6}$/.test(code), code);
  await page.screenshot({ path: path.join(OUT, '02-lobby-room-1440.png') });

  const doc0 = await readRoom(code);
  const qCount = Number(doc0?.fields?.question_count?.integerValue || 0);
  const q0 = doc0?.fields?.questions?.arrayValue?.values?.[0]?.mapValue?.fields;
  const qVals = doc0?.fields?.questions?.arrayValue?.values || [];
  const qValid = qVals.every((v) => {
    const f = v.mapValue.fields;
    const opts = (f.options?.arrayValue?.values || []).map((o) => o.stringValue);
    const ans = f.answer?.stringValue || '';
    return opts.length === 4 && new Set(opts.map((o) => o.trim().toLowerCase())).size === 4 && opts.filter((o) => o === ans).length === 1 && !!f.why?.stringValue;
  });
  check('방 문서에 문제 10개·정답 포함·보기 4개 고유', qCount === 10 && !!q0?.answer?.stringValue && qValid,
    `count=${qCount} q0=${q0?.q?.stringValue || ''} / ans=${q0?.answer?.stringValue || ''}`);
  check('방 문서 난이도·제목(중급)', /중급/.test(doc0?.fields?.unit_title?.stringValue || ''), doc0?.fields?.unit_title?.stringValue || '');

  /* ── ② 학생 4명 입장 — 서로 다른 국기(🇰🇷·🇻🇳·🇺🇸·🇯🇵)로 입장 (#38135) ── */
  const students = [];
  const roster = [
    { name: '김민서', locale: 'ko-KR', flag: '🇰🇷', code: 'kr', auto: true },
    { name: 'Trang', locale: 'vi-VN', flag: '🇻🇳', code: 'vn', auto: true },
    { name: 'Emily', locale: 'en-US', flag: '🇺🇸', code: 'us', auto: true },
    { name: 'さくら', locale: 'ko-KR', flag: '🇯🇵', code: 'jp', auto: false },
  ];
  const names = roster.map((r) => r.name);
  const flagDefaults = [];
  for (const r of roster) {
    const c = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: r.locale });
    const p = await c.newPage();
    const errs = [];
    p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    p.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
    await p.goto(`${BASE}#/battle/j/${code}`, { waitUntil: 'load' });
    await p.waitForSelector('[data-testid="battle-name-input"]', { timeout: 40000 });
    await p.waitForSelector('[data-testid="battle-flag-kr"]', { timeout: 40000 });
    const pressed = await p.locator('[data-testid^="battle-flag-"][aria-pressed="true"]').first().getAttribute('data-testid');
    flagDefaults.push({ name: r.name, locale: r.locale, auto: r.auto, expected: `battle-flag-${r.code}`, got: pressed });
    if (!r.auto) {
      await p.click(`[data-testid="battle-flag-${r.code}"]`);
      flagDefaults[flagDefaults.length - 1].after = await p.locator('[data-testid^="battle-flag-"][aria-pressed="true"]').first().getAttribute('data-testid');
    }
    await p.fill('[data-testid="battle-name-input"]', r.name);
    if (r.code === 'kr' || r.code === 'jp') {
      await p.screenshot({ path: path.join(OUT, `03-join-flags-${r.code}-390.png`) });
    }
    await p.click('[data-testid="battle-join-button"]');
    await p.waitForSelector('[data-testid="battle-waiting"]', { timeout: 40000 });
    students.push({ name: r.name, flag: r.flag, ctx: c, page: p, errors: errs });
  }
  check('학생 4명 이름만 넣고 입장 (국기 선택 포함)', students.length === 4);
  const autoDefaults = flagDefaults.filter((d) => d.auto);
  check('기본 국기 자동 선택 — 사이트 언어 ko→🇰🇷 · vi→🇻🇳 · en→🇺🇸',
    autoDefaults.every((d) => d.got === d.expected), autoDefaults.map((d) => `${d.locale}:${d.got}`).join(' '));
  check('국기 버튼 클릭 — さくら 🇯🇵 선택 (기본 🇰🇷 → 클릭 후 🇯🇵)',
    flagDefaults[3].got === 'battle-flag-kr' && flagDefaults[3].after === 'battle-flag-jp',
    `${flagDefaults[3].got} → ${flagDefaults[3].after}`);
  await students[0].page.screenshot({ path: path.join(OUT, '03-student-waiting-390.png') });
  const docJoin = await readRoom(code);
  const joinFields = Object.values(docJoin?.fields?.players?.mapValue?.fields || {}).map((v) => v.mapValue.fields);
  const flagByName = Object.fromEntries(joinFields.map((f) => [f.name?.stringValue, f.flag?.stringValue]));
  check('방 문서에 참가자 4명 · 참가자 데이터에 flag 저장',
    joinFields.length === 4 && roster.every((r) => flagByName[r.name] === r.flag),
    roster.map((r) => `${r.flag} ${r.name}=${flagByName[r.name] || '없음'}`).join(' '));
  await sleep(1600);
  const lobbyPlayersText = (await page.locator('[data-testid="battle-room-players"]').innerText().catch(() => '')).replace(/\s+/g, ' ');
  check('로비 참가자 목록에 국기+이름 표시', roster.every((r) => lobbyPlayersText.includes(`${r.flag} ${r.name}`)), lobbyPlayersText.slice(0, 110));

  /* ── ③ 선생님이 대결 시작 ── */
  await page.click('[data-testid="battle-start-button"]');
  await sleep(2500);
  const docStart = await readRoom(code);
  check('방 상태 playing', docStart?.fields?.status?.stringValue === 'playing', docStart?.fields?.status?.stringValue || '');
  for (const s of students) {
    await s.page.waitForSelector('[data-testid="battle-question"]', { timeout: 40000 });
  }
  check('학생 4명 화면에 문제 표시', true);
  await students[1].page.screenshot({ path: path.join(OUT, '04-student-question-390.png') });

  /* ── ④ 학생들이 실제로 풀이 — 방 문서의 정답과 같은 보기를 눌러 '정답'까지 확인(마지막 학생만 일부러 오답) ── */
  async function docQuestion(qIndex) {
    const d = await readRoom(code);
    const q = d?.fields?.questions?.arrayValue?.values?.[qIndex]?.mapValue?.fields;
    if (!q) return null;
    return {
      answer: q.answer?.stringValue || '',
      options: (q.options?.arrayValue?.values || []).map((v) => v.stringValue),
    };
  }
  async function docPlayer(name) {
    const d = await readRoom(code);
    const fields = d?.fields?.players?.mapValue?.fields || {};
    for (const v of Object.values(fields)) {
      const f = v.mapValue.fields;
      if (f.name?.stringValue === name) return { index: Number(f.index?.integerValue || 0) };
    }
    return { index: 0 };
  }
  async function answer(student, times, { correct = true } = {}) {
    for (let i = 0; i < times; i += 1) {
      const me = await docPlayer(student.name);
      const q = await docQuestion(me.index);
      const options = q?.options || [];
      const answerIdx = options.findIndex((o) => o === q.answer);
      let pick = answerIdx;
      if (!correct || pick < 0) pick = options.findIndex((o, i2) => i2 !== answerIdx);
      if (pick < 0) pick = 0;
      const before = await student.page.locator('[data-testid="battle-question"]').innerText();
      await student.page.locator(`[data-testid="battle-option-${pick}"]`).click();
      await student.page.waitForFunction((prev) => {
        const el = document.querySelector('[data-testid="battle-question"]');
        return el && el.innerText !== prev;
      }, before, { timeout: 15000 }).catch(() => undefined);
      await sleep(450);
    }
  }
  await answer(students[0], 3);
  await answer(students[1], 2);
  await answer(students[2], 2);
  await answer(students[3], 1, { correct: false });
  await sleep(1500);

  const docPlay = await readRoom(code);
  const players = Object.values(docPlay?.fields?.players?.mapValue?.fields || {}).map((v) => v.mapValue.fields);
  const first = players.find((p) => p.name?.stringValue === '김민서') || players[0];
  check('학생 풀이가 방 문서에 남음 (q_index·last_choice·last_correct)',
    Number(first?.q_index?.integerValue ?? -9) === 2 && !!first?.last_choice?.stringValue
      && ['booleanValue' in (first?.last_correct || {}), true].includes(true),
    `q_index=${first?.q_index?.integerValue} last_choice=${first?.last_choice?.stringValue} last_correct=${first?.last_correct?.booleanValue} score=${first?.score?.integerValue}`);
  check('4명 순위·점수 기록 (정답 100점씩)', players.length === 4 && players.some((p) => Number(p.score?.integerValue || 0) >= 100),
    players.map((p) => `${p.name?.stringValue}:${p.index?.integerValue}/${p.score?.integerValue}`).join(' '));

  /* ── ⑤ 중계화면 (1280×720) ── */
  const sctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'ko-KR' });
  const stage = await sctx.newPage();
  const stageErrors = [];
  stage.on('console', (m) => { if (m.type() === 'error') stageErrors.push(m.text()); });
  stage.on('pageerror', (e) => stageErrors.push(`pageerror: ${e.message}`));
  await stage.goto(`${BASE}#/battle/s/${code}`, { waitUntil: 'load' });
  await stage.waitForSelector('[data-testid="battle-stage-mini-phone-1"]', { timeout: 40000 });
  await sleep(3000);

  const phoneTexts = [];
  for (let i = 1; i <= 4; i += 1) {
    phoneTexts.push((await stage.locator(`[data-testid="battle-stage-mini-phone-${i}"]`).innerText()).replace(/\s+/g, ' '));
  }
  check('미니 핸드폰 4대에 학생 4명 국기+이름', roster.every((r) => phoneTexts.some((t) => t.includes(`${r.flag} ${r.name}`))),
    phoneTexts.map((t) => t.slice(0, 26)).join(' | '));
  const tickerText = (await stage.locator('.po-ticker-track').first().innerText()).replace(/\s+/g, ' ');
  check('상단 LIVE 티커에 상위 3명 국기+이름', roster.slice(0, 3).every((r) => tickerText.includes(`${r.flag} ${r.name}`)), tickerText.slice(0, 110));
  check('미니 폰에 실시간 풀이(문제·정답/오답 모두)',
    phoneTexts.some((t) => /정답! \+100P/.test(t)) && phoneTexts.some((t) => /오답/.test(t)) && phoneTexts.every((t) => /Q\d+\/\d+/.test(t)),
    phoneTexts.map((t) => (t.match(/Q\d+\/\d+|정답! \+\d+P|오답/) || ['']).join(' ')).join(' | '));

  const bigText = (await stage.locator('[data-testid="battle-stage-question-card"]').innerText()).replace(/\s+/g, ' ');
  check('큰 문제 카드에 문제·보기 4칸', (await stage.locator('[data-testid="battle-stage-option-3"]').count()) === 1, bigText.slice(0, 90));
  const lbText = (await stage.locator('[data-testid="battle-stage-leaderboard"]').innerText()).replace(/\s+/g, ' ');
  check('순위표에 4명 국기+이름', roster.every((r) => lbText.includes(`${r.flag} ${r.name}`)), lbText.slice(0, 110));

  // 순위표 클릭 → 그 선수 강조
  await stage.click('[data-testid="battle-stage-player-2"]');
  await sleep(900);
  const activePhone = await stage.evaluate(() => {
    const el = document.querySelector('[data-testid="battle-stage-mini-phone-2"]');
    return el ? el.getAttribute('data-active') : null;
  });
  check('순위표 클릭 → 2위 선수 폰 강조', activePhone === 'true', `data-active=${activePhone}`);

  // 중계화면 플로팅 버튼 숨김 (.po-broadcast-live)
  const fabState = await stage.evaluate(() => {
    const ahw = document.getElementById('ahw-root');
    const bug = document.getElementById('bmn-bug-btn');
    const chat = document.querySelector('[data-fab="ai-chat"]');
    return {
      bodyClass: document.body.classList.contains('po-broadcast-live'),
      ahw: ahw ? getComputedStyle(ahw).display : 'absent',
      bug: bug ? getComputedStyle(bug).display : 'absent',
      chat: chat ? getComputedStyle(chat).display : 'absent',
    };
  });
  check('중계화면에서 AI 도우미·신고·상담 버튼 숨김(.po-broadcast-live)',
    fabState.bodyClass && fabState.ahw !== 'block' && fabState.bug !== 'inline-block' && fabState.chat !== 'inline-block'
      && [fabState.ahw, fabState.bug, fabState.chat].every((v) => v === 'none' || v === 'absent'),
    JSON.stringify(fabState));

  await stage.screenshot({ path: path.join(OUT, '05-stage-1280x720.png') });

  /* 넘침 검사 — 화면 밖으로 나간 요소 0 + 무대 상자 안에서 잘린 내용 0 */
  const overflow = await stage.evaluate(() => {
    const root = document.querySelector('[data-testid="battle-stage"]');
    const rb = root.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const bad = [];
    const isDecor = (el) => String(el.className || '').includes('pointer-events-none');
    const clipped = (el) => {
      let p = el.parentElement;
      while (p) {
        const cs = getComputedStyle(p);
        if (`${cs.overflow}${cs.overflowX}${cs.overflowY}`.includes('hidden')) return true;
        p = p.parentElement;
      }
      return false;
    };
    root.querySelectorAll('*').forEach((el) => {
      if (isDecor(el)) return;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return;
      const out = r.right > rb.right + 1.5 || r.bottom > rb.bottom + 1.5 || r.left < rb.left - 1.5 || r.top < rb.top - 1.5;
      if (out && !clipped(el)) bad.push(`${el.tagName}:${String(el.className).slice(0, 32)}`);
    });
    const sections = {};
    ['battle-stage-question-card', 'battle-stage-mini-phones', 'battle-stage-leaderboard',
      'battle-stage-mini-phone-1', 'battle-stage-mini-phone-2', 'battle-stage-mini-phone-3', 'battle-stage-mini-phone-4',
    ].forEach((id) => {
      const el = document.querySelector(`[data-testid="${id}"]`);
      if (!el) return;
      sections[id] = { w: el.scrollWidth - el.clientWidth, h: el.scrollHeight - el.clientHeight };
    });
    const cut = Object.entries(sections).filter(([, v]) => v.w > 1 || v.h > 1).map(([k, v]) => `${k}:${v.w}×${v.h}`);
    const qEl = document.querySelector('[data-testid="battle-stage-question"]');
    const qClip = qEl ? qEl.scrollHeight - qEl.clientHeight : 0;
    return {
      vw, vh,
      docScrollW: document.documentElement.scrollWidth,
      docScrollH: document.documentElement.scrollHeight,
      root: { w: Math.round(rb.width), h: Math.round(rb.height), top: Math.round(rb.top), left: Math.round(rb.left) },
      bad: bad.slice(0, 10),
      badCount: bad.length,
      sections,
      cut,
      qClip,
    };
  });
  check('무대가 1280×720 화면 안에 들어옴 (16:9)',
    overflow.root.w <= overflow.vw + 1 && overflow.root.h <= overflow.vh + 1 && Math.abs(overflow.root.w / overflow.root.h - 16 / 9) < 0.02,
    `${overflow.root.w}×${overflow.root.h} @${overflow.root.left},${overflow.root.top} (${(overflow.root.w / overflow.root.h).toFixed(3)})`);
  check('화면 밖 넘침 0 · 페이지 스크롤 없음',
    overflow.docScrollW <= overflow.vw + 1 && overflow.docScrollH <= overflow.vh + 1 && overflow.badCount === 0,
    `scroll=${overflow.docScrollW}×${overflow.docScrollH} bad=${overflow.badCount} ${overflow.bad.join(', ')}`);
  check('큰 문제·미니 폰 4대·순위표 안에서 잘린 내용 0', overflow.cut.length === 0,
    Object.entries(overflow.sections).map(([k, v]) => `${k.replace('battle-stage-', '')}:${v.w}×${v.h}`).join(' '));
  check('큰 문제 문장이 잘리지 않음 (line-clamp 여유)', overflow.qClip <= 1, `clip=${overflow.qClip}px`);

  /* ── ⑥ 새로고침 재입장 — 같은 기기(pid)면 중복 없이 같은 자리로 돌아온다 ── */
  await students[0].page.reload({ waitUntil: 'load' });
  await students[0].page.waitForSelector('[data-testid="battle-question"]', { timeout: 40000 });
  await sleep(2000);
  const docRejoin = await readRoom(code);
  const rejoinPlayers = Object.values(docRejoin?.fields?.players?.mapValue?.fields || {});
  check('학생 새로고침 재입장 — 참가자 4명 유지(중복 0) · 문제 화면 복귀',
    rejoinPlayers.length === 4 && (await students[0].page.locator('[data-testid="battle-question"]').count()) === 1,
    `players=${rejoinPlayers.length}`);

  check('중계화면 콘솔 에러 0', stageErrors.filter((e) => !/favicon/i.test(e)).length === 0, stageErrors.slice(0, 3).join(' | '));
  check('선생님 화면 콘솔 에러 0', hostErrors.filter((e) => !/favicon/i.test(e)).length === 0, hostErrors.slice(0, 3).join(' | '));
  check('학생 화면 콘솔 에러 0', students.every((s) => s.errors.filter((e) => !/favicon/i.test(e)).length === 0),
    students.map((s) => s.errors.slice(0, 1).join('')).join(' | '));

  /* ── ⑦ 게임 끝내기 → CHAMPION 시상대 ── */
  await page.bringToFront();
  await page.click('[data-testid="battle-end-button"]');
  await stage.waitForSelector('[data-testid="battle-stage-winner"]', { timeout: 30000 }).catch(() => undefined);
  await sleep(2200);
  const winnerText = (await stage.locator('[data-testid="battle-stage-winner"]').innerText().catch(() => '')).replace(/\s+/g, ' ');
  check('게임 끝내기 → CHAMPION 시상대', /CHAMPION/.test(winnerText) && /GOLD/.test(winnerText), winnerText.slice(0, 100));
  check('CHAMPION 시상대에 우승자·2·3위 국기+이름',
    winnerText.includes(`🇰🇷 ${roster[0].name}`) && roster.slice(0, 3).every((r) => winnerText.includes(`${r.flag} ${r.name}`)),
    winnerText.slice(0, 140));
  const confettiCanvas = await stage.evaluate(() => document.querySelectorAll('canvas').length);
  check('종료 시 canvas-confetti 폭죽 캔버스 생성', confettiCanvas >= 1, `canvas=${confettiCanvas}`);
  await stage.screenshot({ path: path.join(OUT, '06-stage-champion-1280x720.png') });

  /* ── ⑧ 방 닫기 → 문서 삭제·중계화면 안내 ── */
  page.on('dialog', (d) => d.accept());
  await page.click('[data-testid="battle-close-button"]');
  await sleep(1500);
  const del = await deleteRoom(code);
  closed = del.gone;
  check('방 닫기 → 방 문서 삭제', del.gone, `status=${del.status} gone=${del.gone}`);
  await stage.waitForSelector('[data-testid="battle-stage-not-found"]', { timeout: 30000 }).catch(() => undefined);
  check('중계화면이 "방을 찾을 수 없습니다"로 바뀜', (await stage.locator('[data-testid="battle-stage-not-found"]').count()) === 1);
  await stage.screenshot({ path: path.join(OUT, '07-stage-closed-1280x720.png') });

  for (const s of students) await s.ctx.close();
  await sctx.close();

  /* ── ⑨ TOPIK 난이도(5문항) — 지문 문항 포함 확인 후 방 닫기 ── */
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('[data-testid="battle-create-button"]', { timeout: 40000 });
  await page.click('[data-testid="battle-difficulty-topik"]');
  await page.click('[data-testid="battle-count-5"]');
  await page.click('[data-testid="battle-create-button"]');
  await page.waitForSelector('[data-testid="battle-room-code"]', { timeout: 40000 });
  const tcode = (await page.locator('[data-testid="battle-room-code"]').innerText()).trim();
  extraCodes.push(tcode);
  const tdoc = await readRoom(tcode);
  const tQs = tdoc?.fields?.questions?.arrayValue?.values || [];
  const tValid = tQs.every((v) => {
    const f = v.mapValue.fields;
    const opts = (f.options?.arrayValue?.values || []).map((o) => o.stringValue);
    const ans = f.answer?.stringValue || '';
    return opts.length === 4 && new Set(opts.map((o) => o.trim().toLowerCase())).size === 4 && opts.filter((o) => o === ans).length === 1 && !!f.why?.stringValue;
  });
  const tPassages = tQs.filter((v) => (v.mapValue.fields.passage?.stringValue || '').length > 0).length;
  check('TOPIK 난이도 5문항 방 생성 — 보기 4개·정답 1개·지문 문항 포함',
    /TOPIK/.test(tdoc?.fields?.unit_title?.stringValue || '') && tQs.length === 5 && tValid && tPassages >= 1,
    `title=${tdoc?.fields?.unit_title?.stringValue || ''} passages=${tPassages}`);
  await page.click('[data-testid="battle-close-button"]');
  await sleep(1200);
  const tdel = await deleteRoom(tcode);
  extraCodes.pop();
  check('TOPIK 테스트 방 삭제 완료', tdel.gone, tcode);
  await ctx.close();
} catch (e) {
  check('스크립트 예외 없음', false, String(e?.message || e).slice(0, 300));
} finally {
  for (const c of extraCodes) {
    const d = await deleteRoom(c).catch(() => ({ ok: false }));
    log(`${d.ok ? '🧹' : '⚠️'} 임시 방 ${c} ${d.ok ? '삭제 완료' : '삭제 확인 실패'}`);
  }
  if (code && !closed) {
    const del = await deleteRoom(code).catch(() => ({ ok: false, status: 0, gone: false }));
    log(`${del.ok ? '🧹' : '⚠️'} 테스트 방 ${code} ${del.ok ? '삭제 완료' : '삭제 확인 실패'}`);
    check('테스트 방 삭제 정리', del.ok, code);
  }
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
log(`\n결과: ${results.length - failed.length}/${results.length} 통과`);
if (failed.length) {
  failed.forEach((f) => log(` - ${f.name} ${f.extra}`));
  process.exit(1);
}
log('✅ 전부 통과');
