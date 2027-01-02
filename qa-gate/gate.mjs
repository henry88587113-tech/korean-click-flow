/**
 * gate.mjs — 말문클릭(korean-click-flow) 배포 전 자동 차단기
 *
 *   node qaS/gate.mjs
 *   SEEDS=300 node qa-gate/gate.mjs
 *   SKIP_MAZE=1 node qa-gate/gate.mjs
 *
 * 하나라도 ERROR 면 exit 1 → GitHub Actions 가 푸시/배포를 막는다.
 */
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import {
  makeReporter, scanText, checkChoice, makeUniqueGuard, gateMazeCells, reportAndExit,
  checkOptionHygiene, checkLanguageMix,
} from './lib-gate.mjs';
import {
  KOREAN_ESCAPE_TYPING, KOREAN_ESCAPE_ORDER,
} from '../src/data/koreanEscapeMissions.js';
import { KOREAN_ESCAPE_QUESTIONS } from '../src/data/koreanEscapeQuestions.js';
import { isMissionCorrect, normalizeAnswer } from '../src/lib/escapeMissions.js';
import { ESCAPE_COURSES, buildEscapeLevel, verifyEscapeReachability, escapeCourse } from '../src/lib/escapeMaze.js';
import { TOPIK_LEVELS, TOPIK_QUESTIONS, TOPIK_TYPES } from '../src/data/koreanTopikQuestions.js';
import { buildTopikRound } from '../src/lib/topikGameUtils.js';
import { toFillBlankReveal, toPublicFillBlankQuestion } from '../src/lib/fillBlankBuild.js';

const SEEDS = Number(process.env.SEEDS || 120);
const r = makeReporter('말문클릭');
const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const LEVELS = ['초급', '중급', '고급'];

console.log('== 1) 방탈출 4지선다 문제은행');
const gq = makeUniqueGuard(r, '방탈출', { promptWarn: true });
for (const q of KOREAN_ESCAPE_QUESTIONS) {
  const where = `방탈출 ${q.id}`;
  gq.id(q.id, where);
  gq.prompt(q.q, where);
  if (!LEVELS.includes(q.level)) r.fail(where, `레벨 이상: ${q.level}`);
  checkChoice(r, { where, prompt: q.q, options: q.options, answer: q.answer });
  if (!q.why) r.fail(where, '해설(why) 없음');
  else scanText(r, `${where} 해설`, q.why);
  if (q.cat) scanText(r, `${where} 영역`, String(q.cat));
}
console.log(`   ${KOREAN_ESCAPE_QUESTIONS.length}문항`);

console.log('== 2) 방탈출 미션(타이핑·문장 나열)');
const gm = makeUniqueGuard(r, '미션');
for (const q of KOREAN_ESCAPE_TYPING) {
  const where = `타이핑 ${q.id}`;
  gm.id(q.id, where);
  gm.prompt(q.prompt, where);
  if (!LEVELS.includes(q.level)) r.fail(where, `레벨 이상: ${q.level}`);
  scanText(r, `${where} 문제`, q.prompt);
  if (!q.answer || !norm(q.answer)) r.fail(where, '정답 누락');
  else {
    scanText(r, `${where} 정답`, q.answer);
    // 말문클릭은 '한국어를 배우는' 사이트 — 정답은 한국어여야 한다.
    if (!/[가-힣]/.test(q.answer)) r.fail(where, `한국어 정답이 아님: ${q.answer}`);
    if (!isMissionCorrect(q, q.answer)) r.fail(where, '채점기가 정답을 틀렸다고 판정');
    if (isMissionCorrect(q, `${q.answer}x`)) r.fail(where, '오답이 통과됨');
  }
  if (!q.why) r.fail(where, '해설(why) 없음');
  const hint = /(\d+)글자/.exec(q.hint || '');
  if (hint) {
    const letters = String(q.answer || '').replace(/[^A-Za-z가-힣]/g, '').length;
    if (Number(hint[1]) !== letters) r.fail(where, `힌트 글자 수 불일치(힌트 ${hint[1]} ≠ 실제 ${letters})`);
  }
}
for (const q of KOREAN_ESCAPE_ORDER) {
  const where = `나열 ${q.id}`;
  gm.id(q.id, where);
  gm.prompt(q.prompt, where);
  if (!LEVELS.includes(q.level)) r.fail(where, `레벨 이상: ${q.level}`);
  scanText(r, `${where} 문제`, q.prompt);
  const tokens = Array.isArray(q.tokens) ? q.tokens : [];
  if (tokens.length < 3) r.fail(where, `칩 3개 미만(${tokens.length})`);
  if (tokens.some((t) => !norm(t))) r.fail(where, '빈 칩');
  if (normalizeAnswer(tokens.join(' ')) !== normalizeAnswer(q.answer)) {
    r.fail(where, `칩을 이어 붙인 문장이 정답과 다름: "${tokens.join(' ')}" ≠ "${q.answer}"`);
  }
  if (!isMissionCorrect(q, tokens)) r.fail(where, '채점기가 정답 순서를 틀렸다고 판정');
  if (tokens.length > 2 && isMissionCorrect(q, [...tokens].reverse())) r.fail(where, '뒤집어도 정답 처리됨');
  if (!q.why) r.fail(where, '해설(why) 없음');
}
console.log(`   타이핑 ${KOREAN_ESCAPE_TYPING.length} · 나열 ${KOREAN_ESCAPE_ORDER.length}`);

console.log('== 3) 게임 문제은행(banks.json) 전수');
const banks = JSON.parse(fs.readFileSync(new URL('../src/api/content/banks.json', import.meta.url), 'utf8'));
const walkBank = (node, path) => {
  if (node == null) return;
  if (Array.isArray(node)) return node.forEach((v, i) => walkBank(v, `${path}[${i}]`));
  if (typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) walkBank(v, `${path}.${k}`);
    return;
  }
  scanText(r, path.replace(/^\$\./, '은행 '), String(node));
};
// 코드·정답 대조가 필요한 구조만 따로 검사하고, 나머지는 표기 전수 검사
for (const [level, list] of Object.entries(banks.sentences || {})) {
  const seen = new Set();
  list.forEach((row, i) => {
    const where = `문장 ${level}[${i}] ${row.code || ''}`;
    if (!row.sentence || !row.meaning || !row.key) r.fail(where, '문장/뜻/핵심어 누락');
    if (!Array.isArray(row.wrongs) || row.wrongs.length < 3) r.fail(where, '오답 보기 3개 미만');
    if ((row.wrongs || []).some((w) => norm(w) === norm(row.key))) r.fail(where, '오답 보기에 정답이 섞임');
    if (new Set((row.wrongs || []).map(norm)).size !== (row.wrongs || []).length) r.fail(where, '오답 보기 중복');
    if (seen.has(row.code)) r.fail(where, `code 중복: ${row.code}`);
    seen.add(row.code);
  });
}
for (const [level, list] of Object.entries(banks.puzzles || {})) {
  const seen = new Set();
  list.forEach((row, i) => {
    const where = `퍼즐 ${level}[${i}]`;
    if (!row.answer) r.fail(where, '정답 누락');
    if (!row.clue) r.fail(where, '힌트(clue) 누락');
    const key = norm(row.answer);
    if (seen.has(key)) r.fail(where, `정답 중복: ${row.answer}`);
    seen.add(key);
  });
}
for (const [level, list] of Object.entries(banks.orderParts || {})) {
  const seen = new Set();
  list.forEach((row, i) => {
    const where = `순서 ${level}[${i}]`;
    if (!Array.isArray(row.parts) || row.parts.length < 3) r.fail(where, '칩 3개 미만');
    else if (norm(row.parts.join(' ')) !== norm(row.answer)) {
      r.fail(where, `칩을 이어 붙인 문장이 정답과 다름: "${row.parts.join(' ')}" ≠ "${row.answer}"`);
    }
    if (!row.answer) r.fail(where, '정답 누락');
    const key = norm(row.answer);
    if (seen.has(key)) r.fail(where, `정답 문장 중복: ${row.answer}`);
    seen.add(key);
  });
}
walkBank(banks, '$');
console.log('   banks.json 표기 전수 검사 완료');

console.log('== 4) 방탈출 카드 구성(코스별 30판)');
for (const course of ESCAPE_COURSES) {
  for (let i = 0; i < 30; i += 1) {
    const seed = Math.floor(Math.random() * 1e9);
    let level;
    try {
      level = buildEscapeLevel(course.id, seed);
    } catch (e) {
      r.fail(`구성 ${course.id}`, `미로 생성 실패: ${e.message}`);
      break;
    }
    if (level.doors.length !== escapeCourse(course.id).doors) {
      r.fail(`구성 ${course.id}`, `문 ${level.doors.length} ≠ ${escapeCourse(course.id).doors}`);
    }
  }
}

console.log('== 4-b) 방탈출 공부/대회 오답 분리 — 대회 재도전은 다른 새 문제 · 오답은 오답노트로');
{
  // 2026-12-18 주은 양 피드백 · 성헌님 확정(#40086)
  const qz = await import('../src/lib/escapeQuiz.js');
  let checked = 0;
  for (const course of ESCAPE_COURSES) {
    const deck = qz.buildEscapeDeck(course.id, 123456 + course.id.length);
    const used = new Set();
    for (let i = 0; i < 20; i += 1) {
      const q = qz.drawEscapeQuestion(deck, used);
      const again = qz.drawEscapeQuestion(deck, used);
      if (!q || !again) { r.fail(`대회 새 문제 ${course.id}`, '문제를 뽑지 못함'); break; }
      if (again.id === q.id) r.fail(`대회 새 문제 ${course.id}`, `방금 틀린 문제가 다시 나옴(${q.id})`);
      if (!Array.isArray(again.options) || again.options.length < 2 || !again.options.includes(again.answer)) {
        r.fail(`대회 새 문제 ${course.id}`, `보기 구성 이상(${again.id})`);
      }
      checked += 1;
    }
    for (const type of ['typing', 'order']) {
      const usedT = new Set();
      const a = qz.drawMissionQuestion(course.id, type, usedT);
      const b = qz.drawMissionQuestion(course.id, type, usedT);
      if (!a || !b) { r.fail(`대회 새 문제 ${course.id} ${type}`, '문제를 뽑지 못함'); continue; }
      if (a.id === b.id) r.fail(`대회 새 문제 ${course.id} ${type}`, `방금 쓴 문제가 다시 나옴(${a.id})`);
      for (const m of [a, b]) {
        if (!m.answer || !isMissionCorrect(m, m.answer)) r.fail(`대회 새 문제 ${course.id} ${type}`, `정답 채점 실패(${m.id})`);
        if (!m.why) r.fail(`대회 새 문제 ${course.id} ${type}`, `해설 없음(${m.id})`);
      }
      checked += 1;
    }
  }
  console.log(`   ${checked}회 검사 — 같은 문제 재출제 0건`);

  // 방탈출에서 틀린 문제는 오답노트(+망각곡선 FSRS)에 내 답·정답·해설·보기까지 저장된다.
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  };
  const nb = await import('../src/lib/wrongAnswerNotebook.js');
  nb.clearWrongNotebook();
  nb.recordWrongAnswers([{
    prompt: '게이트 방탈출 문제', userAnswer: '오답 보기', correctAnswer: '정답 보기',
    isCorrect: false, explanation: '방탈출 해설', options: ['정답 보기', '오답 보기', '보기3', '보기4'], gameType: 'escape',
  }], { gameType: 'escape' });
  const rows = nb.loadWrongNotebook();
  if (rows.length !== 1) r.fail('방탈출 오답노트', `오답 1개가 저장돼야 하는데 ${rows.length}개`);
  else {
    if (rows[0].gameType !== 'escape') r.fail('방탈출 오답노트', `gameType 이 escape 가 아님: ${rows[0].gameType}`);
    if (rows[0].correctAnswer !== '정답 보기' || rows[0].userAnswer !== '오답 보기' || !rows[0].explanation) {
      r.fail('방탈출 오답노트', '내 답·정답·해설이 저장되지 않음');
    }
    if (!Array.isArray(rows[0].options) || rows[0].options.length !== 4) r.fail('방탈출 오답노트', '보기(options)가 저장되지 않음');
    if (nb.gameLabelFor('escape') !== '방탈출') r.fail('방탈출 오답노트', `게임 이름 라벨 ${nb.gameLabelFor('escape')}`);
  }
  // 같은 문제를 또 틀리면 하나로 합쳐진다
  nb.recordWrongAnswers([{
    prompt: '게이트 방탈출 문제', userAnswer: '오답 보기2', correctAnswer: '정답 보기',
    isCorrect: false, explanation: '방탈출 해설', options: ['정답 보기', '오답 보기', '보기3', '보기4'], gameType: 'escape',
  }], { gameType: 'escape' });
  const rows2 = nb.loadWrongNotebook();
  if (rows2.length !== 1) r.fail('방탈출 오답노트', `같은 문제 합산 실패: ${rows2.length}개`);
  const fsrs = await import('../src/lib/fsrsReview.js');
  const fsrsStore = fsrs.syncReviewCards(rows2);
  const dueList = fsrs.listDueItems(rows2);
  if (!fsrsStore || !Object.keys(fsrsStore.cards || {}).length) r.fail('방탈출 오답노트', 'FSRS 복습 카드가 만들어지지 않음');
  if (!Array.isArray(dueList) || dueList.length < 1) r.fail('방탈출 오답노트', '틀린 방탈출 문제가 오늘 복습 대상에 없음');
  nb.clearWrongNotebook();
  delete globalThis.localStorage;
}

