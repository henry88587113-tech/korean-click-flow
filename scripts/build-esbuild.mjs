/**
 * build-esbuild.mjs — 메모리가 2GB 로 제한된 작업 환경에서도 배포 산출물을 만들기 위한
 * 보조 빌드 스크립트. (Vite/Rollup 빌드가 RLIMIT_DATA 2GB 에 걸려 중단될 때 사용)
 *
 * 처리 순서
 *  1) dist 정리
 *  2) public/ 정적 파일 복사
 *  3) Tailwind CLI 로 CSS 생성 (src/index.css → dist/assets/index.css)
 *  4) esbuild 로 ESM 번들(코드 스플리팅) → dist/assets
 *  5) index.html 에 해시된 엔트리/스타일 주입, 404.html·.nojekyll 생성
 *
 * 주의: 이 파일은 main 브랜치에 커밋하지 않는 임시 도구다(배포 산출물만 만든다).
 */
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const assetsDir = path.join(dist, 'assets');

function rmrf(target) {
  fs.rmSync(target, { recursive: true, force: true });
}

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dst = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(src, dst);
    else fs.copyFileSync(src, dst);
  }
}

// 1) 정리
rmrf(dist);
fs.mkdirSync(assetsDir, { recursive: true });

// 2) public 복사
const publicDir = path.join(root, 'public');
if (fs.existsSync(publicDir)) copyDir(publicDir, dist);

// 3) Tailwind CSS
execFileSync(
  path.join(root, 'node_modules/.bin/tailwindcss'),
  ['-i', 'src/index.css', '-o', 'dist/assets/index.css', '--minify'],
  { cwd: root, stdio: 'inherit', env: { ...process.env } }
);

// Pretendard 폰트: dist/assets/index.css 기준 상대경로(./fonts/...)로 옮긴다.
// 언어 드롭다운용 자체 호스팅 글꼴(src/assets/fonts/noto-script/*.woff2)도 같은 규칙으로 복사한다.
const fontSrc = path.join(root, 'src/assets/fonts/PretendardVariable.woff2');
if (fs.existsSync(fontSrc)) {
  fs.mkdirSync(path.join(assetsDir, 'fonts'), { recursive: true });
  fs.copyFileSync(fontSrc, path.join(assetsDir, 'fonts/PretendardVariable.woff2'));
}
// 국적 국기 전용 웹폰트(#38135) — index.css 의 url(./assets/fonts/...) 이 ./fonts/ 로 바뀌므로 함께 복사한다.
const flagFontSrc = path.join(root, 'src/assets/fonts/TwemojiCountryFlags.woff2');
if (fs.existsSync(flagFontSrc)) {
  fs.copyFileSync(flagFontSrc, path.join(assetsDir, 'fonts/TwemojiCountryFlags.woff2'));
}
const scriptFontSrc = path.join(root, 'src/assets/fonts/noto-script');
if (fs.existsSync(scriptFontSrc)) {
  copyDir(scriptFontSrc, path.join(assetsDir, 'fonts/noto-script'));
}
const cssPath = path.join(assetsDir, 'index.css');
fs.writeFileSync(
  cssPath,
  fs
    .readFileSync(cssPath, 'utf8')
    .replace(/url\((\s*['"]?)(?:\.\/)?(?:assets\/)?fonts\//g, 'url($1./fonts/')
);

// 4) esbuild 번들
const result = await build({
  absWorkingDir: root,
  entryPoints: ['src/main.jsx'],
  outdir: 'dist/assets',
  bundle: true,
  splitting: true,
  format: 'esm',
  target: ['esnext'],
  minify: true,
  legalComments: 'none',
  sourcemap: false,
  entryNames: 'main-[hash]',
  chunkNames: 'chunk-[hash]',
  assetNames: 'asset-[hash]',
  publicPath: '',
  metafile: true,
  logLevel: 'info',
  loader: {
    '.js': 'jsx',
    '.jsx': 'jsx',
    '.json': 'json',
    '.woff2': 'file',
    '.png': 'file',
    '.jpg': 'file',
    '.svg': 'file',
  },
  define: {
    'process.env.NODE_ENV': '"production"',
    'import.meta.env': JSON.stringify({
      MODE: 'production',
      PROD: true,
      DEV: false,
      BASE_URL: './',
      VITE_BASE: '',
    }),
  },
  alias: {
    '@': path.join(root, 'src'),
  },
  plugins: [
    {
      name: 'vite-url-and-css-stub',
      setup(pluginBuild) {
        // Vite 전용: ?url 쿼리 → 실제 파일을 복사하고 경로 문자열을 내보낸다.
        pluginBuild.onResolve({ filter: /\?url$/ }, (args) => {
          const clean = args.path.replace(/\?url$/, '');
          // pdfjs-dist 같은 node_modules 패키지 경로는 resolveDir 기준으로 다시 해석한다.
          let resolved = path.resolve(args.resolveDir || root, clean);
          if (!fs.existsSync(resolved)) {
            const fromRoot = path.resolve(root, clean);
            if (fs.existsSync(fromRoot)) resolved = fromRoot;
            else resolved = path.resolve(root, 'node_modules', clean);
          }
          return { path: resolved, namespace: 'vite-url' };
        });
        pluginBuild.onLoad({ filter: /.*/, namespace: 'vite-url' }, (args) => {
          const fileName = path.basename(args.path);
          const target = path.join(assetsDir, fileName);
          fs.copyFileSync(args.path, target);
          return { contents: `export default ${JSON.stringify(`./assets/${fileName}`)};`, loader: 'js' };
        });
        // 메인 엔트리의 전역 CSS import 는 별도 Tailwind 산출물을 쓰므로 비운다.
        pluginBuild.onResolve({ filter: /^@\/index\.css$/ }, () => ({ path: 'empty-css', namespace: 'empty-css' }));
        pluginBuild.onLoad({ filter: /.*/, namespace: 'empty-css' }, () => ({ contents: '', loader: 'js' }));
      },
    },
  ],
});

const entryFiles = fs.readdirSync(assetsDir).filter((f) => f.startsWith('main-') && f.endsWith('.js'));
if (entryFiles.length !== 1) throw new Error(`엔트리 파일을 하나로 특정하지 못했습니다: ${entryFiles.join(', ')}`);
const entryFile = entryFiles[0];

// 5) index.html — 원본 구조 유지 + 해시된 스타일/스크립트 주입
const htmlSrc = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const html = htmlSrc
  .replace(
    '</head>',
    `  <link rel="stylesheet" href="./assets/index.css" />\n  </head>`
  )
  .replace(
    /<script type="module" src="\/src\/main\.jsx"><\/script>/,
    `<script type="module" src="./assets/${entryFile}"></script>`
  );

if (!html.includes('./assets/index.css') || !html.includes(entryFile)) {
  throw new Error('index.html 주입 실패 — 원본 템플릿 구조를 확인하세요.');
}
fs.writeFileSync(path.join(dist, 'index.html'), html);
fs.writeFileSync(path.join(dist, '404.html'), html);
fs.writeFileSync(path.join(dist, '.nojekyll'), '');

// 6) 🏙️ v1.3.0 미니 서울 (Mini Seoul) 단독 PWA 엔트리 — dist/mini-seoul/index.html
const { generateMiniSeoulEntry } = await import('./gen-mini-seoul-entry.mjs');
generateMiniSeoulEntry(dist);

console.log('✅ esbuild 빌드 완료 →', dist, 'entry=', entryFile);
