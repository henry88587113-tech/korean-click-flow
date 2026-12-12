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