if (!process.env.SKIP_MAZE) {
  console.log(`== 5) 미로 도달성 (코스 ${ESCAPE_COURSES.length} × 시드 ${SEEDS})`);
  const maze = gateMazeCells(r, {
    courses: ESCAPE_COURSES, buildLevel: buildEscapeLevel, verifyReachability: verifyEscapeReachability,
    courseOf: escapeCourse, seeds: SEEDS,
  });
  console.log(`   ${maze.checked}판 검사 · 길을 뚫어 고친 판 ${maze.repaired}`);
}

console.log('== 6) 📝 TOPIK I·II 실전 게임 문제은행');
const MIN_PER_LEVEL = 15;      // 급수별 최소 문항
const MIN_PER_TYPE = 3;        // 급수 × 유형별 최소 문항
const tq = makeUniqueGuard(r, 'TOPIK', { promptWarn: true });
let topikTotal = 0;
for (const level of TOPIK_LEVELS) {
  const byType = TOPIK_QUESTIONS[level.id] || {};
  let levelCount = 0;
  for (const type of TOPIK_TYPES) {
    const list = byType[type] || [];
    if (list.length < MIN_PER_TYPE) {
      r.fail(`TOPIK ${level.id}`, `${type} 문항 ${list.length}개 — ${MIN_PER_TYPE}개 이상 필요`);
    }
    for (const q of list) {
      const where = `TOPIK ${q.id}`;
      tq.id(q.id, where);
      tq.prompt([q.question, q.passage].filter(Boolean).join(' '), where);
      if (q.level !== level.id) r.fail(where, `급수 불일치: ${q.level} ≠ ${level.id}`);
      if (q.type !== type) r.fail(where, `유형 불일치: ${q.type} ≠ ${type}`);
      if (!q.why) r.fail(where, '해설(why) 없음');
      else scanText(r, `${where} 해설`, q.why);
      if (q.passage) scanText(r, `${where} 지문`, q.passage);
      if (type === 'order') {
        const tokens = Array.isArray(q.tokens) ? q.tokens : [];
        if (tokens.length < 4) r.fail(where, `단어 칩 4개 미만(${tokens.length})`);
        if (tokens.some((t) => !norm(t))) r.fail(where, '빈 단어 칩');
        if (new Set(tokens).size !== tokens.length) r.fail(where, '같은 단어 칩이 두 번 들어감');
        if (norm(tokens.join(' ')) !== norm(q.answer)) {
          r.fail(where, `단어를 이어 붙인 문장이 정답과 다름: "${tokens.join(' ')}" ≠ "${q.answer}"`);
        }
        if (!/[가-힣]/.test(q.answer || '')) r.fail(where, `한국어 정답이 아님: ${q.answer}`);
      } else {
        checkChoice(r, { where, prompt: q.question, options: q.options, answer: q.answer });
        if (!/[가-힣]/.test(String(q.answer || ''))) r.fail(where, `한국어 정답이 아님: ${q.answer}`);
      }
      levelCount += 1;
    }
  }
  if (levelCount < MIN_PER_LEVEL) {
    r.fail(`TOPIK ${level.id}`, `문항 ${levelCount}개 — ${MIN_PER_LEVEL}개 이상 필요`);
  }
  topikTotal += levelCount;
  console.log(`   ${level.label}: ${levelCount}문항`);
}
// 한 판(10문제) 구성 검사 — 늘 10문항이고 유형이 골고루 섞이며 문항이 중복되지 않아야 한다.
for (const level of TOPIK_LEVELS) {
  for (let seed = 1; seed <= 60; seed += 1) {
    const roundQuestions = buildTopikRound(level.id);
    if (roundQuestions.length !== 10) r.fail(`TOPIK ${level.id} 판구성`, `문항 ${roundQuestions.length}개 ≠ 10`);
    if (new Set(roundQuestions.map((q) => q.id)).size !== roundQuestions.length) {
      r.fail(`TOPIK ${level.id} 판구성`, '같은 문항이 한 판에 두 번 나옴');
    }
    const typeCount = new Set(roundQuestions.map((q) => q.type)).size;
    if (typeCount < TOPIK_TYPES.length) {
      r.fail(`TOPIK ${level.id} 판구성`, `유형 ${typeCount}종 — ${TOPIK_TYPES.length}종이 모두 나와야 함`);
    }
  }
}
console.log(`   총 ${topikTotal}문항 · 판 구성 120회 검사`);

console.log('== 8) 빈칸 채우기 — 정답·예문 사전 노출 금지');
{
  // 뮤즈 검수 FAIL: 답하기 전부터 완성 예문('Example 저는 한국어를 공부해요.')이 보여 정답이 노출됐다.
  // 출제 응답에는 예문이 없고, 예문은 제출 뒤 판정 응답에서만 나와야 한다.
  const banks = JSON.parse(fs.readFileSync(new URL('../src/api/content/banks.json', import.meta.url), 'utf8'));
  const levels = Object.keys(banks.sentences || {});

  // 보기(text)가 같은 문제 — 정답이 둘처럼 보이거나 보기가 하나 줄어든다 (kcf_v6_a_IMG_019 '시계' 중복)
  const scanOptionDupes = (node, path) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach((item, i) => scanOptionDupes(item, `${path}[${i}]`));
      return;
    }
    const opts = node.options;
    if (Array.isArray(opts) && opts.length && typeof opts[0] === 'object') {
      const texts = opts.map((o) => String(o?.text ?? '').trim()).filter((t) => t);
      const code = node.question_code || node.code || path;
      const dupes = texts.filter((t, i) => texts.indexOf(t) !== i);
      if (dupes.length) r.fail(`보기 중복 ${code}`, `같은 보기가 두 번: ${[...new Set(dupes)].join(', ')}`);
      const answer = String(node.answer_text ?? node.answer ?? '').trim();
      if (answer && texts.filter((t) => t === answer).length > 1) {
        r.fail(`보기 중복 ${code}`, `정답 보기가 두 번: ${answer}`);
      }
    }
    for (const [key, value] of Object.entries(node)) scanOptionDupes(value, `${path}.${key}`);
  };
  scanOptionDupes(banks, 'banks');
  let checked = 0;
  for (const level of levels) {
    for (const src of banks.sentences[level] || []) {
      const where = `빈칸 ${src.code}`;
      const options = [src.key, ...(src.wrongs || []).slice(0, 3)];
      const pub = toPublicFillBlankQuestion({ ...src, batch: `kcf-fill-${level}` }, options);
      if (!pub.prompt.includes('___')) r.fail(where, '빈칸(___) 없는 문제 문장');
      if (pub.prompt.includes(src.key)) r.fail(where, `문제 문장에 정답 노출: "${pub.prompt}"`);
      if ('example' in pub || 'example_translation' in pub) r.fail(where, '출제 응답에 예문이 들어 있음');
      // 정답 단어는 힌트·뜻·문장 어디에도 답하기 전에 보이면 안 된다.
      if (String(pub.hint || '').includes(src.key)) r.fail(where, `힌트에 정답 노출: "${pub.hint}"`);
      if (String(pub.meaning || '').includes(src.key)) r.fail(where, `뜻에 정답 노출: "${pub.meaning}"`);
      for (const field of ['prompt', 'hint', 'meaning']) {
        if (String(pub[field] || '').includes(src.sentence)) r.fail(where, `${field}에 완성 문장(정답 포함) 노출`);
      }
      const reveal = toFillBlankReveal(src);
      if (reveal.example !== src.sentence) r.fail(where, '제출 뒤 공개할 예문이 원문과 다름');
      checked += 1;
    }
  }
  console.log(`   ${checked}문항 · 레벨 ${levels.length}종`);

  // 빌더 자체가 예문을 다시 넣지 않는지도 본다(헬퍼만 고치고 호출부를 되돌리는 일 방지)
  const qsrc = fs.readFileSync(new URL('../src/api/questions.js', import.meta.url), 'utf8');
  const from = qsrc.indexOf('export function buildFillBlankQuestions');
  const to = qsrc.indexOf('function findFillBlankSourceByCode');
  const builder = from >= 0 && to > from ? qsrc.slice(from, to) : '';
  if (!builder) r.fail('빈칸 출제 빌더', 'buildFillBlankQuestions 를 찾지 못함');
  else if (/example/.test(builder)) r.fail('빈칸 출제 빌더', '출제 응답에 예문(example)을 담는 코드가 있음');
}

console.log('== 8-b) 빈칸 채우기 이식 은행(kcf-bank/fill_blank.json) — 빈칸 위치 전수');
{
  // 2027-01-01 D1 수리: 같은 글자가 여러 번 나오는 문장에서 첫 출현을 가려 '여행___는 서울에서' 처럼
  // 낱말 중간이 가려지고 정답이 문장에 남던 결함. 전체 1,252문항을 실제 출제 문장(prompt)으로 만들어
  // ① 빈칸이 정확히 1개 ② ___ 를 정답으로 되돌리면 원문과 같음 ③ 빈칸이 낱말 중간을 자르지 않음 을 전수 확인한다.
  const fbBank = JSON.parse(fs.readFileSync(new URL('../public/content/kcf-bank/fill_blank.json', import.meta.url), 'utf8'));
  const PUNCT = ' .,?!;:"\'()~…‘’“”·';
  let n = 0;
  for (const level of Object.keys(fbBank)) {
    for (const src of fbBank[level] || []) {
      n += 1;
      const where = `빈칸(이식) ${src.code}`;
      if (!src.sentence || !src.key) { r.fail(where, 'sentence/key 누락'); continue; }
      const pub = toPublicFillBlankQuestion({ ...src, batch: `kcf-fill-${level}` }, [src.key, ...(src.wrongs || []).slice(0, 3)]);
      const prompt = String(pub.prompt || '');
      const marks = prompt.split('___').length - 1;
      if (marks !== 1) r.fail(where, `빈칸(___) ${marks}개 (1개여야 함): "${prompt}"`);
      if (prompt.split('___').join(src.key) !== src.sentence) r.fail(where, `빈칸을 되돌리면 원문과 다름: "${prompt}"`);
      const at = prompt.indexOf('___');
      if (at >= 0) {
        const before = at > 0 ? prompt[at - 1] : ' ';
        const after = at + 3 < prompt.length ? prompt[at + 3] : ' ';
        if (!/\s/.test(before) && !/\s/.test(after) && !PUNCT.includes(after)) {
          r.fail(where, `빈칸이 낱말 중간을 가름: "${prompt}"`);
        }
      }
      if (prompt.includes(src.sentence)) r.fail(where, '문제 문장에 완성 문장이 그대로 있음');
      if (src.blank_index != null && src.sentence.slice(src.blank_index, src.blank_index + src.key.length) !== src.key) {
        r.fail(where, `blank_index(${src.blank_index})가 정답 위치와 다름`);
      }
    }
  }
  console.log(`   ${n}문항 · 레벨 ${Object.keys(fbBank).length}종`);
}

