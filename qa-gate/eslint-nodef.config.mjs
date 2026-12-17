/**
 * eslint-nodef.config.mjs — 배포 전 '정의되지 않은 변수(ReferenceError)' 검사 전용 설정
 *
 * 왜 필요한가
 *  · 2026-12-17 관제탑에 `level is not defined` ReferenceError 로 동사 타이핑 게임이
 *    아예 뜨지 않는 장애가 올라왔다. 화면을 열어 보기 전에는 알 수 없는 종류의 버그라
 *    배포 전에 정적으로 잡아야 한다.
 *  · 저장소의 기본 eslint 설정은 components/pages 만 검사하고, 규칙도 unused-imports 중심이다.
 *    이 설정은 src 전체를 대상으로 no-undef 하나만 본다(스타일 규칙은 전부 끔).
 *
 * 사용: node qa-gate/gate.mjs 안에서 실행 (또는 npx eslint -c qa-gate/eslint-nodef.config.mjs "src/**\/*.{js,jsx}")
 */
import globals from 'globals';
import pluginReactHooks from 'eslint-plugin-react-hooks';

export default [
  {
    files: ['**/*.{js,mjs,cjs,jsx}'],
    ignores: ['**/node_modules/**', '**/dist/**'],
    plugins: { 'react-hooks': pluginReactHooks },
    linterOptions: { reportUnusedDisableDirectives: 'off' },
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.es2021,
        // Vite / 테스트 환경에서만 쓰는 전역
        process: 'readonly',
        global: 'readonly',
      },
      parserOptions: {
        ecmaVersion: 2022,
        sourceType: 'module',
        ecmaFeatures: { jsx: true },
      },
    },
    rules: {
      'no-undef': 'error',
    },
  },
];
