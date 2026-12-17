#!/usr/bin/env node
/**
 * question-review.mjs — 새 문항 2중 검수 (말문클릭)
 *
 * 문항을 새로 추가·수정할 때 반드시 두 단계를 통과시킨다.
 *   1단계 구조 검사 : 필수 값 · 보기 4개 · 보기 중복 · 정답 1개 · 빈칸 표시
 *   2단계 문맥 검사 : 한글 활용 오타 · 언어 혼용 · 보기 품기 · 정답 노출 · 문장 중복
 *
 * 쓰는 법
 *   node scripts/question-review.mjs                 # 저장소의 기본 문제은해 전수 검사
 *   node scripts/question-review.mjs 새문항.json      # 새 문항 파일 검사
 *   node scripts/question-review.mjs 새문항.csv       # CSV(문제,보기1,보기2,보기3,보기4,정답) 검사
 *
 * 종료 코드 0 = 통과, 1 = 실패(저장하면 안 됨)
 */
import fs from 'node:fs';
import path from 'node:path';
import { makeReporter, checkOptionHygiene, checkLanguageMix } from '../qa-gate/lib-gate.mjs';

const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

/** 한 문항 — 1단계 구조 검사 */
function stage1(r, q, where) {
  if (!norm(q.question || q.prompt || q.sentence || q.q)) r.fail(`${where} 1단계`, '문제 문장이 비어 있음');
  const options = q.options || q.choices || [];
  if (!Array.isArray(options) || options.length !== 4) {
    r.fail(`${where} 1단계`, `보기가 4개가 아님(${Array.isArray(options) ? options.length : 0})`);
    return;
  }
  if (options.some((o) => !norm(o))) r.fail(`${where} 1단계`, '빈 보기가 있음');
  const normed = options.map(norm);
  if (new Set(normed).size !== normed.length) r.fail(`${where} 1단계`, '같은 보기가 두 번 있음');
  const answer = norm(q.answer || q.key);
  if (!answer) r.fail(`${where} 1단계`, '정답이 비어 있음');
  else if (normed.filter((o) => o === answer).length !== 1) {
    r.fail(`${where} 1단계`, `정답이 보기에 정확히 1개가 아님(${normed.filter((o) => o === answer).length}개)`);
  }
}

/** 한 문항 — 2단계 문맥 검사 */
function stage2(r, q, where) {
  const options = q.options || q.choices || [];
  const answer = norm(q.answer || q.key);
  const spelling = /바른 표기|맞춤법|틀린 표기|틀렸/.test(`${q.question || q.prompt || q.q || ''} ${q.why || q.explanation || ''}`);
  checkOptionHygiene(r, { where: `${where} 2단계`, options, answer, lang: 'ko', allowTypos: spelling });
  checkLanguageMix(r, { where: `${where} 2단계`, label: '정답', text: answer, site: 'ko' });
  options.filter((o) => norm(o) !== answer).forEach((o, i) => {
    checkLanguageMix(r, { where: `${where} 2단계`, label: `보기${i + 1}`, text: o, site: 'ko', error: false });
  });
}

function reviewItems(items, label) {
  const r = makeReporter(`문항 검수 ${label}`);
  const seen = new Map();
  items.forEach((q, i) => {
    const where = `${label}[${i + 1}]`;
    stage1(r, q, where);
    stage2(r, q, where);
    const prompt = norm(q.question || q.prompt || q.sentence || q.q);
    if (prompt) {
      if (seen.has(prompt)) r.warn(where, `같은 문제 문장이 이미 있음: "${prompt.slice(0, 40)}"`);
      else seen.set(prompt, where);
    }
  });
  return r;
}

function parseCsv(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  return lines.map((line) => {
    const parts = [] ; let cur = ''; let quoted = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') { quoted = !quoted; continue; }
      if (ch === ',' && !quoted) { parts.push(cur); cur = ''; continue; }
      cur += ch;
    }
    parts.push(cur);
    return {
      question: parts[0], options: parts.slice(1, 5), answer: parts[5],
    };
  });
}

const arg = process.argv[2];
let items = [];
let label = '기본 문제은행';

if (arg) {
  const abs = path.resolve(arg);
  if (!fs.existsSync(abs)) {
    console.error(`파일을 찾을 수 없습니다: ${arg}`);
    process.exit(1);
  }
  const text = fs.readFileSync(abs, 'utf8');
  label = path.basename(abs);
  if (/\.csv$/i.test(arg)) items = parseCsv(text);
  else {
    const parsed = JSON.parse(text);
    items = Array.isArray(parsed) ? parsed : (parsed.items || parsed.questions || []);
  }
} else {
  const banks = JSON.parse(fs.readFileSync(new URL('../src/api/content/banks.json', import.meta.url), 'utf8'));
  for (const level of Object.keys(banks.sentences || {})) {
    for (const row of banks.sentences[level]) {
      items.push({
        question: row.sentence,
        options: [row.key, ...(row.wrongs || [])],
        answer: row.key,
        why: row.meaning,
      });
    }
  }
}

if (items.length === 0) {
  console.error('검사할 문항이 없습니다.');
  process.exit(1);
}

const r = reviewItems(items, label);
console.log(`\n📋 2중 검수 — ${label} · ${items.length}문항`);
console.log(`   1단계 구조 · 2단계 문맥 검사 완료`);
console.log(`   ERROR ${r.problems.length}건 · WARN ${r.warnings.length}건`);
if (r.warnings.length) {
  r.warnings.slice(0, 15).forEach((w) => console.log('   ⚠️ ', w));
}
if (r.problems.length) {
  r.problems.slice(0, 30).forEach((p) => console.log('   ❌ ', p));
  console.log('\n❌ 검수 실패 — 이 문항은 저장하지 마세요.');
  process.exit(1);
}
console.log('✅ 2중 검수 통과 — 저장해도 좋습니다.');
