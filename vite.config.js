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
  // 로컬 dev·테스트에서 localhost DNS 조회를 하지 않도록 IP 로 고정(영고·플레이온과 동일)
  server: {
    port: 5173,
    host: '127.0.0.1',
  },
  build: {
    outDir: 'dist',
    target: 'esnext',
    minify: 'esbuild',
    reportCompressedSize: false,
    chunkSizeWarningLimit: 6000,
    cssCodeSplit: false,
    maxParallelFileOps: 4,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) return 'vendor';
          return undefined;
        },
      },
    },
  },
});
