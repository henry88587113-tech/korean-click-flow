import { vi, afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';

// 테스트 환경 전용: @testing-library/react의 render/renderHook을
// I18nProvider로 자동 래핑한다.
// 실제 앱(App.jsx)에서는 이미 I18nProvider로 감싸져 있으므로
// 프로덕션 코드는 전혀 수정하지 않고 테스트 셋업만 보정한다.
// 기존 74개 테스트(useI18n must be used within I18nProvider)를
// 개별 수정 없이 한 번에 해결하기 위한 공통 래퍼이다.
vi.mock('@testing-library/react', async () => {
  const actual = await vi.importActual('@testing-library/react');
  const { createElement } = await vi.importActual('react');
  const { I18nProvider } = await vi.importActual('@/i18n/I18nContext');

  // 테스트 기대값은 한국어 문구 기준이므로 ko로 고정.
  const makeWrapper = (UserWrapper) =>
    UserWrapper
      ? ({ children }) =>
          createElement(
            I18nProvider,
            { initialLanguage: 'ko' },
            createElement(UserWrapper, null, children)
          )
      : ({ children }) =>
          createElement(I18nProvider, { initialLanguage: 'ko' }, children);

  const render = (ui, options = {}) => {
    const { wrapper: UserWrapper, ...rest } = options || {};
    return actual.render(ui, { ...rest, wrapper: makeWrapper(UserWrapper) });
  };

  const renderHook = (hook, options = {}) => {
    const { wrapper: UserWrapper, ...rest } = options || {};
    return actual.renderHook(hook, { ...rest, wrapper: makeWrapper(UserWrapper) });
  };

  return { ...actual, render, renderHook };
});

afterEach(() => {
  cleanup();
});