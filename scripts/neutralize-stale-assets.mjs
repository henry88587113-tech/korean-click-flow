#!/usr/bin/env node
/**
 * neutralize-stale-assets.mjs — gh-pages 에 쌓여 있던 구빌드 해시 JS 자산을
 * "새 도메인 루트로 이동" 스텁으로 치환한다. (2026-12-28)
 *
 * 왜 필요한가
 *   - 12/24 도메인 전환(github.io/korean-click-flow/ → malmoonclick.com) 이후에도
 *     구 도메인(henry88587113-tech.github.io)에 옛 서비스워커(malmunclick-v1.1.35 등)가 남은 기기는
 *     SW 캐시에 있는 옛 index/청크(github.io URL)와 301 로 넘어온 새 도메인 자산(malmoonclick.com URL)을
 *     섞어 받는다. 같은 React 청크(chunk-WZMIEYB2.js 등)가 두 URL 로 두 번 로드되면
 *     한쪽 React 의 hooks 디스패처가 비어 `useContext`/`useState` 널 크래시가 난다(12/25~12/27 실사용 4건).
 *   - gh-pages 는 매 배포마다 새 해시 자산만 덮어쓰고 옛 자산을 지우지 않아(약 9,650개 JS 누적)
 *     그 옛 자산이 새 도메인에서 계속 HTTP 200 으로 서빙되며 혼합 크래시를 가능하게 했다.
 *   - 구빌드 자산을 지우면 구 캐시 기기가 흰 화면이 되므로, 대신 "원래 export 이름은 그대로 유지"한 채
 *     모듈이 평가되는 즉시 https://malmoonclick.com/ + 검색어 + 해시 로 이동하고 top-level await 로 평가를 멈추는 스텁으로 바꾼다.
 *     → static import 링크는 성공하고, 예외 이벤트(관제탑 오류 보고) 없이 새 도메인으로 이동해 옛 React 가 렌더되지 않는다.
 *
 * 사용법: node scripts/neutralize-stale-assets.mjs <gh-pages-dir> <fresh-dist-assets-dir>
 *   - fresh-dist-assets-dir 에 있는 파일 이름(이번 빌드 산출물)은 절대 건드리지 않는다.
 *   - 이미 스텁으로 바뀐 파일은 다시 쓰지 않는다(멱등).
 */
import fs from 'node:fs';
import path from 'node:path';

const [, , ghDir, freshAssetsDir] = process.argv;
if (!ghDir || !freshAssetsDir) {
  console.error('usage: node scripts/neutralize-stale-assets.mjs <gh-pages-dir> <fresh-dist-assets-dir>');
  process.exit(1);
}

const MARK = '/*! kcf-stale-asset-redirect v2 (2026-12-28)';
const REDIRECT_BASE = 'https://malmoonclick.com/';

const assetsDir = path.join(ghDir, 'assets');
if (!fs.existsSync(assetsDir)) {
  console.error(`[neutralize] assets dir not found: ${assetsDir}`);
  process.exit(1);
}

const freshJs = new Set(
  fs.readdirSync(freshAssetsDir).filter((f) => f.endsWith('.js') && fs.statSync(path.join(freshAssetsDir, f)).isFile())
);
if (freshJs.size === 0) {
  console.error(`[neutralize] no fresh JS files in ${freshAssetsDir} — refusing to neutralize`);
  process.exit(1);
}

const RESERVED = new Set(
  'break case catch class const continue debugger default delete do else enum export extends false finally for function if import in instanceof new null return super switch this throw true try typeof var void while with yield let static implements interface package private protected public await'.split(
    ' '
  )
);

/** 원본 모듈이 export 하던 이름들을 추출한다(esbuild/vite ESM 출력: export{a as b,c}; export default ...). */
function extractExportNames(code) {
  const names = new Set();
  for (const m of code.matchAll(/export\s*\{([^{}]*)\}/g)) {
    for (const raw of m[1].split(',')) {
      const part = raw.trim();
      if (!part) continue;
      const asMatch = part.match(/\bas\s+([A-Za-z_$][\w$]*)$/);
      const name = asMatch ? asMatch[1] : part.trim();
      if (/^[A-Za-z_$][\w$]*$/.test(name)) names.add(name);
    }
  }
  if (/\bexport\s+default\b/.test(code)) names.add('default');
  for (const m of code.matchAll(/\bexport\s+(?:async\s+)?(?:function|class|const|let|var)\s+([A-Za-z_$][\w$]*)/g)) {
    names.add(m[1]);
  }
  return [...names].filter((n) => n === 'default' || !RESERVED.has(n));
}

function makeStub(names) {
  const lines = [
    `${MARK} — 구 빌드 자산: 새 도메인으로 이동 */`,
    `try{location.replace(${JSON.stringify(REDIRECT_BASE)}+location.search+location.hash)}catch(e){}`,
    // throw 대신 top-level await: 예외 이벤트(관제탑 오류 보고) 없이 모듈 평가를 멈춰
    // 의존하는 옛 main/청크가 이어서 평가(=React 이중 로드·실행)되지 않게 한다. 화면 이동은 이미 시작됨.
    `await new Promise(function(){});`,
  ];
  for (const n of names) {
    if (n === 'default') lines.push('export default void 0;');
    else lines.push(`export const ${n}=void 0;`);
  }
  return lines.join('\n') + '\n';
}

let totalJs = 0;
let keptFresh = 0;
let alreadyStub = 0;
let neutralized = 0;
let withExports = 0;
let bytesBefore = 0;
let bytesAfter = 0;

for (const entry of fs.readdirSync(assetsDir, { withFileTypes: true })) {
  if (!entry.isFile() || !entry.name.endsWith('.js')) continue;
  totalJs += 1;
  if (freshJs.has(entry.name)) {
    keptFresh += 1;
    continue;
  }
  const file = path.join(assetsDir, entry.name);
  const before = fs.readFileSync(file, 'utf8');
  bytesBefore += Buffer.byteLength(before);
  if (before.startsWith(MARK)) {
    alreadyStub += 1;
    bytesAfter += Buffer.byteLength(before);
    continue;
  }
  const names = extractExportNames(before);
  const stub = makeStub(names);
  fs.writeFileSync(file, stub);
  neutralized += 1;
  if (names.length) withExports += 1;
  bytesAfter += Buffer.byteLength(stub);
}

console.log(
  `[neutralize] assets JS: ${totalJs} · 이번 빌드 유지 ${keptFresh} · 새로 치환 ${neutralized} (export 보존 ${withExports}) · 이미 스텁 ${alreadyStub} · ${(bytesBefore / 1048576).toFixed(
    1
  )}MB → ${(bytesAfter / 1048576).toFixed(1)}MB`
);
