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
import {
  makeReporter, scanText, checkChoice, makeUniqueGuard, gateMazeCells, reportAndExit,
} from './lib-gate.mjs';
import {
  KOREAN_ESCAPE_TYPING, KOREAN_ESCAPE_ORDER,
} from '../src/data/koreanEscapeMissions.js';
import { KOREAN_ESCAPE_QUESTIONS } from '../src/data/koreanEscapeQuestions.js';
import { isMissionCorrect, normalizeAnswer } from '../src/lib/escapeMissions.js';
import { ESCAPE_COURSES, buildEscapeLevel, verifyEscapeReachability, escapeCourse } from '../src/lib/escapeMaze.js';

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

if (!process.env.SKIP_MAZE) {
  console.log(`== 5) 미로 도달성 (코스 ${ESCAPE_COURSES.length} × 시드 ${SEEDS})`);
  const maze = gateMazeCells(r, {
    courses: ESCAPE_COURSES, buildLevel: buildEscapeLevel, verifyReachability: verifyEscapeReachability,
    courseOf: escapeCourse, seeds: SEEDS,
  });
  console.log(`   ${maze.checked}판 검사 · 길을 뚫어 고친 판 ${maze.repaired}`);
}

reportAndExit(r, { title: '말문클릭(korean-click-flow) 배포 전 차단기' });