console.log('== 8-c) 타이핑·동사 타이핑 문제 코드 중복 검사');
{
  // 2027-01-01 D5 수리: typing.json 의 100문항 코드가 verb_typing.json 코드와 같은 글자여서
  // 학습기록·오답노트가 두 게임의 다른 문제를 같은 문제로 묶던 결함 → typing 은 typing_verb_ 접두로 분리.
  const rb = (k) => JSON.parse(fs.readFileSync(new URL(`../public/content/kcf-bank/${k}.json`, import.meta.url), 'utf8'));
  const typing = rb('typing');
  const verbTyping = rb('verb_typing');
  const tCodes = new Set();
  let n = 0;
  for (const level of Object.keys(typing)) {
    for (const row of typing[level] || []) {
      n += 1;
      if (!row.code) r.fail(`타이핑 ${level}`, 'code 누락');
      if (tCodes.has(row.code)) r.fail(`타이핑 ${level}`, `code 중복: ${row.code}`);
      if (String(row.code || '').startsWith('verb_typing_')) r.fail(`타이핑 ${level}`, `동사 타이핑과 같은 접두 코드: ${row.code}`);
      tCodes.add(row.code);
    }
  }
  let m = 0;
  for (const level of Object.keys(verbTyping)) {
    for (const row of verbTyping[level] || []) {
      m += 1;
      if (tCodes.has(row.code)) r.fail(`동사 타이핑 ${level}`, `타이핑과 code 충돌: ${row.code}`);
    }
  }
  console.log(`   타이핑 ${n}문항 · 동사 타이핑 ${m}문항 · 충돌 0건`);
}

console.log('== 9) 보기 위생·언어 혼용 (오타 변형·품는 보기·영어 혼입)');
{
  let checked = 0;
  // 방탈출 4지선다
  for (const q of KOREAN_ESCAPE_QUESTIONS) {
    // 맞춤법(바른 표기) 문제는 일부러 틀린 표기를 보기로 쓰므로 오타 검사에서 뺀다.
    const spelling = /바른 표기|맞춤법|틀린 표기|틀렸/.test(`${q.q || ''} ${q.why || ''}`);
    checkOptionHygiene(r, { where: `방탈출 ${q.id}`, options: q.options, answer: q.answer, lang: 'ko', allowTypos: spelling });
    checkLanguageMix(r, { where: `방탈출 ${q.id}`, label: '정답', text: q.answer, site: 'ko' });
    (q.options || []).forEach((o, i) => checkLanguageMix(r, {
      where: `방탈출 ${q.id}`, label: `보기${i + 1}`, text: o, site: 'ko', error: false,
    }));
    checked += 1;
  }
  // TOPIK
  for (const level of TOPIK_LEVELS) {
    const byType = TOPIK_QUESTIONS[level.id] || {};
    for (const type of TOPIK_TYPES) {
      for (const q of byType[type] || []) {
        if (type === 'order') continue;
        checkOptionHygiene(r, { where: `TOPIK ${q.id}`, options: q.options, answer: q.answer, lang: 'ko' });
        checked += 1;
      }
    }
  }
  // 일반 게임 뱅크(빈칸·퍼즐)
  const banks = JSON.parse(fs.readFileSync(new URL('../src/api/content/banks.json', import.meta.url), 'utf8'));
  for (const [level, list] of Object.entries(banks.sentences || {})) {
    for (const row of list) {
      checkOptionHygiene(r, {
        where: `문장 ${level} ${row.code || ''}`, options: [row.key, ...(row.wrongs || [])], answer: row.key, lang: 'ko',
      });
      checkLanguageMix(r, { where: `문장 ${level} ${row.code || ''}`, label: '정답', text: row.key, site: 'ko' });
      checked += 1;
    }
  }
  console.log(`   ${checked}문항`);
}

console.log('== 9-b) 🏛️ TOPIK 실전 모의 시험장 (출제·채점·급수·i18n)');
{
  const tm = await import('../src/lib/topikMock.js');
  const { P17_TRANSLATIONS } = await import('../src/i18n/p17-topik-mock-translations.js');
  const rb = (k) => JSON.parse(fs.readFileSync(new URL(`../public/content/kcf-bank/${k}.json`, import.meta.url), 'utf8'));
  const mockBanks = { listening: rb('listening'), fill_blank: rb('fill_blank'), sentence_order: rb('sentence_order') };
  let mockChecked = 0;
  for (const lv of ['topik1', 'topik2']) {
    for (const md of ['full', 'half']) {
      const want = tm.mockTotalQuestions(lv, md);
      for (let s = 1; s <= 4; s += 1) {
        const ex = tm.buildMockExam({ level: lv, mode: md, seed: s * 104729, banks: mockBanks });
        const flat = tm.flattenMock(ex);
        const where = `모의시험 ${lv}/${md}/seed${s}`;
        if (flat.length !== want) r.fail(where, `문항 수 ${flat.length} ≠ ${want}`);
        if (new Set(flat.map((q) => q.id)).size !== flat.length) r.fail(where, '문항 id 중복');
        flat.forEach((q) => {
          if (q.kind === 'choice') {
            if (q.options.filter((o) => o === q.answer).length !== 1) r.fail(where, `정답 1개 아님 ${q.id}`);
            if (new Set(q.options).size !== q.options.length) r.fail(where, `보기 중복 ${q.id}`);
            if (!q.why) r.fail(where, `해설 없음 ${q.id}`);
          } else if (q.kind === 'order') {
            if (q.tokens.length < 3 || q.tokens.join(' ') === q.correctOrder.join(' ')) r.fail(where, `순서 배열 구성 이상 ${q.id}`);
            if (q.correctOrder.join(' ') !== q.answer) r.fail(where, `순서 배열 정답 불일치 ${q.id}`);
          } else if (q.kind === 'writing') {
            if (!q.modelAnswer || !q.keywords?.length || !q.guide?.length) r.fail(where, `쓰기 자료 누락 ${q.id}`);
          } else {
            r.fail(where, `알 수 없는 문항 종류 ${q.kind}`);
          }
        });
        const ans = {};
        const self = {};
        flat.forEach((q) => {
          if (q.kind === 'choice') ans[q.id] = q.answer;
          else if (q.kind === 'order') ans[q.id] = q.correctOrder.map((t) => q.tokens.indexOf(t));
          else { ans[q.id] = q.modelAnswer; if (q.writingKind !== 'short') self[q.id] = 'high'; }
        });
        const full = tm.gradeMock(ex, ans, self);
        if (full.totalScore !== full.maxScore) r.fail(where, `만점 채점 ${full.totalScore}/${full.maxScore}`);
        if (!full.grade.passed || full.grade.nextGrade) r.fail(where, `만점 급수 판정 ${JSON.stringify(full.grade)}`);
        const zero = tm.gradeMock(ex, {}, {});
        if (zero.totalScore !== 0 || zero.grade.passed || zero.grade.shortfall <= 0) r.fail(where, '0점 판정 이상');
        // 번호대별 공식 배점 — 영역 합계 100점(하프 쓰기는 비율 환산)·난이도 단조 증가
        ex.sections.forEach((sec) => {
          const sum = sec.questions.reduce((a, q) => a + (Number(q.points) || 0), 0);
          if (sec.id === 'writing' && md === 'half') { if (![40, 60].includes(sum)) r.fail(where, `하프 쓰기 배점 합 ${sum}`); }
          else if (sum !== 100) r.fail(where, `${sec.id} 배점 합 ${sum} ≠ 100`);
          if (sec.id !== 'writing') {
            const ds = sec.questions.map((q) => Number(q.difficulty));
            for (let i = 1; i < ds.length; i += 1) if (!(ds[i] >= ds[i - 1])) r.fail(where, `${sec.id} 난이도 곡선 역전 ${i}`);
          }
        });
        mockChecked += 1;
      }
    }
  }
  // 보기 셔플 — 문제은행 정답이 늘 ①에 있으므로, 시험마다 보기를 섞고 정답 위치를 ①~④에 고르게 퍼뜨려야 한다
  //   (한 위치 45% 초과 금지 · 같은 번호 5연속 금지 · 같은 seed 면 보기 순서까지 같아야 이어 풀기에서 안 바뀐다)
  {
    const { answerPositionStats } = await import('../src/lib/choiceSpread.js');
    const seenPos = new Set();
    let shuffleChecked = 0;
    for (const lv of ['topik1', 'topik2']) {
      for (const md of ['full', 'half']) {
        for (let s = 1; s <= 6; s += 1) {
          const ex = tm.buildMockExam({ level: lv, mode: md, seed: s * 9719, banks: mockBanks });
          const where = `보기 셔플 ${lv}/${md}/seed${s}`;
          ex.sections.forEach((sec) => {
            if (sec.id === 'writing') return;
            const st = answerPositionStats(sec.questions);
            if (st.total >= 4 && st.maxShare > 0.45) r.fail(where, `${sec.id} 정답 한 위치 쏠림 ${(st.maxShare * 100).toFixed(1)}% (${st.counts.join('/')})`);
            if (st.total >= 10 && st.maxRun > 4) r.fail(where, `${sec.id} 같은 번호 ${st.maxRun}연속 (${st.counts.join('/')})`);
            sec.questions.forEach((q) => {
              if (q.kind !== 'choice') return;
              const pos = q.options.indexOf(q.answer);
              if (pos < 0) r.fail(where, `정답이 보기에 없음 ${q.id}`);
              else seenPos.add(pos);
            });
          });
          shuffleChecked += 1;
        }
      }
    }
    if (seenPos.size < 4) r.fail('보기 셔플', `쓰인 정답 위치 ${[...seenPos].join(',')} — ①~④ 모두 나와야 함`);
    // 같은 seed → 같은 보기 순서 (이어 풀기·새로고침 안정)
    const exA = tm.buildMockExam({ level: 'topik1', mode: 'half', seed: 424242, banks: mockBanks });
    const exB = tm.buildMockExam({ level: 'topik1', mode: 'half', seed: 424242, banks: mockBanks });
    if (JSON.stringify(exA.sections.map((s) => s.questions.map((q) => q.options || null))) !== JSON.stringify(exB.sections.map((s) => s.questions.map((q) => q.options || null)))) {
      r.fail('보기 셔플', '같은 seed 인데 보기 순서가 바뀜');
    }
    console.log(`   보기 셔플 ${shuffleChecked}회 — 정답 위치 ${seenPos.size}곳 사용 · 쏠림 0 · 5연속 0 · seed 재현 동일`);
  }
  // 실제 TOPIK 급수 컷
  const cuts = [
    ['topik1', 79, null, '1급', 1], ['topik1', 80, '1급', '2급', 60], ['topik1', 139, '1급', '2급', 1], ['topik1', 140, '2급', null, 0],
    ['topik2', 119, null, '3급', 1], ['topik2', 120, '3급', '4급', 30], ['topik2', 150, '4급', '5급', 40], ['topik2', 190, '5급', '6급', 40], ['topik2', 230, '6급', null, 0],
  ];
  for (const [lv, score, grade, next, short] of cuts) {
    const g = tm.mockGradeForScore(lv, score);
    if ((g.grade || null) !== grade || (g.nextGrade || null) !== next || g.shortfall !== short) {
      r.fail('TOPIK 컷', `${lv} ${score}점 → ${JSON.stringify(g)} (기대 ${grade}/${next}/${short})`);
    }
  }
  // i18n 10개 언어 키 일치 · 한글 누출 0
  const langs = ['ko', 'en', 'my', 'hi', 'vi', 'id', 'th', 'es', 'ar', 'ja'];
  const fk = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? fk(v, `${p}${k}.`) : [`${p}${k}`]));
  const koKeys = fk(P17_TRANSLATIONS.ko.topikMock).sort().join('|');
  for (const l of langs) {
    if (!P17_TRANSLATIONS[l]) { r.fail('TOPIK 모의시험 i18n', `${l} 누락`); continue; }
    if (fk(P17_TRANSLATIONS[l].topikMock).sort().join('|') !== koKeys) r.fail('TOPIK 모의시험 i18n', `${l} 키 불일치`);
    if (l !== 'ko') {
      const leaks = fk(P17_TRANSLATIONS[l].topikMock).filter((k) => /[가-힣]/.test(String(k.split('.').reduce((o, p) => o[p], P17_TRANSLATIONS[l].topikMock))));
      if (leaks.length) r.fail('TOPIK 모의시험 i18n', `${l} 한글 누출 ${leaks.slice(0, 3).join(',')}`);
    }
  }
  // 실제 TOPIK 제보 보정표 — N<5 보정 안 함 · N≥5 보정 추정치+±오차
  {
    const s4 = [170, 160, 150, 180].map((a) => ({ actual_level: 'topik1', actual_score: a, mock_score: 160, mock_max: 200 }));
    const c4 = tm.computeTopikCalibration(s4, 'topik1', 160);
    if (c4.n !== 4 || c4.ready !== false || c4.estimate !== null) r.fail('TOPIK 보정표', `N<5 처리 이상 ${JSON.stringify(c4)}`);
    const c5 = tm.computeTopikCalibration([...s4, { actual_level: 'topik1', actual_score: 165, mock_score: 160, mock_max: 200 }], 'topik1', 160);
    if (!c5.ready || c5.n !== 5 || c5.estimate !== 165 || !(c5.margin >= 1)) r.fail('TOPIK 보정표', `N≥5 보정 이상 ${JSON.stringify(c5)}`);
  }
  // 2026-12-26 난이도 정렬 — TOPIK II 모의시험에 초급(beginner) 문항이 한 문제라도 섞이면 배포 차단
  {
    let bandChecked = 0;
    for (let s = 1; s <= 12; s += 1) {
      for (const md of ['full', 'half']) {
        const ex = tm.buildMockExam({ level: 'topik2', mode: md, seed: s * 7919, banks: mockBanks });
        tm.flattenMock(ex).forEach((q) => {
          if (q.section !== 'reading') return;
          const band = tm.mockQuestionBand(q);
          if (band === 'beginner' || q.srcLevel === 'beginner' || q.band === 'beginner') r.fail('TOPIK II 난이도', `초급 문항 혼입 ${q.id}`);
          if (band !== 'intermediate' && band !== 'advanced') r.fail('TOPIK II 난이도', `허용 구간 밖 ${band} ${q.id}`);
          bandChecked += 1;
        });
      }
    }
    console.log(`   TOPIK II 난이도 필터 ${bandChecked}문항 검사 — 초급 혼입 0`);
  }
  console.log(`   ${mockChecked}회 구성·채점 검사 · 급수 컷 ${cuts.length}건 · i18n ${langs.length}개 언어`);
}

