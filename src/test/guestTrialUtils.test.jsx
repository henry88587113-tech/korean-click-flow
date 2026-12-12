import { describe, it, expect, beforeEach } from "vitest";

// localStorage mock
let store = {};
const localStorageMock = {
  getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
  clear: () => { store = {}; },
};

beforeEach(() => {
  store = {};
  globalThis.localStorage = localStorageMock;
});

import {
  getGuestTrialState,
  canGuestStartGame,
  markGuestGameCompleted,
  TRIAL_LIMIT,
} from "@/lib/guestTrialUtils";

describe("guestTrialUtils — 비회원 5회 무료 체험", () => {
  it("초기 상태: 남은 횟수 5, 차단 아님", () => {
    const s = getGuestTrialState();
    expect(s.completedPlayCount).toBe(0);
    expect(s.remainingPlayCount).toBe(5);
    expect(s.limitReached).toBe(false);
    expect(TRIAL_LIMIT).toBe(5);
  });

  it("게임 완료 1회 → 사용 1 / 남음 4", () => {
    const s = markGuestGameCompleted("sess-1");
    expect(s.completedPlayCount).toBe(1);
    expect(s.remainingPlayCount).toBe(4);
    expect(s.limitReached).toBe(false);
  });

  it("서로 다른 게임을 합쳐 총 5회까지 차감", () => {
    markGuestGameCompleted("sess-1");
    markGuestGameCompleted("sess-2");
    markGuestGameCompleted("sess-3");
    markGuestGameCompleted("sess-4");
    const s = markGuestGameCompleted("sess-5");
    expect(s.completedPlayCount).toBe(5);
    expect(s.remainingPlayCount).toBe(0);
    expect(s.limitReached).toBe(true);
  });

  it("같은 clientSessionId 중복 완료 시 횟수 증가 안 함", () => {
    markGuestGameCompleted("dup-1");
    markGuestGameCompleted("dup-1");
    markGuestGameCompleted("dup-1");
    const s = getGuestTrialState();
    expect(s.completedPlayCount).toBe(1);
  });

  it("5회 도달 후 6번째 완료 요청 시 횟수 증가 안 함(5 유지)", () => {
    for (let i = 1; i <= 5; i++) markGuestGameCompleted(`s-${i}`);
    const s = markGuestGameCompleted("s-6");
    expect(s.completedPlayCount).toBe(5);
    expect(s.remainingPlayCount).toBe(0);
    expect(s.limitReached).toBe(true);
  });

  it("5회 도달 후 게임 시작 차단(GUEST_TRIAL_LIMIT_REACHED)", () => {
    for (let i = 1; i <= 5; i++) markGuestGameCompleted(`s-${i}`);
    const r = canGuestStartGame();
    expect(r.allowed).toBe(false);
    expect(r.reasonCode).toBe("GUEST_TRIAL_LIMIT_REACHED");
    expect(r.remainingPlayCount).toBe(0);
  });

  it("미달 상태에서 게임 시작 허용", () => {
    markGuestGameCompleted("only-1");
    const r = canGuestStartGame();
    expect(r.allowed).toBe(true);
    expect(r.remainingPlayCount).toBe(4);
  });

  it("빈/잘못된 session id는 차감하지 않음", () => {
    const before = getGuestTrialState();
    markGuestGameCompleted("");
    markGuestGameCompleted("   ");
    markGuestGameCompleted(null);
    const after = getGuestTrialState();
    expect(after.completedPlayCount).toBe(before.completedPlayCount);
  });

  it("새로고침(localStorage 유지) 후에도 남은 횟수 유지", () => {
    for (let i = 1; i <= 3; i++) markGuestGameCompleted(`p-${i}`);
    // 새로 읽기(새로고침 시뮬레이션 — store 유지)
    const s = getGuestTrialState();
    expect(s.completedPlayCount).toBe(3);
    expect(s.remainingPlayCount).toBe(2);
  });
});