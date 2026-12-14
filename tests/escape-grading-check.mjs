/**
 * escape-grading-check.mjs — 방탈출 채점(한글 자모 NFD/NFC) 회귀 검사
 *
 *   node tests/escape-grading-check.mjs
 *
 * 성헌님 제보(2026-12-14): '크다 · 과거 · 습니다체' 에 정확히 "컸습니다" 를 입력했는데 오답.
 * 원인: 아이폰·갤럭시 자판이 조합 중인 글자를 NFD(ㅋㅓㅆ습니다)로 넘겨 NFC(컸습니다)와 달랐다.
 */
import assert from 'node:assert/strict';
import { isTypingCorrect, isOrderCorrect, normalizeAnswer } from '../src/lib/escapeMissions.js';

let pass = 0;
const ok = (name, fn) => {
  fn();
  pass += 1;
  console.log(`PASS  ${name}`);
};

const nfd = (s) => s.normalize('NFD');

ok('완성형(NFC) 정답', () => {
  assert.equal(isTypingCorrect({ type: 'typing', answer: '컸습니다' }, '컸습니다'), true);
});

ok('자모 분리(NFD) 정답도 정답', () => {
  assert.equal(isTypingCorrect({ type: 'typing', answer: '컸습니다' }, nfd('컸습니다')), true);
});

ok('정답을 NFD 로 적어 둔 문제도 정답', () => {
  assert.equal(isTypingCorrect({ type: 'typing', answer: nfd('하지 않았어요') }, '하지 않았어요'), true);
});

ok('문장 나열 칩이 NFD 여도 정답', () => {
  assert.equal(isOrderCorrect({ type: 'order', answer: '저는 학교에 갑니다' }, ['저는', nfd('학교에'), '갑니다']), true);
});

ok('앞뒤 공백·문장부호·대소문자 무시', () => {
  assert.equal(isTypingCorrect({ type: 'typing', answer: 'I went home.' }, '  i went home '), true);
});

ok('보이지 않는 문자(ZWSP) 섞여도 정답', () => {
  assert.equal(normalizeAnswer('컸\u200B습니다'), normalizeAnswer('컸습니다'));
});

ok('틀린 답은 오답', () => {
  assert.equal(isTypingCorrect({ type: 'typing', answer: '컸습니다' }, nfd('컷습니다')), false);
  assert.equal(isTypingCorrect({ type: 'typing', answer: '컸습니다' }, ''), false);
  assert.equal(isOrderCorrect({ type: 'order', answer: '저는 학교에 갑니다' }, ['학교에', '저는', '갑니다']), false);
});

console.log(`\n✅ ${pass}항목 통과`);
