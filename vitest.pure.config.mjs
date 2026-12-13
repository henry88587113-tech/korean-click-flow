import { defineConfig } from 'vitest/config';

/* 순수 로직(예약 엔진·에코 가드)만 브라우저 없이 도는 최소 설정 */
export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.mjs'],
  },
});
