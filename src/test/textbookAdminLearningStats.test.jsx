import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import TextbookLearningHistoryTab from "@/components/admin/textbooks/TextbookLearningHistoryTab";
import { fetchAdminTextbookLearningStats } from "@/services/textbookLearningService";

vi.mock("@/services/textbookLearningService", () => ({
  fetchAdminTextbookLearningStats: vi.fn(),
  fetchMyTextbooks: vi.fn(),
  toggleTextbookBookmark: vi.fn(),
  fetchMyTextbookLearningState: vi.fn(),
  startTextbookStudySession: vi.fn(),
  heartbeatTextbookStudySession: vi.fn(),
  endTextbookStudySession: vi.fn(),
  markTextbookComplete: vi.fn(),
}));

// getAdminTextbookLearningStats Backend Function의 실제 응답 구조:
// summary: { ok, mode:"summary", page, page_size, total, rows:[...] }
// student_detail: { ok, mode:"student_detail", student, summary, items:[{ textbook, progress }] }
const iso = (hoursAgo) =>
  new Date(new Date("2026-10-11T09:00:00Z").getTime() - hoursAgo * 3600000).toISOString();

const SUMMARY = {
  ok: true,
  mode: "summary",
  page: 1,
  page_size: 20,
  total: 2,
  rows: [
    {
      owner_user_id: "u1",
      started_count: 2,
      completed_count: 1,
      completion_rate: 50,
      total_open_count: 7,
      total_active_seconds: 7200,
      last_study_at: iso(1),
      display_name: "김학생",
    },
    {
      owner_user_id: "u2",
      started_count: 2,
      completed_count: 0,
      completion_rate: 0,
      total_open_count: 4,
      total_active_seconds: 3600,
      last_study_at: iso(5),
      display_name: "이학생",
    },
  ],
};

const DETAIL = {
  ok: true,
  mode: "student_detail",
  student: { display_name: "김학생" },
  summary: { started_count: 2, completed_count: 1, completion_rate: 50 },
  items: [
    {
      textbook: { id: "tb_1", title: "한국어 A1-1", slug: "korean-a1-1" },
      progress: {
        status: "completed",
        first_opened_at: iso(10),
        last_opened_at: iso(1),
        open_count: 4,
        total_active_seconds: 3600,
        completed_at: iso(1),
        last_page: null,
        page_count: null,
        progress_percent: null,
      },
    },
    {
      textbook: { id: "tb_2", title: "한국어 A1-2", slug: "korean-a1-2" },
      progress: {
        status: "in_progress",
        first_opened_at: iso(9),
        last_opened_at: iso(2),
        open_count: 3,
        total_active_seconds: 1800,
        completed_at: null,
        last_page: null,
        page_count: null,
        progress_percent: null,
      },
    },
  ],
};

describe("TextbookLearningHistoryTab", () => {
  beforeEach(() => {
    fetchAdminTextbookLearningStats.mockImplementation((params) => {
      if (params && params.studentId) return Promise.resolve(DETAIL);
      return Promise.resolve(SUMMARY);
    });
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("학생별 학습 요약 테이블을 표시한다", async () => {
    render(<TextbookLearningHistoryTab />);
    await screen.findByText("김학생");
    expect(screen.getByText("이학생")).toBeTruthy();
    expect(screen.getByText("50%")).toBeTruthy();
    expect(screen.getByText("0%")).toBeTruthy();
    expect(screen.getByText("7회")).toBeTruthy();
    expect(screen.getByText("2시간")).toBeTruthy();
    expect(screen.getByText("1시간")).toBeTruthy();
  });

  it("상세보기에서 학생별 교재 이력을 표시한다", async () => {
    render(<TextbookLearningHistoryTab />);
    await screen.findByText("김학생");
    fireEvent.click(screen.getAllByRole("button", { name: "상세보기" })[0]);
    await screen.findByText("한국어 A1-1");
    expect(screen.getByText("한국어 A1-2")).toBeTruthy();
    // 공식 page event 기록이 없으면 가짜 진행률 대신 미지원 안내를 표시한다.
    expect(
      screen.getAllByText(
        (c, el) => el?.tagName === "P" && el.textContent.includes("페이지 진도 미지원")
      )
    ).toHaveLength(2);
    expect(
      screen.getAllByText(
        (c, el) => el?.tagName === "P" && el.textContent.startsWith("완료일:")
      ).length
    ).toBeGreaterThan(0);
    expect(fetchAdminTextbookLearningStats).toHaveBeenCalledWith({ studentId: "u1" });
  });

  it("학습 이력이 없으면 빈 상태를 표시한다", async () => {
    fetchAdminTextbookLearningStats.mockResolvedValue({
      ok: true,
      mode: "summary",
      page: 1,
      page_size: 20,
      total: 0,
      rows: [],
    });
    render(<TextbookLearningHistoryTab />);
    await screen.findByText("아직 교재 학습 이력이 없습니다.");
  });

  it("불러오기 실패 시 오류 안내를 표시한다", async () => {
    fetchAdminTextbookLearningStats.mockRejectedValue(new Error("boom"));
    render(<TextbookLearningHistoryTab />);
    await screen.findByText("학습 이력을 불러오지 못했습니다.");
  });
});