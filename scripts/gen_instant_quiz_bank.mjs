#!/usr/bin/env node
/**
 * gen_instant_quiz_bank.mjs — 첫 화면 "로그인 없이 1문제 바로 풀기" 전용 초소형 문제은행 생성기
 *
 *   node scripts/gen_instant_quiz_bank.mjs
 *
 * 원본: public/content/kcf-bank/fill_blank.json · beginner 100문항(말문클릭 기존 문제은행 · 초급/생활 한국어).
 *  · 첫 화면(above the fold)에서 빈칸 채우기 1문제 + 보기 4개를 즉시 보여 주려면 514KB 짜리 fill_blank.json 전체를
 *    받을 수 없다 → beginner 100문항만 뽑아 ~30KB 짜리 public/content/kcf-bank/instant_quiz.json 으로 만든다.
 *  · 보기 순서는 원본 그대로 [정답, 오답…] 로 두고, 화면에서는 choiceSpread.js 의 Fisher–Yates(시드) 로 섞는다.
 *  · 이 파일은 qa-gate/gate.mjs 가 다시 계산해 원본과 일치하는지(문항 수·정답·보기·빈칸) 검사한다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'public/content/kcf-bank/fill_blank.json');
const OUT = path.join(ROOT, 'public/content/kcf-bank/instant_quiz.json');

/** 원본 beginner 행 → 첫 화면 즉시 퀴즈 문항 */
export function toInstantQuestion(row) {
  const sentence = String(row?.sentence ?? '').trim();
  const key = String(row?.key ?? '').trim();
  const wrongs = (Array.isArray(row?.wrongs) ? row.wrongs : []).map((w) => String(w ?? '').trim()).filter(Boolean);
  if (!sentence || !key) throw new Error(`빈 문장/정답: ${row?.code}`);
  if (!sentence.includes(key)) throw new Error(`문장에 정답이 없음: ${row?.code}`);
  const prompt = sentence.replace(key, '___');
  const tail = String(row?.code ?? '').split('_').filter(Boolean).pop() || String(row?.code ?? '');
  return {
    id: `iq_${tail}`,
    code: String(row?.code ?? ''),
    prompt,
    full: sentence,
    options: [key, ...wrongs],
    answer: key,
    hintKo: String(row?.hint ?? '').trim(),
    hintEn: String(row?.meaning ?? '').trim(),
  };
}

export function buildInstantBank() {
  const raw = JSON.parse(fs.readFileSync(SRC, 'utf8'));
  const beginner = Array.isArray(raw?.beginner) ? raw.beginner : [];
  const questions = beginner.map(toInstantQuestion);
  return {
    version: 1,
    source: 'public/content/kcf-bank/fill_blank.json · beginner 100문항 (말문클릭 기존 초급/생활 한국어 문제은행)',
    generatedBy: 'scripts/gen_instant_quiz_bank.mjs',
    count: questions.length,
    questions,
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const bank = buildInstantBank();
  // 첫 화면에서 바로 받는 파일이라 공백 없이 저장한다(전송 크기 최소).
  fs.writeFileSync(OUT, JSON.stringify(bank));
  const kb = (fs.statSync(OUT).size / 1024).toFixed(1);
  console.log(`✅ instant_quiz.json — ${bank.count}문항 · ${kb}KB → ${path.relative(ROOT, OUT)}`);
}