console.log('== 9-c) 🎓💬💼 2027 3단계 (승인 잠금·1년 수료증·짝꿍·알림·취업센터·i18n)');
{
  const { resolveApproval, buildApprovalPayload } = await import('../src/lib/approval2027.js');
  const { analyzeEligibility } = await import('../src/lib/studentIdCard.js');
  const cert = await import('../src/lib/certificate2027.js');
  const buddy = await import('../src/lib/buddyChat.js');
  const alert = await import('../src/lib/studyAlert.js');
  const career = await import('../src/lib/careerCenter.js');
  const { addDays, kstDay } = await import('../src/lib/autoStudy.js');
  const { P18_TRANSLATIONS } = await import('../src/i18n/p18-phase3-translations.js');
  const nowMs = Date.parse('2026-12-24T12:00:00+09:00');
  const today = kstDay(nowMs);
  const courseEntries = (dates) => dates.flatMap((d) => [1, 2, 3].map((step) => ({ id: `course:${d}:beginner:${step}`, at: `${d}T01:0${step}:00.000Z`, date: d, source: 'course', step, level: 'beginner', total: 5, correct: 5, minutes: 2, area: step === 1 ? 'typing' : step === 2 ? 'sentence' : 'speaking' })));
  const schedDates = (start, days = [1, 3, 5]) => { const out = []; let c = start; let g = 0; while (c <= today && g < 800) { if (days.includes(new Date(`${c}T00:00:00Z`).getUTCDay())) out.push(c); c = addDays(c, 1); g += 1; } return out; };

  // 2027 정식 승인 잠금
  if (resolveApproval({ approval: { approved: false }, application: { status: 'assigned' } }).approved !== false) r.fail('2027 승인', '관리자 해제(false)가 최우선이어야 함');
  if (resolveApproval({ approval: null, application: { status: 'assigned', class_id: 'beginner' } }).source !== 'recruit') r.fail('2027 승인', '반 배정 완료(assigned) 자동 승인 실패');
  if (resolveApproval({}).approved !== false) r.fail('2027 승인', '기본은 미승인이어야 함');
  const apPayload = buildApprovalPayload('u1', true, { by: 'admin' });
  if ('email' in apPayload || 'name' in apPayload) r.fail('2027 승인', '승인 문서에 개인정보가 들어감');
  const examPass = [{ score100: 100, grade: 'K6', passed: true, finished_at: '2026-12-24T01:00:00Z' }];
  const recentLog = { entries: courseEntries([addDays(today, -1), addDays(today, -2), addDays(today, -3)]) };
  if (analyzeEligibility({ examResults: examPass, log: recentLog, nowMs, approved: false }).eligible !== false) r.fail('학생증 잠금', '미승리 학생에게 학생증 자격이 열림');
  if (analyzeEligibility({ examResults: examPass, log: recentLog, nowMs, approved: true }).eligible !== true) r.fail('학생증 잠금', '승인 학생 자격 판정 실패');

  // 1년 수료증
  const certNo = cert.candidateCertificateNumber('uid-gate', 0);
  if (!cert.isValidCertificateNumber(certNo)) r.fail('수료증 번호', `${certNo}`);
  if (cert.CERT_CONDITIONS.passScore !== 60 || cert.CERT_CONDITIONS.attendanceRatePct !== 70 || cert.CERT_CONDITIONS.monthsRequired !== 12) r.fail('수료증 조건', JSON.stringify(cert.CERT_CONDITIONS));
  const oldStart = addDays(today, -400);
  const oldSched = { start_date: oldStart, days: [1, 3, 5], level: 'beginner', valid: true };
  const okCert = cert.analyzeCertificateEligibility({ approved: true, examResults: [{ score100: 72, grade: 'K4', grade_label: '중급', passed: true, finished_at: '2026-12-24T01:00:00Z' }], log: { entries: courseEntries(schedDates(oldStart)) }, schedule: oldSched, nowMs });
  if (!okCert.eligible) r.fail('수료증 자격', '모든 조건 충족인데 eligible=false');
  if (cert.analyzeCertificateEligibility({ approved: false, examResults: [{ score100: 72, passed: true, finished_at: '2026-12-24T01:00:00Z' }], log: { entries: courseEntries(schedDates(oldStart)) }, schedule: oldSched, nowMs }).eligible !== false) r.fail('수료증 자격', '미승인 학생에게 수료증 자격이 열림');
  if (cert.computeTwelveMonths({ schedule: { start_date: addDays(today, -10), days: [1, 3, 5] }, nowMs, exception: true }).met !== true) r.fail('수료증 예외', '관리자 예외 미작동');
  const twoStep = courseEntries(schedDates(addDays(today, -60))).filter((e) => e.step !== 3);
  if (cert.computeAttendance({ schedule: { start_date: addDays(today, -60), days: [1, 3, 5] }, log: { entries: twoStep }, nowMs }).done !== 0) r.fail('수료증 성실', '3단계 미완주 코스를 완주로 셈');

  // 짝꿍 2분 대화
  const soBank = JSON.parse(fs.readFileSync(new URL('../public/content/kcf-bank/sentence_order.json', import.meta.url), 'utf8'));
  const soBeginner = soBank.beginner || [];
  if (buddy.BUDDY_SECONDS !== 120 || buddy.AI_BUDDY.uid !== 'ai-minjun') r.fail('짝꿍', '타이머/AI 상수');
  if (buddy.buildBuddySentences({ level: 'beginner', dateKey: today, uid: 'u1', banks: { orderRows: soBeginner } }).length !== 3) r.fail('짝꿍', '오늘의 3문장 생성 실패');
  const meB = { uid: 'me', level: 'beginner', days: [1, 3, 5] };
  const picked = buddy.pickBuddy({ me: meB, weekKey: 'w', pool: [{ uid: 'a', level: 'intermediate', days: [1, 3, 5], approved: true }, { uid: 'b', level: 'beginner', days: [1, 3, 5], approved: true }] });
  if (!picked || picked.uid !== 'b') r.fail('짝꿍 매칭', '같은 레벨·스케줄 우선 매칭 실패');
  if (buddy.pickBuddy({ me: meB, weekKey: 'w', pool: [] }) !== null) r.fail('짝꿍 매칭', 'AI 폴백(null) 실패');
  const bEntry = buddy.buildBuddyLogEntry({ uid: 'u1', dateKey: today, level: 'beginner', at: '2026-12-24T03:00:00Z' });
  if (bEntry.source !== 'game' || bEntry.game !== 'buddy_chat' || bEntry.total !== 3) r.fail('짝꿍 기록', JSON.stringify(bEntry));

  // 미접속 1줄 알림
  const al = alert.buildMissedAlertLines({ name: 'Mina', days: [1, 3, 5], missedDays: 2, url: 'https://x/#/auto-course' });
  if (!al.ko.includes('Mina') || !al.en.includes('Mina') || /[가-힣]/.test(al.en)) r.fail('미접속 알림', 'KO/EN 템플릿 이상');
  if (alert.needsMissedAlert({ status: 'green', missed: [] }) !== false) r.fail('미접속 알림', '정상 학생에게 알림');

  // 취업센터 — 연락처 절대 비공개
  const clean = career.sanitizeCareerProfile({ display_name: 'Mina mina@x.com 010-1234-5678', nationality: 'Vietnam', fields: ['guide', 'online', 'hack'], public_consent: true, email: 'mina@x.com', phone: '010-1234-5678', address: 'Seoul 123' });
  if ('email' in clean || 'phone' in clean || 'address' in clean) r.fail('취업센터 개인정보', '금지 필드가 살아남음');
  if (career.findContactLeaks(clean).length) r.fail('취업센터 개인정보', '연락처 패턴 누출');
  if (clean.display_name !== 'Mina' || clean.fields.join(',') !== 'guide,online') r.fail('취업센터 sanitize', JSON.stringify(clean));
  const startC = addDays(today, -40);
  const talent = career.evaluateTalent({ approved: true, examResults: [{ score100: 80, passed: true, finished_at: '2026-12-24T01:00:00Z' }], log: { entries: courseEntries(schedDates(startC)) }, schedule: { start_date: startC, days: [1, 3, 5], valid: true }, nowMs });
  if (!talent.eligible) r.fail('취업센터 자격', '조건 충족인데 eligible=false');
  const card = career.buildPublicTalentCard({ uid: 'u1', profile: { display_name: 'Mina', nationality: 'Vietnam', fields: ['guide'], intro_video_url: 'https://youtu.be/abc12345678', public_consent: true }, eligibility: talent });
  if (!card || !career.hasNoContactLeak(card)) r.fail('취업센터 카드', '연락처 누출 또는 카드 없음');
  if (career.buildPublicTalentCard({ uid: 'u1', profile: { display_name: 'Mina', public_consent: false }, eligibility: talent }) !== null) r.fail('취업센터 동의', '동의 OFF인데 카드 노출');
  if (career.storedProfileToCard({ owner_user_id: 'u1', display_name: 'M', public_consent: true, verified: false }, 'u1') !== null) r.fail('취업센터 검증', '미검증인데 카드 노출');
  if (career.filterJobs([{ id: '1', title: 'T', category: 'guide', country: 'Korea', active: true }, { id: '2', title: 'H', category: 'guide', country: 'Korea', active: false }], {}).length !== 1) r.fail('취업센터 공고', '비활성 공고 필터');
  // 공고 모집 중/모집 완료 자동 판정(KST) · 조기 마감 · 정렬 · 포함 토글
  {
    const td = '2026-12-24';
    const openJ = career.normalizeJob({ title: 'Open', deadline: '2026-12-25', posted_at: '2026-12-20T00:00:00Z', active: true }, 'o1');
    const todayJ = career.normalizeJob({ title: 'Today', deadline: td, posted_at: '2026-12-19T00:00:00Z', active: true }, 'o2');
    const expiredJ = career.normalizeJob({ title: 'Expired', deadline: '2026-12-23', posted_at: '2026-12-22T00:00:00Z', active: true }, 'c1');
    const manualJ = career.normalizeJob({ title: 'Manual', deadline: '2027-01-31', manualClosed: true, posted_at: '2026-12-21T00:00:00Z', active: true }, 'c2');
    if (career.isJobClosed(openJ, td) || career.isJobClosed(todayJ, td)) r.fail('취업센터 공고 상태', '모집 중 공고가 마감으로 판정');
    if (!career.isJobClosed(expiredJ, td)) r.fail('취업센터 공고 상태', '마감일 경과인데 모집 중');
    if (!career.isJobClosed(manualJ, td) || manualJ.manualClosed !== true) r.fail('취업센터 공고 상태', '조기 마감 토글 미작동');
    const sorted = career.sortJobsForBoard([expiredJ, manualJ, openJ, todayJ], td);
    if (!sorted.slice(0, 2).every((j) => !career.isJobClosed(j, td)) || !sorted.slice(2).every((j) => career.isJobClosed(j, td))) r.fail('취업센터 공고 정렬', '모집 완료 공고가 아래로 정리되지 않음');
    if (career.filterJobs([expiredJ, manualJ, openJ, todayJ], { todayKst: td, includeClosed: false }).length !== 2) r.fail('취업센터 공고 토글', '마감된 공고 제외 토글 실패');
  }
  // 🗣️📍🛂 3개 큰 알약 필터 (한국어 레벨 · 지역 · 비자) + 자동 공고 통합(수동 우선)
  {
    const td = '2026-12-24';
    const autoA = career.normalizeJob({ id: 'auto_gg_a', title: '생산직 포장 (F-4/F-5 가능)', company: '(주)한빛정밀', region: '경기 화성시', country: '한국', category: 'service', visa_tags: ['F-4', 'F-5'], korean_level: 'any', salary_summary: '월급 250만원', description: '포장·검사', deadline: '2027-01-15', source: '경기도 잡아바', source_url: 'https://job.gg.go.kr/x', apply_url: 'https://job.gg.go.kr/x', auto: true, active: true }, 'auto_gg_a');
    const autoB = career.normalizeJob({ id: 'auto_gg_b', title: '유학생 통역 (E-7)', company: '번역B', region: '서울 마포구', country: '한국', category: 'guide', visa_tags: ['E-7-1'], korean_level: 'topik3', deadline: '2027-01-20', source: '경기도 잡아바', source_url: 'https://job.gg.go.kr/y', apply_url: 'https://job.gg.go.kr/y', auto: true, active: true }, 'auto_gg_b');
    const autoC = career.normalizeJob({ id: 'auto_gg_c', title: '부산 카페 (H-2)', company: '카페C', region: '부산 해운대구', country: '한국', category: 'service', visa_tags: ['H-2'], korean_level: 'beginner', deadline: '2027-01-25', source: '경기도 잡아바', source_url: 'https://job.gg.go.kr/z', apply_url: 'https://job.gg.go.kr/z', auto: true, active: true }, 'auto_gg_c');
    const autoD = career.normalizeJob({ id: 'auto_gg_d', title: '대구 사무 (D-10)', company: '사무D', region: '대구 수성구', country: '한국', category: 'office', visa_tags: ['D-10'], korean_level: 'unknown', deadline: '2027-01-30', source: '경기도 잡아바', source_url: 'https://job.gg.go.kr/w', apply_url: 'https://job.gg.go.kr/w', auto: true, active: true }, 'auto_gg_d');
    if (!autoA || autoA.visa_tags.join(',') !== 'F-4,F-5' || autoA.korean_level !== 'any' || autoA.auto !== true || autoA.source_url !== 'https://job.gg.go.kr/x') r.fail('취업센터 자동공고', '확장 필드 보존 실패');
    if (career.normalizeJob({ title: 'x', source_url: 'javascript:alert(1)' }, 'x').source_url !== '') r.fail('취업센터 자동공고', 'source_url 안전 검사 실패');
    const all = [autoA, autoB, autoC, autoD];
    if (career.filterJobs(all, { todayKst: td, koreanLevel: 'any' }).length !== 1) r.fail('취업센터 3필터', '한국어=무관 필터');
    if (career.filterJobs(all, { todayKst: td, koreanLevel: 'topik3' }).length !== 1) r.fail('취업센터 3필터', '한국어=TOPIK 3+ 필터');
    if (career.filterJobs(all, { todayKst: td, region: 'gyeonggi' }).length !== 1) r.fail('취업센터 3필터', '지역=경기 필터');
    if (career.filterJobs(all, { todayKst: td, region: 'busan_daegu' }).length !== 2) r.fail('취업센터 3필터', '지역=부산·대구 필터');
    if (career.filterJobs(all, { todayKst: td, region: 'seoul' }).length !== 1) r.fail('취업센터 3필터', '지역=서울 필터');
    if (career.filterJobs(all, { todayKst: td, visa: 'f' }).length !== 1) r.fail('취업센터 3필터', '비자=F 필터');
    if (career.filterJobs(all, { todayKst: td, visa: 'e7' }).length !== 1) r.fail('취업센터 3필터', '비자=E-7 필터');
    if (career.filterJobs(all, { todayKst: td, visa: 'd10' }).length !== 1) r.fail('취업센터 3필터', '비자=D-10 필터');
    if (career.filterJobs(all, { todayKst: td, visa: 'h2' }).length !== 1) r.fail('취업센터 3필터', '비자=H-2 필터');
    if (career.filterJobs(all, { todayKst: td, koreanLevel: 'any', region: 'gyeonggi', visa: 'f' }).length !== 1) r.fail('취업센터 3필터', '3필터 AND 조합 실패');
    if (career.filterJobs(all, { todayKst: td, koreanLevel: 'any', region: 'seoul' }).length !== 0) r.fail('취업센터 3필터', '3필터 AND 조합(불일치) 실패');
    const manualDup = career.normalizeJob({ id: 'job_manual_1', title: '생산직 포장 (F-4/F-5 가능)', company: '한빛정밀', region: '경기 화성시', country: '한국', category: 'service', deadline: '2027-01-15', active: true }, 'job_manual_1');
    const merged = career.mergeJobs([autoA, autoB], [manualDup]);
    if (merged.length !== 2 || merged[0].id !== 'job_manual_1' || !merged.some((j) => j.id === 'auto_gg_b')) r.fail('취업센터 공고 통합', '수동 공고 우선 중복 제거 실패');
    if (career.jobDDay({ deadline: '2026-12-29' }, '2026-12-24') !== 5) r.fail('취업센터 D-day', 'jobDDay 계산 실패');
    if (career.CAREER_PORTALS.length !== 5 || career.CAREER_PORTALS.some((p) => !/^https:\/\//.test(p.url))) r.fail('취업센터 공식 포털', '공식 포털 5곳 이상');
  }

  // i18n 10개 언어 키 일치 · 한글 누출 0
  const langs = ['ko', 'en', 'my', 'hi', 'vi', 'id', 'th', 'es', 'ar', 'ja'];
  const fk = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? fk(v, `${p}${k}.`) : [`${p}${k}`]));
  const koKeys = fk(P18_TRANSLATIONS.ko).sort().join('|');
  for (const l of langs) {
    if (!P18_TRANSLATIONS[l]) { r.fail('3단계 i18n', `${l} 누락`); continue; }
    if (fk(P18_TRANSLATIONS[l]).sort().join('|') !== koKeys) r.fail('3단계 i18n', `${l} 키 불일치`);
    if (l !== 'ko') {
      const leaks = fk(P18_TRANSLATIONS[l]).filter((k) => /[가-힣]/.test(String(k.split('.').reduce((o, p) => o[p], P18_TRANSLATIONS[l]))));
      if (leaks.length) r.fail('3단계 i18n', `${l} 한글 누출 ${leaks.slice(0, 3).join(',')}`);
    }
  }
  console.log(`   승인·수료증·짝꿍·알림·취업센터 검사 · i18n ${langs.length}개 언어 · 수료증 번호 ${certNo}`);
}

