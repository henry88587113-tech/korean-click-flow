// dist 자산을 esbuild 로 파일 단위 최소화하는 보조 스크립트.
//
// 배경: 이 작업 환경은 프로세스 메모리 한도가 빡빡해(데이터 세그먼트 2GB)
// `vite build` 의 기본 minify 단계에서 4MB vendor 청크를 한 번에 처리하면 OOM 으로 죽는다.
// 그래서 `vite build --minify false` 로 먼저 빌드한 뒤,
// 이 스크립트로 파일 하나씩(작은 메모리) 최소화해 결과물 크기를 기존 배포와 같게 맞춘다.
//
// 사용: node tools/minify-dist.mjs [dist경로]
import fs from 'node:fs';
import path from 'node:path';
import { transform } from 'esbuild';

const root = process.argv[2] || 'dist';
const assetsDir = path.join(root, 'assets');

async function minifyFile(file, loader) {
  const code = fs.readFileSync(file, 'utf8');
  const result = await transform(code, {
    loader,
    minify: true,
    legalComments: 'none',
    charset: 'utf8',
    format: loader === 'css' ? undefined : 'esm',
    target: 'esnext',
  });
  fs.writeFileSync(file, result.code);
  return { before: code.length, after: result.code.length };
}

const stats = [];
const files = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir) : [];
for (const name of files) {
  const file = path.join(assetsDir, name);
  if (name.endsWith('.js') || name.endsWith('.mjs')) {
    stats.push({ name, ...(await minifyFile(file, 'js')) });
  } else if (name.endsWith('.css')) {
    stats.push({ name, ...(await minifyFile(file, 'css')) });
  }
}
const totalBefore = stats.reduce((s, x) => s + x.before, 0);
const totalAfter = stats.reduce((s, x) => s + x.after, 0);
console.log(
  `minified ${stats.length} files · ${(totalBefore / 1e6).toFixed(2)}MB -> ${(totalAfter / 1e6).toFixed(2)}MB`
);
