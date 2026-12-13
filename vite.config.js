import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import path from 'node:path';

// 말문클릭 — GitHub Pages 정적 호스팅용 빌드.
// - base: './'  → https://<user>.github.io/<repo>/ 하위 경로에서도 자산 경로가 맞는다.
// - HashRouter 와 함께 쓰므로 서버 rewrite 없이 모든 화면이 열린다.
export default defineConfig({
  base: './',
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(process.cwd(), 'src'),
    },
  },
  build: {
    outDir: 'dist',
    target: 'esnext',
    minify: 'esbuild',
    reportCompressedSize: false,
    chunkSizeWarningLimit: 6000,
    cssCodeSplit: false,
    // 빌드 메모리를 낮춘다 — 파일을 적게·나눠서 처리(900MB 힙에서도 안정적으로 끝난다).
    maxParallelFileOps: 2,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          // 큰 의존성을 한 덩어리로 묶으면 압축 단계에서 메모리가 크게 튄다 → 4묶음으로 나눈다.
          if (/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(id)) return 'vendor-react';
          if (/node_modules\/(firebase|@firebase)\//.test(id)) return 'vendor-firebase';
          if (/node_modules\/(@radix-ui|lucide-react|framer-motion|cmdk|vaul|embla-carousel|sonner)\//.test(id)) return 'vendor-ui';
          return 'vendor';
        },
      },
    },
  },
});