console.log('== 9-d) ⚡ 첫 화면 로그인 없이 1문제 바로 풀기 (즉시 퀴즈 카드 · i18n)');
{
  const {
    INSTANT_QUIZ_SIZE, buildInstantQuizSet, isInstantAnswerCorrect, instantExplanation,
    normalizeInstantBank, isValidInstantQuestion, instantSeedFromString, splitInstantPrompt,
  } = await import('../src/lib/instantQuiz.js');
  const { buildInstantBank } = await import('../scripts/gen_instant_quiz_bank.mjs');
  const bankRaw = JSON.parse(fs.readFileSync(new URL('../public/content/kcf-bank/instant_quiz.json', import.meta.url), 'utf8'));
  const expected = buildInstantBank();
  if (bankRaw.questions?.length !== expected.questions.length) {
    r.fail('즉시 퀴즈 문제은행', `문항 수 ${bankRaw.questions?.length} ≠ 원본 ${expected.questions.length}`);
  }
  // 원본 fill_blank beginner 와 1:1 동일한지(문항·정답·보기·빈칸·해설) — 문제은행을 몰래 바꾸면 잡는다
  expected.questions.forEach((eq, i) => {
    const got = bankRaw.questions?.[i];
    if (
      !got || got.id !== eq.id || got.answer !== eq.answer || got.prompt !== eq.prompt ||
      JSON.stringify(got.options) !== JSON.stringify(eq.options) || got.hintKo !== eq.hintKo || got.hintEn !== eq.hintEn
    ) {
      r.fail('즉시 퀴즈 문제은행', `원본과 다름 ${eq.id}`);
    }
  });
  const pool = normalizeInstantBank(bankRaw);
  if (pool.length !== expected.questions.length) r.fail('즉시 퀴즈 문제은행', `검증 문항 ${pool.length} ≠ ${expected.questions.length}`);
  pool.forEach((q) => {
    const where = `즉시 퀴즈 ${q.id}`;
    if (!isValidInstantQuestion(q)) r.fail(where, '빈칸·보기 4개·정답 1개·해설 조건 위반');
    if (splitInstantPrompt(q.prompt).length !== 2) r.fail(where, '빈칸(___)이 1개가 아님');
    if (!instantExplanation(q, 'ko') || !instantExplanation(q, 'en')) r.fail(where, '해설(ko/en) 누락');
  });
  // 시드 셔플 — 같은 seed → 같은 세트 · 다른 seed → 다른 세트 · 한 세트 안 정답 위치 겹침 0 · ①~④ 모두 사용
  const seenPos = new Set();
  const seenIds = new Set();
  let setsChecked = 0;
  for (let s = 1; s <= 40; s += 1) {
    const seed = instantSeedFromString(`instant-quiz-${s}`);
    const set = buildInstantQuizSet(pool, { seed, count: INSTANT_QUIZ_SIZE });
    if (set.length !== INSTANT_QUIZ_SIZE) r.fail('즉시 퀴즈 세트', `세트 길이 ${set.length} ≠ ${INSTANT_QUIZ_SIZE}`);
    if (new Set(set.map((q) => q.id)).size !== set.length) r.fail('즉시 퀴즈 세트', '한 세트에 같은 문제가 중복');
    const positions = set.map((q) => q.options.indexOf(q.answer));
    if (new Set(positions).size !== set.length) r.fail('즉시 퀴즈 보기 위치', `한 세트에 정답 위치가 겹침 seed=${seed} [${positions}]`);
    positions.forEach((p) => seenPos.add(p));
    set.forEach((q) => {
      seenIds.add(q.id);
      if (!isInstantAnswerCorrect(q, q.answer)) r.fail('즉시 퀴즈 채점', `정답이 오답 처리 ${q.id}`);
      const wrong = q.options.find((o) => o !== q.answer);
      if (isInstantAnswerCorrect(q, wrong)) r.fail('즉시 퀴즈 채점', `오답이 정답 처리 ${q.id}`);
    });
    const again = buildInstantQuizSet(pool, { seed, count: INSTANT_QUIZ_SIZE });
    if (JSON.stringify(set) !== JSON.stringify(again)) r.fail('즉시 퀴즈 시드', '같은 seed 인데 세트가 바뀜');
    setsChecked += 1;
  }
  if (seenPos.size < 4) r.fail('즉시 퀴즈 보기 위치', `정답 위치 ${[...seenPos].join(',')} — ①~④ 모두 나와야 함`);
  if (seenIds.size < 60) r.fail('즉시 퀴즈 랜덤', `40세트에서 나온 문제 ${seenIds.size}개 — 랜덤으로 고르지 않음`);

  // i18n 10개 언어 키 일치 · 한글 누출 0 · 한국어/영문 배지 문구
  const { P19_TRANSLATIONS } = await import('../src/i18n/p19-instant-quiz-translations.js');
  const langs = ['ko', 'en', 'my', 'hi', 'vi', 'id', 'th', 'es', 'ar', 'ja'];
  const fk = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? fk(v, `${p}${k}.`) : [`${p}${k}`]));
  const koKeys = fk(P19_TRANSLATIONS.ko.instantQuiz).sort().join('|');
  for (const l of langs) {
    if (!P19_TRANSLATIONS[l]?.instantQuiz) { r.fail('즉시 퀴즈 i18n', `${l} 누락`); continue; }
    if (fk(P19_TRANSLATIONS[l].instantQuiz).sort().join('|') !== koKeys) r.fail('즉시 퀴즈 i18n', `${l} 키 불일치`);
    if (l !== 'ko') {
      const leaks = fk(P19_TRANSLATIONS[l].instantQuiz).filter((k) => /[가-힣]/.test(String(k.split('.').reduce((o, p) => o[p], P19_TRANSLATIONS[l].instantQuiz))));
      if (leaks.length) r.fail('즉시 퀴즈 i18n', `${l} 한글 누출 ${leaks.slice(0, 3).join(',')}`);
    }
  }
  if (P19_TRANSLATIONS.ko.instantQuiz.badge !== '로그인 없이 지금 1문제 풀기') r.fail('즉시 퀴즈 i18n', '한국어 배지 문구 불일치');
  if (P19_TRANSLATIONS.en.instantQuiz.badge !== 'Try 1 Korean Question — No Login!') r.fail('즉시 퀴즈 i18n', '영문 배지 문구 불일치');
  if (!P19_TRANSLATIONS.ko.instantQuiz.next.includes('다음 문제 계속 풀기')) r.fail('즉시 퀴즈 i18n', '다음 문제 버튼 문구 불일치');
  if (P19_TRANSLATIONS.ko.instantQuiz.allGames !== '전체 게임 보기' || P19_TRANSLATIONS.ko.instantQuiz.installApp !== '앱 설치하기') {
    r.fail('즉시 퀴즈 i18n', '전체 게임 보기 / 앱 설치하기 문구 불일치');
  }

  // 첫 화면 최상단 배치 + liveActivityTracker 기록 호출(정적 검사)
  const homeSrc = fs.readFileSync(new URL('../src/pages/Home.jsx', import.meta.url), 'utf8');
  const quizIdx = homeSrc.indexOf('<InstantQuizHero');
  const heroIdx = homeSrc.indexOf('<LandingHero');
  if (quizIdx < 0) r.fail('즉시 퀴즈 첫 화면', 'Home.jsx 에 <InstantQuizHero /> 없음');
  else if (heroIdx >= 0 && quizIdx > heroIdx) r.fail('즉시 퀴즈 첫 화면', '<LandingHero /> 보다 위에 있어야 함');
  else if (homeSrc.indexOf('<InstantQuizHero') < homeSrc.indexOf('<main>')) r.fail('즉시 퀴즈 첫 화면', '<main> 밖에 있음');
  const quizSrc = fs.readFileSync(new URL('../src/components/home/InstantQuizHero.jsx', import.meta.url), 'utf8');
  if (!quizSrc.includes('trackLiveActivity("game_start")') && !quizSrc.includes("trackLiveActivity('game_start')")) r.fail('즉시 퀴즈 추적', 'game_start 기록 없음');
  if (!quizSrc.includes('trackLiveActivity("game_complete")') && !quizSrc.includes("trackLiveActivity('game_complete')")) r.fail('즉시 퀴즈 추적', 'game_complete 기록 없음');
  if (!quizSrc.includes('buildInstantQuizSet')) r.fail('즉시 퀴즈', '시드 셔플(buildInstantQuizSet) 미사용');
  console.log(`   ${pool.length}문항 · ${setsChecked}세트 시드 검사 · 정답 위치 ${seenPos.size}곳 · i18n ${langs.length}개 언어`);
}

