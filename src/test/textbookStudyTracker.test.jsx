import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import {
  startTextbookStudySession,
  heartbeatTextbookStudySession,
  endTextbookStudySession,
} from "@/services/textbookLearningService";
import { base44 } from "@/api/base44Client";
import useTextbookStudyTracker from "@/hooks/useTextbookStudyTracker";

vi.mock("@/api/base44Client", () => ({
  base44: { auth: { isAuthenticated: vi.fn(async () => true) } },
}));
vi.mock("@/services/textbookLearningService", () => ({
  startTextbookStudySession: vi.fn(async () => ({ ok: true })),
  heartbeatTextbookStudySession: vi.fn(async () => ({ ok: true })),
  endTextbookStudySession: vi.fn(async () => ({ ok: true })),
  markTextbookComplete: vi.fn(),
  fetchMyTextbookLearningState: vi.fn(),
  fetchMyTextbooks: vi.fn(),
  toggleTextbookBookmark: vi.fn(),
  fetchAdminTextbookLearningStats: vi.fn(),
}));

// jsdom은 document.hasFocus()가 false를 반환하므로 포커스 있음으로 대체한다.
const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
};

describe("useTextbookStudyTracker", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(document, "hasFocus", { configurable: true, value: () => true });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
    delete document.hasFocus;
    delete document.visibilityState;
  });

  it("로그인 Reader에서 학습 세션을 시작한다", async () => {
    renderHook(() => useTextbookStudyTracker({ slug: "korean-a1-1" }));
    await flush();
    expect(startTextbookStudySession).toHaveBeenCalledTimes(1);
    expect(startTextbookStudySession.mock.calls[0][0].slug).toBe("korean-a1-1");
    expect(startTextbookStudySession.mock.calls[0][0].sessionKey).toMatch(/^tss_/);
  });

  it("30초마다 visible·focus 상태에서만 heartbeat를 전송한다", async () => {
    const { unmount } = renderHook(() => useTextbookStudyTracker({ slug: "korean-a1-1" }));
    await flush();
    await flush();
    const sessionKey = startTextbookStudySession.mock.calls[0][0].sessionKey;
    await act(async () => { await vi.advanceTimersByTimeAsync(30000); });
    expect(heartbeatTextbookStudySession).toHaveBeenCalledTimes(1);
    expect(heartbeatTextbookStudySession).toHaveBeenCalledWith(sessionKey);
    await act(async () => { await vi.advanceTimersByTimeAsync(30000); });
    expect(heartbeatTextbookStudySession).toHaveBeenCalledTimes(2);
    unmount();
  });

  it("탭이 숨김 상태면 heartbeat를 보내지 않는다", async () => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    const { unmount } = renderHook(() => useTextbookStudyTracker({ slug: "korean-a1-1" }));
    await flush();
    await flush();
    await act(async () => { await vi.advanceTimersByTimeAsync(90000); });
    expect(heartbeatTextbookStudySession).not.toHaveBeenCalled();
    unmount();
  });

  it("언마운트 시 진행 세션을 종료한다", async () => {
    const { unmount } = renderHook(() => useTextbookStudyTracker({ slug: "korean-a1-1" }));
    await flush();
    await flush();
    const sessionKey = startTextbookStudySession.mock.calls[0][0].sessionKey;
    unmount();
    await flush();
    expect(endTextbookStudySession).toHaveBeenCalledWith(sessionKey);
  });

  it("게스트는 세션을 시작하지 않는다", async () => {
    base44.auth.isAuthenticated.mockResolvedValueOnce(false);
    renderHook(() => useTextbookStudyTracker({ slug: "korean-a1-1" }));
    await flush();
    await flush();
    expect(startTextbookStudySession).not.toHaveBeenCalled();
    expect(endTextbookStudySession).not.toHaveBeenCalled();
  });

  it("같은 진입에서 rerender해도 세션을 1개만 시작한다", async () => {
    const { rerender } = renderHook(() => useTextbookStudyTracker({ slug: "korean-a1-1" }));
    await flush();
    rerender(() => useTextbookStudyTracker({ slug: "korean-a1-1" }));
    await flush();
    expect(startTextbookStudySession).toHaveBeenCalledTimes(1);
  });

  it("visible 복귀 시 시간 미가산 resume 리셋을 보낸다", async () => {
    const { unmount } = renderHook(() => useTextbookStudyTracker({ slug: "korean-a1-1" }));
    await flush();
    await flush();
    const sessionKey = startTextbookStudySession.mock.calls[0][0].sessionKey;
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(heartbeatTextbookStudySession).toHaveBeenCalledWith(sessionKey, { resume: true });
    unmount();
  });

  it("hidden 상태 언마운트 시 종료 요청을 생략한다(숨김 시간 소급 방지)", async () => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    const { unmount } = renderHook(() => useTextbookStudyTracker({ slug: "korean-a1-1" }));
    await flush();
    await flush();
    unmount();
    await flush();
    expect(endTextbookStudySession).not.toHaveBeenCalled();
  });

  it("시작 응답 전 이탈 시에도 종료 요청을 보낸다(고아 세션 방지)", async () => {
    let resolveStart;
    startTextbookStudySession.mockImplementationOnce(
      () => new Promise((resolve) => { resolveStart = resolve; })
    );
    const { unmount } = renderHook(() => useTextbookStudyTracker({ slug: "korean-a1-1" }));
    await flush();
    const sessionKey = startTextbookStudySession.mock.calls[0][0].sessionKey;
    unmount();
    await flush();
    expect(endTextbookStudySession).toHaveBeenCalledWith(sessionKey);
    resolveStart({ ok: true });
    await flush();
  });
});