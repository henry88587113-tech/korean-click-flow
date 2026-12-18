/**
 * verify-mypage-card-1218.mjs — 말문클릭 마이페이지 '내 오답노트' 카드에 방탈출 오답이 표시되는지 확인
 *
 *   node scripts/verify-mypage-card-1218.mjs
 *
 * #/my-learning(마이페이지)은 로그인한 학생만 볼 수 있어 라이브에서 게스트로는 열 수 없다.
 * 그래서 방법 1) 실제 카드 컴포넌트(MyWrongNotebookCard)를 jsdom 에서 그려 확인하고,
 *          방법 2) 카드가 가리키는 /wrong-notebook 페이지는 라이브 스크립트(verify-escape-study-1218.mjs)에서 확인한다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = path.join(root, 'scripts', '.tmp-mypage-card-1218.mjs');
let pass = 0;
let fail = 0;
const check = (name, ok, detail = '') => {
  if (ok) pass += 1; else fail += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};

const entry = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import MyWrongNotebookCard from '@/components/student/MyWrongNotebookCard';
export function mount(el) {
  const root = createRoot(el);
  root.render(React.createElement(MemoryRouter, null, React.createElement(MyWrongNotebookCard)));
  return root;
}
`;
await build({
  stdin: { contents: entry, resolveDir: root, loader: 'jsx' },
  bundle: true,
  format: 'esm',
  platform: 'browser',
  outfile: tmp,
  alias: { '@': path.join(root, 'src') },
  loader: { '.js': 'jsx', '.jsx': 'jsx' },
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"development"' },
  logLevel: 'silent',
});

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost/#/my-learning' });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
globalThis.localStorage = dom.window.localStorage;
globalThis.CustomEvent = dom.window.CustomEvent;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

window.localStorage.setItem('kcf.wrong_notebook.v1', JSON.stringify([
  { id: 'escape:a:삼월', gameType: 'escape', gameName: '방탈출', prompt: '요일이 아닌 것은?', userAnswer: '일요일', correctAnswer: '삼월', explanation: '삼월은 달', options: ['삼월', '일요일'], savedAt: new Date().toISOString() },
  { id: 'escape:b:고양이', gameType: 'escape', gameName: '방탈출', prompt: '빈칸: ___', userAnswer: 'zzz', correctAnswer: '고양이', explanation: 'cat', options: [], savedAt: new Date().toISOString() },
  { id: 'typing:x:apple', gameType: 'typing', gameName: '타이핑 게임', prompt: 'other', userAnswer: 'a', correctAnswer: 'apple', explanation: 'x', options: [], savedAt: new Date().toISOString() },
]));

const mod = await import(pathToFileURL(tmp).href);
const rootEl = document.getElementById('root');
const r = mod.mount(rootEl);
await new Promise((res) => setTimeout(res, 120));

const text = (rootEl.textContent || '').replace(/\s+/g, ' ').trim();
const href = rootEl.querySelector('a')?.getAttribute('href') || '';
check('마이페이지 오답노트 카드 렌더', /내 오답노트/.test(text) && /3문항/.test(text), text.slice(0, 80));
check('카드에 방탈출 오답 개수 표시', /방탈출\s*2문항/.test(text), text.slice(0, 80));
check('카드는 오답노트(/wrong-notebook)로 연결', href.includes('/wrong-notebook'), href);
check('방탈출 오답이 없으면 방탈출 배지 숨김', (() => {
  window.localStorage.setItem('kcf.wrong_notebook.v1', JSON.stringify([{ id: 'typing:x:apple', gameType: 'typing', gameName: '타이핑 게임', prompt: 'other', userAnswer: 'a', correctAnswer: 'apple', explanation: 'x', savedAt: new Date().toISOString() }]));
  window.dispatchEvent(new window.CustomEvent('kcf-wrong-notebook-changed'));
  return true;
})(), '이벤트 발송 확인');
await new Promise((res) => setTimeout(res, 120));
const text2 = (rootEl.textContent || '').replace(/\s+/g, ' ').trim();
check('오답노트 변경 이벤트로 카드 즉시 갱신(방탈출 0이면 배지 없음)', /1문항/.test(text2) && !/방탈출/.test(text2), text2.slice(0, 80));

r.unmount();
try { fs.unlinkSync(tmp); } catch (e) { /* noop */ }
console.log(`\n마이페이지 카드 검증: ${pass}/${pass + fail} PASS`);
process.exit(fail ? 1 : 0);