console.log('== 10) 정의되지 않은 변수(ReferenceError) 정적 검사');
{
  // 2026-12-17 관제탑: 동사 타이핑 시작 시 `level is not defined` 로 게임이 뜨지 않았다.
  // 화면을 열기 전에는 알 수 없는 종류라, 배포 전에 eslint no-undef 로 src 전체를 정적으로 본다.
  const eslintBin = new URL('../node_modules/.bin/eslint', import.meta.url).pathname;
  if (!fs.existsSync(eslintBin)) {
    r.warn('no-undef', 'eslint 를 찾지 못해 정적 검사를 건너뛰었습니다(npm install 필요)');
  } else {
    const run = spawnSync(eslintBin, ['-c', 'qa-gate/eslint-nodef.config.mjs', 'src/**/*.{js,jsx}'], {
      cwd: new URL('..', import.meta.url).pathname,
      encoding: 'utf8',
      env: { ...process.env, PATH: `${new URL('../node_modules/.bin', import.meta.url).pathname}:${process.env.PATH || ''}` },
    });
    const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
    if (run.status === 0) {
      console.log('   src 전체 0건 (정의되지 않은 변수 없음)');
    } else {
      const lines = out.split('\n').filter((l) => /error/i.test(l)).slice(0, 12);
      r.fail('no-undef', `정의되지 않은 변수 의심 ${lines.length ? `— ${lines.join(' / ')}` : ''}`);
    }
  }
}

