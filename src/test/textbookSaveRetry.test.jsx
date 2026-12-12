import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import {
  startTextbookStudySession,
  heartbeatTextbookStudySession,
  endTextbookStudySession,
} from "@/services/textbookLearningService";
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

beforeEach(() => {
  startTextbookStudySession.mockReset();
  startTextbookStudySession.mockImplementation(async () => ({ ok: true }));
  heartbeatTextbookStudySession.mockReset();
  heartbeatTextbookStudySession.mockImplementation(async () => ({ ok: true }));
  endTextbookStudySession.mockReset();
  endTextbookStudySession.mockImplementation(async () => ({ ok: true }));
});

describe("useTextbookStudyTracker — 저장 실패 안내·재시도", () => {
  it("시작 실패를 saveError로 노출하고, 재시도는 같은 세션 키로 다시 시작한다(중복 세션 없음)", async () => {
    startTextbookStudySession.mockRejectedValueOnce(new Error("offline"));

    const { result } = renderHook(() =>
      useTextbookStudyTracker({ slug: "korean-beginner-a1-1", enabled: true })
    );

    await waitFor(() => expect(result.current.saveError).toBe("start"));

    await act(async () => {
      await result.current.retry();
    });

    await waitFor(() => expect(result.current.saveError).toBeNull());

    const calls = startTextbookStudySession.mock.calls;
    expect(calls).toHaveLength(2);
    expect(calls[0][0].sessionKey).toBe(calls[1][0].sessionKey);
  });

  it("정상 시작 시에는 오류가 없다", async () => {
    const { result } = renderHook(() =>
      useTextbookStudyTracker({ slug: "korean-beginner-a1-1", enabled: true })
    );

    await waitFor(() => expect(startTextbookStudySession).toHaveBeenCalledTimes(1));
    expect(result.current.saveError).toBeNull();
  });
});