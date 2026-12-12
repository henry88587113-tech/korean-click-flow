import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";

vi.mock("@/lib/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("@/hooks/useUserProfile", () => ({ useUserProfile: vi.fn() }));
vi.mock("@/hooks/useGuestTrial", () => ({ useGuestTrial: vi.fn() }));
vi.mock("@/api/base44Client", () => ({
  base44: { functions: { invoke: vi.fn().mockResolvedValue({ data: null }) } },
}));

import { useAuth } from "@/lib/AuthContext";
import { useUserProfile } from "@/hooks/useUserProfile";
import { useGuestTrial } from "@/hooks/useGuestTrial";
import { useGameAccessGate } from "@/hooks/useGameAccessGate";

function setup({ authenticated, guestAllowed, guestCanStart }) {
  useAuth.mockReturnValue({ user: authenticated ? { id: "u1", role: "user" } : null, isAuthenticated: authenticated });
  useUserProfile.mockReturnValue({ profile: null, accountStatus: null, profileLoading: false });
  useGuestTrial.mockReturnValue({
    trialState: { completedPlayCount: 0, remainingPlayCount: 5, limitReached: false },
    canStart: () =>
      guestCanStart
        ? { allowed: true, isGuest: true, remainingPlayCount: 5 }
        : { allowed: false, isGuest: true, reasonCode: "GUEST_TRIAL_LIMIT_REACHED", remainingPlayCount: 0 },
    refresh: vi.fn(),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("useGameAccessGate — 비회원 게스트 접근", () => {
  it("허용 게임 + 미달: 시작 허용", () => {
    setup({ authenticated: false, guestAllowed: true, guestCanStart: true });
    const { result } = renderHook(() => useGameAccessGate("typing"));
    let allowed = false;
    act(() => {
      result.current.requestStart(() => { allowed = true; });
    });
    expect(allowed).toBe(true);
    expect(result.current.blockReason).toBeNull();
    expect(result.current.isGuest).toBe(true);
  });

  it("5회 도달: GUEST_LIMIT 차단", () => {
    setup({ authenticated: false, guestAllowed: true, guestCanStart: false });
    const { result } = renderHook(() => useGameAccessGate("typing"));
    let allowed = false;
    act(() => {
      result.current.requestStart(() => { allowed = true; });
    });
    expect(allowed).toBe(false);
    expect(result.current.blockReason).toBe("GUEST_LIMIT");
  });

  it("비허용 게임: GUEST_NOT_ALLOWED 차단", () => {
    setup({ authenticated: false, guestAllowed: false, guestCanStart: true });
    const { result } = renderHook(() => useGameAccessGate("word_rush"));
    let allowed = false;
    act(() => {
      result.current.requestStart(() => { allowed = true; });
    });
    expect(allowed).toBe(false);
    expect(result.current.blockReason).toBe("GUEST_NOT_ALLOWED");
  });

  it("로그인 사용자: 게스트 제한 미적용(isGuest=false)", () => {
    setup({ authenticated: true, guestAllowed: true, guestCanStart: true });
    const { result } = renderHook(() => useGameAccessGate("typing"));
    expect(result.current.isGuest).toBe(false);
    // 로그인 사용자는 프로필 미완료 시 PROFILE_INCOMPLETE 차단(서버 판정 fallback)
    // profile=null → profileCheck.complete=false → blockReason PROFILE_INCOMPLETE
    let allowed = false;
    act(() => {
      result.current.requestStart(() => { allowed = true; });
    });
    expect(allowed).toBe(false);
    expect(result.current.blockReason).toBe("PROFILE_INCOMPLETE");
  });
});