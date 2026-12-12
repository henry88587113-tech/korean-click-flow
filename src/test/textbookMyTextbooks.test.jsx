import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import MyTextbooksSection from "@/components/student/textbooks/MyTextbooksSection";
import { fetchMyTextbooks, toggleTextbookBookmark } from "@/services/textbookLearningService";

vi.mock("@/services/textbookLearningService", () => ({
  fetchMyTextbooks: vi.fn(),
  toggleTextbookBookmark: vi.fn(),
  fetchMyTextbookLearningState: vi.fn(),
  startTextbookStudySession: vi.fn(),
  heartbeatTextbookStudySession: vi.fn(),
  endTextbookStudySession: vi.fn(),
  markTextbookComplete: vi.fn(),
  fetchAdminTextbookLearningStats: vi.fn(),
}));

// getMyTextbooks Backend Function의 실제 응답 구조:
// { ok, recent|bookmarked|liked|completed: [{ textbook, progress }] }
const item = (id, slug, title, progress) => ({
  textbook: { id, slug, title, level: "beginner", level_label: "A1-1" },
  progress,
});

const COMPLETED_PROGRESS = {
  status: "completed",
  open_count: 8,
  total_active_seconds: 7200,
  last_opened_at: "2026-10-11T08:00:00.000Z",
  completed_at: "2026-10-11T08:00:00.000Z",
};

const RESPONSE = {
  ok: true,
  recent: [
    item("tb_1", "korean-a1-1", "한국어 A1-1", {
      status: "in_progress",
      open_count: 5,
      total_active_seconds: 2700,
      last_opened_at: "2026-10-11T07:00:00.000Z",
    }),
    item("tb_2", "korean-a1-2", "한국어 A1-2", COMPLETED_PROGRESS),
  ],
  bookmarked: [
    item("tb_3", "korean-a2", "한국어 A2", {
      status: "in_progress",
      open_count: 1,
      total_active_seconds: 300,
      last_opened_at: "2026-10-11T06:00:00.000Z",
    }),
  ],
  liked: [],
  completed: [item("tb_2", "korean-a1-2", "한국어 A1-2", COMPLETED_PROGRESS)],
};

describe("MyTextbooksSection", () => {
  beforeEach(() => {
    fetchMyTextbooks.mockResolvedValue(RESPONSE);
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("최근 본 교재를 기본으로 표시한다", async () => {
    render(<MemoryRouter><MyTextbooksSection /></MemoryRouter>);
    await screen.findAllByText("한국어 A1-1");
    expect(screen.getAllByText("한국어 A1-2").length).toBeGreaterThan(0);
    // 열람 횟수 / 누적 학습시간 표시(2700초 → 45분).
    expect(
      screen.getByText((c, el) => el?.tagName === "SPAN" && el.textContent === "열람 횟수: 5")
    ).toBeTruthy();
    expect(
      screen.getByText((c, el) => el?.tagName === "SPAN" && el.textContent === "누적 학습시간: 45분")
    ).toBeTruthy();
  });

  it("완료한 교재 탭에서 완료 상태와 다시 복습하기를 표시한다", async () => {
    render(<MemoryRouter><MyTextbooksSection /></MemoryRouter>);
    await screen.findAllByText("한국어 A1-1");
    fireEvent.click(screen.getByRole("tab", { name: /완료한 교재/ }));
    await screen.findByText("다시 복습하기");
    expect(screen.getAllByText(/학습 완료/).length).toBeGreaterThan(0);
    expect(
      screen.getByText((c, el) => el?.tagName === "P" && el.textContent.startsWith("완료일:"))
    ).toBeTruthy();
  });

  it("빈 그룹에서는 학습 이력이 없습니다 안내를 표시한다", async () => {
    render(<MemoryRouter><MyTextbooksSection /></MemoryRouter>);
    await screen.findAllByText("한국어 A1-1");
    fireEvent.click(screen.getByRole("tab", { name: /좋아요한 교재/ }));
    await screen.findByText("학습 이력이 없습니다");
  });

  it("담아둔 교재에서 담아두기를 해제하면 목록에서 제거한다", async () => {
    toggleTextbookBookmark.mockResolvedValue({ ok: true, bookmarked: false });
    render(<MemoryRouter><MyTextbooksSection /></MemoryRouter>);
    fireEvent.click(screen.getByRole("tab", { name: /담아둔 교재/ }));
    await screen.findAllByText(/한국어 A2/);
    fireEvent.click(screen.getByRole("button", { name: /담아두기 해제/ }));
    await waitFor(() => expect(screen.queryAllByText("한국어 A2")).toHaveLength(0));
    expect(toggleTextbookBookmark).toHaveBeenCalledWith("tb_3");
  });

  it("불러오기 실패 시 오류 안내를 표시한다", async () => {
    fetchMyTextbooks.mockRejectedValue(new Error("boom"));
    render(<MemoryRouter><MyTextbooksSection /></MemoryRouter>);
    await screen.findByText("목록을 불러오지 못했습니다");
  });
});