import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import {
  isChunkLoadError,
  reloadOnceForChunkError,
  manualFreshReload,
  BugErrorBoundary,
} from '@/lib/errorReporter';

/**
 * 청크 로드 실패 자동 복구 가드 회귀 테스트 (2026-12-22)
 *  · 2026-12-22 07:42~08:12 KST 관제탑: 같은 기기에서 같은 청크 오류가 70초 동안 21번 폭주 보고
 *  · 무한 새로고침 금지(sessionStorage 1회 가드) · ErrorBoundary 한·영 병기 · 강제 새로고침
 */

const RELOAD_KEY = 'bmn_chunk_reload_v1';

function setGuard(state) {
  sessionStorage.setItem(RELOAD_KEY, JSON.stringify(state));
}

beforeEach(() => {
  sessionStorage.clear();
});

describe('isChunkLoadError — 동적 청크 실패 문구 감지', () => {
  it('React 경계·Vite·웹팩 청크 오류를 감지한다', () => {
    expect(isChunkLoadError(new Error('[React] Failed to fetch dynamically imported module: https://x/assets/chunk-4IZ2UZ3F.js'))).toBe(true);
    expect(isChunkLoadError('Loading chunk 12 failed.')).toBe(true);
    expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new Error('ChunkLoadError: Loading CSS chunk 3 failed'))).toBe(true);
  });

  it('일반 오류는 청크 오류로 보지 않는다', () => {
    expect(isChunkLoadError(new Error('boom'))).toBe(false);
    expect(isChunkLoadError('Unable to open database file on disk')).toBe(false);
  });
});

describe('reloadOnceForChunkError — sessionStorage 1회 가드', () => {
  it('처음 한 번만 true, 직후 재시도는 false(무한 새로고침 방지)', () => {
    expect(reloadOnceForChunkError('malmun')).toBe(true);
    expect(reloadOnceForChunkError('malmun')).toBe(false);
    expect(reloadOnceForChunkError('malmun')).toBe(false);
  });

  it('60초 간격으로 최대 2회까지만 자동 새로고침한다', () => {
    setGuard({ ts: Date.now() - 61 * 1000, n: 1 });
    expect(reloadOnceForChunkError('malmun')).toBe(true); // 2회째 허용
    const after = JSON.parse(sessionStorage.getItem(RELOAD_KEY));
    expect(after.n).toBe(2);
    setGuard({ ts: Date.now() - 61 * 1000, n: 2 });
    expect(reloadOnceForChunkError('malmun')).toBe(false); // 한도 초과 → 표시만
  });

  it('sessionStorage 를 쓸 수 없으면 자동 새로고침하지 않는다', () => {
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new Error('blocked'); };
    try {
      expect(reloadOnceForChunkError('malmun')).toBe(false);
    } finally {
      Storage.prototype.setItem = orig;
    }
  });

  it('사용자가 [새로고침]을 누르면 가드를 초기화한다', async () => {
    setGuard({ ts: Date.now(), n: 2 });
    await manualFreshReload({ site: 'malmun' });
    expect(sessionStorage.getItem(RELOAD_KEY)).toBe(null);
  });
});

describe('BugErrorBoundary — 외국인 학생도 읽을 수 있는 한·영 병기 화면', () => {
  it('크래시 시 한국어와 영어를 함께 보여 주고 새로고침 버튼을 띄운다', () => {
    const Boom = () => { throw new Error('boom'); };
    const spy = console.error;
    console.error = () => {};
    try {
      render(
        <BugErrorBoundary site="malmun">
          <Boom />
        </BugErrorBoundary>
      );
    } finally {
      console.error = spy;
    }
    expect(screen.getByText('화면을 그리는 중 문제가 생겼어요')).toBeTruthy();
    expect(screen.getByText('Something went wrong while opening this page')).toBeTruthy();
    expect(screen.getByText(/Refresh/)).toBeTruthy();
    expect(screen.getByTestId('bmn-error-refresh').textContent).toContain('새로고침');
  });
});
