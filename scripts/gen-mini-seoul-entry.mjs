/**
 * gen-mini-seoul-entry.mjs — 🏙️ 미니 서울 (Mini Seoul) 단독 PWA 엔트리 생성 (v1.3.0 · ₩0)
 *
 * dist/index.html 을 바탕으로 dist/mini-seoul/index.html 을 만든다.
 *  · 자산 경로 ./assets/ → ../assets/ (문서가 /mini-seoul/ 아래에 있으므로)
 *  · 매니페스트는 ./manifest.json 그대로 → /mini-seoul/manifest.json (start_url·scope "/mini-seoul/")
 *  · 해시가 없으면 #/town 으로 바로 열리도록 location.replace
 *  · 서비스워커는 루트 ../sw.js (scope "/") 를 등록하도록 window.__KCF_SW_URL__ 설정
 *  · 제목·테마 색·canonical·og:url 을 미니 서울 것으로 바꾼다
 *
 * esbuild 빌드(scripts/build-esbuild.mjs)와 vite 빌드(package.json build) 둘 다 끝에서 이 스크립트를 부른다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

export function generateMiniSeoulEntry(distDir = dist) {
  const srcHtmlPath = path.join(distDir, 'index.html');
  if (!fs.existsSync(srcHtmlPath)) throw new Error('dist/index.html 이 없습니다 — 먼저 빌드하세요.');
  let html = fs.readFileSync(srcHtmlPath, 'utf8');

  // 1) 자산 상대경로 (../assets/...) + 루트 상대 참조 보정
  //    ★ <base href="../"> 를 넣으면 /mini-seoul/ 문서 기준: ./miniroom/… · ./content/… · ./cert/ · ./assets/… 가 모두 사이트 루트(/)로 풀린다
  //      (앱 안의 상대 경로 에셋이 /mini-seoul/miniroom/… 404 로 새지 않게)
  html = html.replace(/<head>/i, '<head>\n    <base href="../" />');
  html = html.replace(/(href|src)="\.\/assets\//g, '$1="./assets/');
  html = html.replace(/src="\.\/installux\.js"/g, 'src="./installux.js"');
  html = html.replace(/href="\.\/icons\/icon-192\.png"/g, 'href="./mini-seoul/icon-192.png"');
  html = html.replace(/href="\.\/manifest\.json"/g, 'href="./mini-seoul/manifest.json"');
  // 1-b) 루트 index.html 의 '구 경로(≠루트) → /#/... 리다이렉트' 스크립트는 /mini-seoul/ 에서는 해롭다(→ /#/mini-seoul 404) → 제거
  html = html.replace(/<script>\s*\(function \(\) \{\s*try \{\s*var path = location\.pathname;[\s\S]*?\}\)\(\);\s*<\/script>/, '');
  // 2) 제목 · 앱 이름 · 테마 색 · 설명
  html = html.replace(/<title>[^<]*<\/title>/, '<title>미니 서울 (Mini Seoul)</title>');
  html = html.replace(/<meta name="theme-color" content="[^"]*" \/>/, '<meta name="theme-color" content="#BFE8D4" />');
  html = html.replace(/<meta name="apple-mobile-web-app-title" content="[^"]*" \/>/, '<meta name="apple-mobile-web-app-title" content="미니 서울" />');
  html = html.replace(/<meta name="description" content="[^"]*" \/>/, '<meta name="description" content="미니 서울 (Mini Seoul) — 강아지샵·소품가게·미니룸이 있는 파스텔 픽셀 마을. 한국어로 말하며 쌀알을 모아요. 무료." />');
  // 3) canonical · og:url · og:title
  html = html.replace(/(<link rel="canonical"[^>]*href=")[^"]*(")/, '$1https://malmoonclick.com/mini-seoul/$2');
  html = html.replace(/(<meta property="og:url" content=")[^"]*(")/, '$1https://malmoonclick.com/mini-seoul/$2');
  html = html.replace(/(<meta property="og:title" content=")[^"]*(")/, '$1미니 서울 (Mini Seoul)$2');
  // 4) 기본 화면 #/town + 루트 서비스워커(../sw.js) 힌트 — 첫 모듈 스크립트보다 먼저 실행
  const boot = `<script>window.__KCF_SW_URL__="./sw.js";try{if(!location.hash)location.replace(location.pathname+location.search+"#/town");}catch(e){}</script>`;
  if (!html.includes('__KCF_SW_URL__')) {
    html = html.replace('</head>', `    ${boot}\n  </head>`);
  }
  // 5) 미니 서울 매니페스트 링크 확인 (./mini-seoul/manifest.json → /mini-seoul/manifest.json · base ../ 기준)
  if (!/rel="manifest" href="\.\/mini-seoul\/manifest\.json"/.test(html)) {
    html = html.replace('</head>', '    <link rel="manifest" href="./mini-seoul/manifest.json" />\n  </head>');
  }

  const outDir = path.join(distDir, 'mini-seoul');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'index.html'), html);
  // 빌드산 절대경로(/mini-seoul/icon-*.png) 참조가 깨지지 않도록 public/mini-seoul 정적 파일 확인
  for (const f of ['manifest.json', 'icon-192.png', 'icon-512.png']) {
    if (!fs.existsSync(path.join(outDir, f))) console.warn(`⚠️ dist/mini-seoul/${f} 이 없습니다 — public/mini-seoul 확인`);
  }
  return path.join(outDir, 'index.html');
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const out = generateMiniSeoulEntry();
  console.log('✅ 미니 서울 단독 엔트리 생성 →', out);
}
