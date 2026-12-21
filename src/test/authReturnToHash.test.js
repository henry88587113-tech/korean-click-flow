import { describe, it, expect, beforeEach } from 'vitest';
import { safeReturnTo } from '@/lib/authReturnTo';

/**
 * HashRouter 로그인 returnTo 회귀 테스트 (2026-12-22)
 *  · 무미낫님이 #/recruit-2027 신청서 → #/login?returnTo=%2Frecruit-2027 로 이동했으나
 *    safeReturnTo() 가 window.location.search(해시 밖)만 읽어 returnTo 가 "/" 로 떨어졌다.
 *  · 이제 해시 안 쿼리(#/login?returnTo=...)도 읽고, 열린 리다이렉트는 그대로 막는다.
 */
beforeEach(() => {
  window.history.replaceState(null, '', '/');
});

describe('safeReturnTo — hash 라우터 returnTo', () => {
  it('해시 안 returnTo 를 읽는다 (#/login?returnTo=%2Frecruit-2027)', () => {
    window.history.replaceState(null, '', '/#/login?returnTo=%2Frecruit-2027');
    expect(safeReturnTo()).toBe('/recruit-2027');
  });

  it('#/login?returnTo=%2Flevel-test', () => {
    window.history.replaceState(null, '', '/#/login?returnTo=%2Flevel-test');
    expect(safeReturnTo()).toBe('/level-test');
  });

  it('일반 쿼리(?returnTo=)도 계속 지원한다', () => {
    window.history.replaceState(null, '', '/?returnTo=%2Fmy-learning#/login');
    expect(safeReturnTo()).toBe('/my-learning');
  });

  it('열린 리다이렉트(//evil.com)는 "/" 로 막는다', () => {
    window.history.replaceState(null, '', '/#/login?returnTo=%2F%2Fevil.com');
    expect(safeReturnTo()).toBe('/');
  });

  it('returnTo 가 없으면 "/"', () => {
    expect(safeReturnTo()).toBe('/');
  });
});
