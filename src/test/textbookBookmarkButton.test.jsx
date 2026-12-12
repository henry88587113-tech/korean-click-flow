/**
 * 교재 담아두기(북마크) UI 테스트.
 * - 게스트: 서버가 unauthorized 거부 → 안내 토스트, 상태 유지
 * - 로그인: 토글 시 bookmarked 상태 반영
 * - 서버 응답이 권위(authoritative) — 클라이언트 낙관 갱신 후 서버 결과로 확정
 */
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import TextbookBookmarkButton from "@/components/textbooks/TextbookBookmarkButton";
import {
  toggleTextbookBookmark,
  fetchMyTextbookLearningState,
  fetchMyTextbooks,
  fetchAdminTextbookLearningStats,
  startTextbookStudySession,
  heartbeatTextbookStudySession,
  endTextbookStudySession,
  markTextbookComplete,
} from "@/services/textbookLearningService";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/services/textbookLearningService", () => ({
  toggleTextbookBookmark: vi.fn(),
  fetchMyTextbookLearningState: vi.fn(),
  fetchMyTextbooks: vi.fn(),
  fetchAdminTextbookLearningStats: vi.fn(),
  startTextbookStudySession: vi.fn(),
  heartbeatTextbookStudySession: vi.fn(),
  endTextbookStudySession: vi.fn(),
  markTextbookComplete: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(toggleTextbookBookmark).mockReset();
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
});

describe("TextbookBookmarkButton", () => {
  it("게스트: unauthorized 거부 시 안내 토스트와 상태 유지", async () => {
    vi.mocked(toggleTextbookBookmark).mockResolvedValueOnce({
      ok: false,
      error: "unauthorized",
      reason: "login_required",
    });
    render(<TextbookBookmarkButton textbookId="tb_1" initialBookmarked={false} />);
    const btn = screen.getByRole("button");
    fireEvent.click(btn);
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    // 서버가 거부했으므로 상태는 false 유지
    expect(btn.getAttribute("aria-pressed")).toBe("false");
  });

  it("로그인: 토글 시 담아두기 상태가 true로 반영된다", async () => {
    vi.mocked(toggleTextbookBookmark).mockResolvedValueOnce({ ok: true, bookmarked: true });
    render(<TextbookBookmarkButton textbookId="tb_1" initialBookmarked={false} />);
    const btn = screen.getByRole("button");
    fireEvent.click(btn);
    expect(toggleTextbookBookmark).toHaveBeenCalledWith("tb_1");
    await waitFor(() => expect(btn.getAttribute("aria-pressed")).toBe("true"));
    expect(toast.success).toHaveBeenCalled();
  });

  it("다시 누르면 해제된다", async () => {
    vi.mocked(toggleTextbookBookmark)
      .mockResolvedValueOnce({ ok: true, bookmarked: true })
      .mockResolvedValueOnce({ ok: true, bookmarked: false });
    render(<TextbookBookmarkButton textbookId="tb_1" initialBookmarked={false} />);
    const btn = screen.getByRole("button");
    fireEvent.click(btn);
    await waitFor(() => expect(btn.getAttribute("aria-pressed")).toBe("true"));
    fireEvent.click(btn);
    await waitFor(() => expect(btn.getAttribute("aria-pressed")).toBe("false"));
    expect(toggleTextbookBookmark).toHaveBeenCalledTimes(2);
  });

  it("초기 담아둔 상태가 있으면 바로 반영한다", () => {
    render(<TextbookBookmarkButton textbookId="tb_1" initialBookmarked={true} />);
    expect(screen.getByRole("button").getAttribute("aria-pressed")).toBe("true");
    expect(toggleTextbookBookmark).not.toHaveBeenCalled();
  });
});