console.log('== 11) 🏆 학습 보상(스트릭·별·꾸미기·리그·30일 완주) 회귀 테스트');
{
  // 2026-12-28 신규 — rewards.js 순수 로직 + i18n 10개 언어 + 배선 정적 검사(qa-gate/rewards-tests.mjs)
  const run = spawnSync(process.execPath, ['qa-gate/rewards-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /회귀 테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^🏆 /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗/.test(l)).slice(0, 8);
    r.fail('학습 보상', `회귀 테스트 실패 — ${lines.join(' / ') || 'rewards-tests.mjs 확인'}`);
  }
}

console.log('== 12) 👾 몬스터 단어 막기 (Word Defense) 정식 탑재 회귀 테스트');
{
  // 2026-12-28 신규 — 문제은행(시제 45 + 뜻 66 · 정답 정확히 1개) + 순수 엔진 + i18n 10개 언어 + 배선·유료 API 0원 정적 검사
  const run = spawnSync(process.execPath, ['qa-gate/word-defense-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /회귀 테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^👾 /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗/.test(l)).slice(0, 8);
    r.fail('몬스터 단어 막기', `회귀 테스트 실패 — ${lines.join(' / ') || 'word-defense-tests.mjs 확인'}`);
  }
}

console.log('== 13) 🧩🌧️ 링고 매치 · 링고 클릭: 워드 레인 정식 탑재 회귀 테스트');
{
  // 2026-12-28 신규 — 게임 HTML 2종 · MP3 138개 · BGM/덕킹 · 확인 모달 · 보상/통합 이력 · i18n 10개 언어 · SW v1.1.62+
  const run = spawnSync(process.execPath, ['qa-gate/lingo-games-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /회귀 테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^🧩 /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗/.test(l)).slice(0, 8);
    r.fail('링고 매치·워드 레인', `회귀 테스트 실패 — ${lines.join(' / ') || 'lingo-games-tests.mjs 확인'}`);
  }
}

console.log('== 14) 🧭 2027 Wave 2 (학습 내비게이션 · 플로팅 가림 · 모집일 통일 · 영어 잔존 · BGM 3배) 회귀 테스트');
{
  // 2026-12-28 신규 — 학습 내비게이션 순수 로직 + fabVisibility + bgmEngine/bgmRoute + i18n p25 + 배선 정적 검사
  const run = spawnSync(process.execPath, ['qa-gate/wave2-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /회귀 테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^🧭 /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗/.test(l)).slice(0, 8);
    r.fail('2027 Wave 2', `회귀 테스트 실패 — ${lines.join(' / ') || 'wave2-tests.mjs 확인'}`);
  }
}

console.log('== 15) 📈🎓 2027 Wave 3-B (레벨테스트 Pre/Mid/Post · 반배정 · 연구 동의 · 나의 향상 그래프) 회귀 테스트');
{
  // 2026-12-28 신규 — KC2027-STD-V1 시험지 · 채점 · 단계 · 향상그래프 집계 · 연구 저장 writer · i18n p26 · 배선 정적 검사
  const run = spawnSync(process.execPath, ['qa-gate/wave3b-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /회귀 테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^📈🎓 /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗/.test(l)).slice(0, 8);
    r.fail('2027 Wave 3-B', `회귀 테스트 실패 — ${lines.join(' / ') || 'wave3b-tests.mjs 확인'}`);
  }
}

console.log('== 16) 🎡 한글 소리 룰렛 (가나다 휠) 정식 탑재 회귀 테스트');
{
  // 2026-12-28 신규 — 게임 HTML(MP3 140개 base64) · 3모드(자유/퀴즈/따라하기) · 140칸 도장판 · Firestore 동기화 · BGM · i18n 10개 언어 · SW v1.1.66+
  const run = spawnSync(process.execPath, ['qa-gate/hangul-roulette-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /회귀 테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^🎡 /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗/.test(l)).slice(0, 8);
    r.fail('한글 소리 룰렛', `회귀 테스트 실패 — ${lines.join(' / ') || 'hangul-roulette-tests.mjs 확인'}`);
  }
}

console.log('== 17) 📊 관리자 「전체 학생 통합 이력 (5대 앱 합산)」 회귀 테스트');
{
  // 2026-12-29 신규 — 학생별 합산 · 5대 앱 미니 칸 · 한글 도장 N/140 · Pre/Mid/Post + 향상폭 · 연구 동의 · 경고 단계
  //                  · 필터 6종 · 정렬 4종 · CSV(UTF-8 BOM) · 읽기 전용(쓰기 0) · 배선(#/admin?section=unified-history) · SW v1.1.67
  const run = spawnSync(process.execPath, ['qa-gate/unified-history-admin-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /회귀 테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^📊 /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗/.test(l)).slice(0, 8);
    r.fail('전체 학생 통합 이력 (5대 앱 합산)', `회귀 테스트 실패 — ${lines.join(' / ') || 'unified-history-admin-tests.mjs 확인'}`);
  }
}

console.log("== 18) 🎓 레벨별 주 3회 × 60분 자동 수업 + ⭐ 후기 + 🎬 게임 영상 숙제 + 관리자 분석 회귀 테스트");
{
  // 2026-12-29 신규 — 60분 5단계 플랜 · KC2027-STD-V1 레벨 감지 · Day 1/2/3 로테이션 · 별점 후기·영상 링크·동의(기본 false)
  //                  · 5가지 핵심 실력 · 12주 마일스톤 · 관리자 궤적 SVG·실력 분포·🚦신호등·Drawer·후기 피드 · i18n p28 · SW v1.1.68
  const run = spawnSync(process.execPath, ['qa-gate/class60-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /회귀 테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^🎓 /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗|Error/.test(l)).slice(0, 8);
    r.fail('주 3회 × 60분 자동 수업', `회귀 테스트 실패 — ${lines.join(' / ') || 'class60-tests.mjs 확인'}`);
  }
}

console.log("== 19) 🎬 2027 시작 안내 영상(90초) 배너 회귀 테스트");
{
  // 2026-12-29 신규 — 마이페이지 최상단 안내 영상 배너 · p29 i18n ko/en · 1탭 Drive 링크 · 언어 토글 · SW v1.1.69
  const run = spawnSync(process.execPath, ['qa-gate/onboarding-video-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /회귀 테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^🎬 /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗|Error/.test(l)).slice(0, 8);
    r.fail('2027 시작 안내 영상 배너', `회귀 테스트 실패 — ${lines.join(' / ') || 'onboarding-video-tests.mjs 확인'}`);
  }
}

console.log("== 20) 🇲🇲 미얀마 2027 전용 모집·신청 페이지 (#/recruit-mm) 회귀 테스트");
{
  // 2026-12-30 신규 — p31.mm.* (my·ko·en) · 등록민간자격 법적 경계(2022-005474 · 공인 아님 · 취업 약속 아님)
  //                  · track:"myanmar_2027" · src:"mm" · lang:"my" 태그 · /recruit-2027 무손상 · SW v1.1.79
  // 2026-12-30 — ⏰ 마감 2027-01-10 연장 · 🇲🇲 미얀마 별도 집계(관리자 카드·1탭 필터 · 공개 실시간 숫자)
  // 2026-12-30 — 🛠️ v1.1.80 #/recruit-mm 전역 언어 오염 긴급 수리 (pageLang 로컬 상태 · 전역 setLanguage 0 · localStorage 언어 키 유지)
  // 2026-12-30 — 🏅 v1.1.81 선별 발급·동기 부여 공지 카드 (boost 3키 · 자격증 섹션 상단 · SW v1.1.81)
  const run = spawnSync(process.execPath, ['qa-gate/myanmar2027-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /회귀 테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^🇲🇲 /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗|Error/.test(l)).slice(0, 8);
    r.fail('미얀마 2027 모집 페이지', `회귀 테스트 실패 — ${lines.join(' / ') || 'myanmar2027-tests.mjs 확인'}`);
  }
}

console.log("== 21) 🏅 「아무나 받지 못하는 자격증」 선별 발급·동기 부여 공지 카드 회귀 테스트");
{
  // 2026-12-30 신규 — #/recruit-mm(p31.mm.boost* 3개 언어) · #/recruit-2027(p12.recruit.boost* 10개 언어) · /cert/ 정합성
  //                  · 법적 경계(2022-005474 · pqi.or.kr · 공인 아님 · 취업 약속 아님) · 금지 표현 0 · SW v1.1.81
  const run = spawnSync(process.execPath, ['qa-gate/cert-boost-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /회귀 테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^🏅 /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗|Error/.test(l)).slice(0, 8);
    r.fail('자격증 선별 발급 공지 카드', `회귀 테스트 실패 — ${lines.join(' / ') || 'cert-boost-tests.mjs 확인'}`);
  }
}

console.log("== 22) 💼 취업센터 경기데이터드림 실측 데이터 · 상단 4탭 회귀 테스트");
{
  // 2026-12-30 신규 — auto.json(외국인 채용 86건) · support.json(지원정책·비자·교원 14건) · centers.json(센터 45곳 · 대표자/센터장 실명 0)
  //                  · 상단 4탭(외국인 채용 · 지원정책·비자·교원 · 외국인·다문화 센터 · 해외·원격 공식 링크) · 시군 필터
  //                  · 키 노출 0%(openapi.gg.go.kr·KEY= 없음) · 기존 법적 고지 유지 · 금지어 0 · SW v1.1.83
  const run = spawnSync(process.execPath, ['qa-gate/career-center-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /회귀 테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^💼 /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗|Error/.test(l)).slice(0, 8);
    r.fail('취업센터 경기데이터드림 4탭', `회귀 테스트 실패 — ${lines.join(' / ') || 'career-center-tests.mjs 확인'}`);
  }
}

console.log("== 23) ✨ 듀오링고식 첫 화면 · 2027 학생 화면 「다음 1단계」 강조 회귀 테스트");
{
  // 2027-01-01 신규 — 첫 화면 큰 버튼 1개(▶ 지금 1분 게임 해 보기) + 보조 링크 1개(2027 학생 로그인) · [전체 게임·메뉴 보기] 접힘 안에 기존 카드/메뉴 100% 보존
  //                  · p30·p28 10개 언어(빈 값 0 · EN 한글 누출 0) · Class60Section 다음 1단계만 next 강조 + 완료 ✓ · 5단계 후기 폼 접힘 · SW v1.1.93
  const run = spawnSync(process.execPath, ['qa-gate/duolingo-home-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /회귀 테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^✨ /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗|Error/.test(l)).slice(0, 8);
    r.fail('듀오링고식 첫 화면·다음 1단계', `회귀 테스트 실패 — ${lines.join(' / ') || 'duolingo-home-tests.mjs 확인'}`);
  }
}

console.log("== 24) 🔐 Google 로그인 팝업 우회 · 인앱 주소 복사 배너 · 🔗 다음 1판 바로 하기 회귀 테스트");
{
  // 2027-01-01 신규 — 중복 팝업 in-flight 가드 · 취소는 신고 0(조용한 안내 + 무료 게임 링크) · popup-blocked → signInWithRedirect + getRedirectResult 복귀
  //                  · 카카오톡·인스타·페북·왓츠앱·라인 인앱 배너(1탭 주소 복사) · p32.googleAuth 10개 언어 · 게임 5종 결과/완료에 [다음 1판 바로 하기 ▶] · SW v1.1.94
  const run = spawnSync(process.execPath, ['qa-gate/google-auth-chain-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /회귀 테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^🔐 /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗|Error/.test(l)).slice(0, 8);
    r.fail('Google 로그인 우회·다음 1판 연결', `회귀 테스트 실패 — ${lines.join(' / ') || 'google-auth-chain-tests.mjs 확인'}`);
  }
}

console.log("== 25) 🧪 뮤즈 자동검수 2027-01-01 FAIL 3건 수리 회귀 테스트(대결 문항·완료 화면·국기 목록)");
{
  // 2027-01-01 신규 — s036 “___ 가져다 주세요.” (음식을 우리 집까지) · 대결 완료 화면 방 코드/문제 수 0 방지 · 국기 라벨 로마자 영문명
  const run = spawnSync(process.execPath, ['qa-gate/muse0101-fixes-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /회귀 테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^🧪 /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗|Error/.test(l)).slice(0, 8);
    r.fail('뮤즈 FAIL 3건 수리', `회귀 테스트 실패 — ${lines.join(' / ') || 'muse0101-fixes-tests.mjs 확인'}`);
  }
}

console.log("== 26) 🍚 싸이월드 레트로 픽셀 미니룸 1단계 회귀 테스트(에셋·쌀알 적립·미니 퀴즈·손맛 연출·모바일)");
{
  // 2027-01-01 신규 — v1.1.95 → v1.1.96 · #/miniroom · #/miniroom/:roomId · 공개 명단 익명 23명(개인정보 0) · 쌀알 🍚 전용 무료 포인트(현금 전환 불가)
  //                  · 레벨 5단계(새싹·도전자·대화러·유창러·한국어 도사) · 적립 6가지 · ⚡ 1문제 +10🍚 · canvas-confetti·CSS 모션·Web Audio 효과음
  //                  · v1.1.96 미니미 자동 산책·터치 이동 + 소품 디테일 모션(라면 김·시바 Zzz·조명 glow·화분 살랑·태극기 팔랑)
  const run = spawnSync(process.execPath, ['qa-gate/miniroom-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /회귀 테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^🍚 /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗|Error/.test(l)).slice(0, 8);
    r.fail('싸이월드 레트로 픽셀 미니룸', `회귀 테스트 실패 — ${lines.join(' / ') || 'miniroom-tests.mjs 확인'}`);
  }
}

console.log("== 27) 🏘️ 코리언클릭 타운 2단계 회귀 테스트(마을 지도·6곳 포털·현관문·조이스틱·롤플레잉 +15/-5🍚·은행·학교 · SW v1.1.97)");
{
  // 2027-01-01 신규 — v1.1.97 · #/town(ZEP 스타일 픽셀 마을) · 내 미니룸 현관문 포털 + 조이스틱/방향키 걷기
  //                  · 카페/편의점/병원 한국어 말하기(무료 마이크 Web Speech + 텍스트·보기 폴백) · 성공 +15🍚 / 아쉬움 -5🍚(0 아래로 안 내려감)
  //                  · 쌀알 은행(출석·레벨·쌀알·기록) · 학교 학습 게임 직통 · 기존 miniroom 기능 100% 보존 · 서버 0 · ₩0
  const run = spawnSync(process.execPath, ['qa-gate/town-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /회귀 테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^🏘️ /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗|Error/.test(l)).slice(0, 8);
    r.fail('코리언클릭 타운 2단계', `회귀 테스트 실패 — ${lines.join(' / ') || 'town-tests.mjs 확인'}`);
  }
}

console.log("== 28) 🚶 2D 스프라이트 걷기·원근·깊이·문 전환 회귀 테스트(스프라이트 시트·발끝 지면선·문 높이 비율·충돌·전환 연출 · SW v1.1.98)");
{
  // 2027-01-01 신규 — v1.1.98 · sprite-hanbok/sprite-hoodie.png(5열×4행) · 접지 그림자 · y 보간 원근 스케일
  //                  · y 깊이 정렬(내 방 소품·마을 분수대/나무) · 건물·분수대 충돌 + 벽 미끄러짐 · 문 페이드+확대 전환 · ₩0
  const run = spawnSync(process.execPath, ['qa-gate/walk-motion-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^🚶 /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗|Error/.test(l)).slice(0, 8);
    r.fail('걷기 모션·원근·문 전환', `회귀 테스트 실패 — ${lines.join(' / ') || 'walk-motion-tests.mjs 확인'}`);
  }
}

console.log("== 29) 🏙️ 미니 서울 (Mini Seoul) v1.3.1 회귀 테스트(단독 앱 설치 /mini-seoul/ · 따라다니는 강아지 · 강아지샵 · 소품가게 · 8곳 문 진입 수리 · 저장 하위 호환 · SW v1.3.1)");
{
  // 2027-01-02 신규 — v1.3.0 · /mini-seoul/ 단독 PWA(매니페스트·아이콘·[앱 설치] 버튼·홈 간판 버튼) · 이름표 미니 서울 통일
  //                  · 말티즈·치와와 스프라이트(5열×4행) 0.35초 지연 따라오기 · 강아지샵(petshop)/소품가게(propstore) 미션+입양·간식·동행·사고팔기 · ₩0 · Firestore 변경 0
  const run = spawnSync(process.execPath, ['qa-gate/mini-seoul-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /회귀 테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^🏙️ /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗|Error/.test(l)).slice(0, 8);
    r.fail('미니 서울 v1.3.1', `회귀 테스트 실패 — ${lines.join(' / ') || 'mini-seoul-tests.mjs 확인'}`);
  }
}

console.log("== 30) 🏪 미니 서울 v1.3.2 회귀 테스트(실내 7곳 자유 탐험 · 질문 탭 8개 확장 · 상단 바 잘림 수리 · +5🍚)");
{
  // 2027-01-02 신규 — 편의점·카페·병원·강아지샵·소품가게 3→8 · 은행·학교 0→7 시나리오 · 핫스팟(물건·시설) 터치 학습
  //                  · cover 상자 좌표 계산 · 하루 1번 +5🍚 · 상단 바 흐름 배치/스크롤 잠금 · SW v1.3.2 · ₩0
  const run = spawnSync(process.execPath, ['qa-gate/town-explore-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /회귀 테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^🏪 /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗|Error/.test(l)).slice(0, 8);
    r.fail('미니 서울 v1.3.2 자유 탐험', `회귀 테스트 실패 — ${lines.join(' / ') || 'town-explore-tests.mjs 확인'}`);
  }
}

console.log("== 31) 🚇 미니 서울 v2.0.0 회귀 테스트(홍대 6곳 · 지하철 구역 이동 · 내 방 3개 · 소품 바닥 고정 · SW v2.0.0)");
{
  // 2027-01-02 신규 — v2.0.0: 지하철 이동 틀(익선동·홍대·남산/경복궁 곧 오픈) · 홍대 지도/실내 6곳 미션 36·핫스팟 36 · BFS 문 앞 도달 · 내 방 3개(침실/옥상)
  //                  · 분홍 쿠션 붕 뜸 수리(clampPropToFloor) · 방마다 소품 배치(roomPlaced) · ₩0 · Firestore 변경 0
  const run = spawnSync(process.execPath, ['qa-gate/mini-seoul-v200-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /회귀 테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^🚇 /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗|Error/.test(l)).slice(0, 8);
    r.fail('미니 서울 v2.0.0 홍대·지하철·내 방 3개', `회귀 테스트 실패 — ${lines.join(' / ') || 'mini-seoul-v200-tests.mjs 확인'}`);
  }
}

console.log("== 32) 🎤 미니 서울 v2.1.0 말로 이동하기 회귀 테스트(음성 명령 파서 14곳 · BFS 보행 · +5🍚 하루 1회 · 폴백 패널 · SW v2.1.0)");
{
  // 2027-01-02 신규 — v2.1.0: 🎤 가자! 버튼(조이스틱 옆) · 무료 Web Speech API(ko-KR · ₩0) · 폴백 직접 입력/칩 패널
  //                  · voiceNav:{day,got[]} 장소별 하루 1회 +5🍚 · 익선동 8 + 홍대 6 + 구역 전환 · 다른 동네 자동 전환 보행 · 서버 0
  const run = spawnSync(process.execPath, ['qa-gate/town-voice-nav-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /회귀 테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^🎤 /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗|Error/.test(l)).slice(0, 8);
    r.fail('미니 서울 v2.1.0 말로 이동하기', `회귀 테스트 실패 — ${lines.join(' / ') || 'town-voice-nav-tests.mjs 확인'}`);
  }
}

console.log("== 33) 🗼🏯 미니 서울 v2.2.0 회귀 테스트(남산·경복궁 오픈 + 홍대 랜드마크 + 말로 이동 26곳 + 듣기 TTS 수리 · SW v2.2.0)");
{
  // 2027-01-02 신규 — v2.2.0: 남산 6곳·경복궁 6곳 오픈(지도 2장 · 실내 12장 · 미션 72 · 핫스팟 72) · 홍대 9번출구 아치 보강
  //                  · 말로 이동 26곳+구역 4곳 · 🔊 speakKorean 수리(70ms 지연·resume·ko-KR 음성·GC 참조·안내 토스트) · 서버 0
  const run = spawnSync(process.execPath, ['qa-gate/mini-seoul-v220-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /회귀 테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^🗼🏯 /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗|Error/.test(l)).slice(0, 8);
    r.fail('미니 서울 v2.2.0 남산·경복궁·홍대 랜드마크·듣기 TTS', `회귀 테스트 실패 — ${lines.join(' / ') || 'mini-seoul-v220-tests.mjs 확인'}`);
  }
}

console.log("== 34) 🧠 미니 서울 v2.3.0 회귀 테스트(오답 맞춤 학습 · 보상 차감 없음 · 🎲 Lv.2 랜덤 변형 · localStorage kcf_town_mastery_v1 · SW v2.3.0)");
{
  // 2027-01-02 신규 — v2.3.0: 시도별 보상 10→6→3→연습 0🍚(차감 없음 · Lv.2 ×1.5) · 틀린 문제 ⭐ 우선 재출제 · 첫 시도 정답 2번 연속 🎓 마스터 · +2일/+7일 복습
  //                  · Lv.2 랜덤 변형 33개 상황(물건·개수·온도·가격) · 질문 탭 스티커·한 줄 요약·보상 미리보기 알약 · 서버 0 · ₩0
  const run = spawnSync(process.execPath, ['qa-gate/mini-seoul-v230-mastery-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /회귀 테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^🧠 /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗|Error/.test(l)).slice(0, 8);
    r.fail('미니 서울 v2.3.0 오답 맞춤 학습·보상·Lv.2 랜덤 변형', `회귀 테스트 실패 — ${lines.join(' / ') || 'mini-seoul-v230-mastery-tests.mjs 확인'}`);
  }
}

console.log("== 35) 🚶 미니 서울 v2.3.1 회귀 테스트(바닥 터치 이동 Tap-to-Walk · 분수대·나무 아바타 가림 수리 · 가림 예약 칸 · SW v2.3.1)");
{
  // 2027-01-02 신규 — v2.3.1: 바닥 톡 → BFS 경로 보행(townTap.js planTownTapWalk) · 막힌 곳은 반경 7 안 가장 가까운 설 수 있는 칸으로 스냅 · 도착지 파스텔 리플
  //                  · 조이스틱·🎤 가자!·문 입장 즉시 취소 · 분수대·나무 실루엣을 몸 크기만큼 부풀린 가림 예약 칸(TOWN_OCCLUDER_BLOCKS) → 물동이 옆에서 몸이 가려지던 자리 막음 · ₩0
  const run = spawnSync(process.execPath, ['qa-gate/mini-seoul-v231-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /회귀 테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^🚶 /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗|Error/.test(l)).slice(0, 8);
    r.fail('미니 서울 v2.3.1 바닥 터치 이동·분수대 가림 수리', `회귀 테스트 실패 — ${lines.join(' / ') || 'mini-seoul-v231-tests.mjs 확인'}`);
  }
}

console.log("== 36) 📤 미니 서울 v2.3.2 회귀 테스트(/town 공유 버튼 1개 · 한·영 자동 문구 · OS 공유 시트/링크 복사 · SW v2.3.2)");
{
  // 2027-01-02 신규 — v2.3.2: 성헌님 제보("미니서울 앱은 공유버튼이 없어") → 상단 바 제목 줄 [📤 공유 / 📤 Share]
  //                  · 공유 주소 https://malmoonclick.com/mini-seoul/?from=town_share(라이브 200 · /mini-seoul/ → #/town 리다이렉트가 ?from 유지 · fromTag 유입 추적)
  //                  · navigator.share 지원 기기 OS 공유 시트 · PC 등은 clipboard.writeText→execCommand 폴백 + 복사 토스트 · 서버 0 · 유료 API 0
  const run = spawnSync(process.execPath, ['qa-gate/mini-seoul-v232-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /회귀 테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^📤 /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗|Error/.test(l)).slice(0, 8);
    r.fail('미니 서울 v2.3.2 공유 버튼', `회귀 테스트 실패 — ${lines.join(' / ') || 'mini-seoul-v232-tests.mjs 확인'}`);
  }
}

console.log("== 37) 📱 미니 서울 v2.3.3 회귀 테스트(아이폰 듣기 TTS 묵음 수리 · iOS 동기 speak · Android 70ms 유지 · SW v2.3.3)");
{
  // 2027-01-03 신규 — v2.3.3: iPhone iOS 18.7 Safari 제보("미니 서울에서 듣기를 눌러도 소리가 안 나요") → v2.2.0 의 70ms 지연·voiceschanged 대기가
  //                  iOS WebKit 사용자 제스처를 끊어 묵음이 된 회귀 수리 — iOS 는 지연 0·대기 0 으로 같은 틱 speak · Android·PC 는 v2.2.0 그대로
  const run = spawnSync(process.execPath, ['qa-gate/mini-seoul-v233-tests.mjs'], {
    cwd: new URL('..', import.meta.url).pathname,
    encoding: 'utf8',
  });
  const out = `${run.stdout || ''}${run.stderr || ''}`.trim();
  if (run.status === 0) {
    const last = out.split('\n').filter((l) => /회귀 테스트:/.test(l)).pop() || '통과';
    console.log(`   ${last.replace(/^📱 /, '')}`);
  } else {
    const lines = out.split('\n').filter((l) => /✗|Error/.test(l)).slice(0, 8);
    r.fail('미니 서울 v2.3.3 아이폰 듣기 TTS', `회귀 테스트 실패 — ${lines.join(' / ') || 'mini-seoul-v233-tests.mjs 확인'}`);
  }
}

reportAndExit(r, { title: '말문클릭(korean-click-flow) 배포 전 차단기' });
