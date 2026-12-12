// 한국어 시험 후기·별점·공유 기능 테스트
// - 후기 입력 검증(서버 공용 규칙과 동일한 값)
// - 별점 요약 표시
// - 공유 링크가 항상 시험 소개 페이지(/korean-exams/:id/intro)인지
// - 작성 자격(can_write)에 따른 화면 노출
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const svc = {
  getExamReviewData: vi.fn(),
  submitExamReview: vi.fn(),
  reportExamReview: vi.fn(),
  getExamShareConfig: vi.fn(),
  trackExamShare: vi.fn(),
};

vi.mock("@/services/examCommunityService", () => ({
  getExamReviewData: (...args) => svc.getExamReviewData(...args),
  submitExamReview: (...args) => svc.submitExamReview(...args),
  reportExamReview: (...args) => svc.reportExamReview(...args),
  getExamShareConfig: (...args) => svc.getExamShareConfig(...args),
  trackExamShare: (...args) => svc.trackExamShare(...args),
  getExamReviewSummaries: vi.fn(),
  manageExamReview: vi.fn(),
}));

const me = vi.fn();
vi.mock("@/api/base44Client", () => ({
  base44: { auth: { me: (...args) => me(...args) } },
}));

import ExamRatingSummary from "@/components/exams/ExamRatingSummary";
import ExamReviewSection from "@/components/exams/ExamReviewSection";
import ExamShareDialog from "@/components/exams/ExamShareDialog";
import { formatRating, reviewErrorMessage, validateExamReview } from "@/lib/examCommunity";

const EXAM = { id: "exam-1", title: "말문클릭 한국어 시험", round_label: "1탄", question_count: 20, status: "published" };

beforeEach(() => {
  Object.values(svc).forEach((fn) => fn.mockReset());
  me.mockReset();
  svc.getExamShareConfig.mockResolvedValue({ kakao_enabled: false, kakao_javascript_key: "" });
  svc.trackExamShare.mockResolvedValue({ ok: true });
  svc.reportExamReview.mockResolvedValue({ ok: true });
});

describe("시험 후기 입력 검증", () => {
  it("별점 범위와 최소 길이를 서버 규칙과 동일하게 검사한다", () => {
    expect(validateExamReview({ rating: 0, content: "충분히 긴 후기 내용입니다" })).toBe("invalid_rating");
    expect(validateExamReview({ rating: 6, content: "충분히 긴 후기 내용입니다" })).toBe("invalid_rating");
    expect(validateExamReview({ rating: 5, content: "짧음" })).toBe("content_too_short");
    expect(validateExamReview({ rating: 5, content: "좋았습니다 ".repeat(2) })).toBe(null);
  });

  it("검증 실패 사유를 한국어 안내로 바꿔 준다", () => {
    expect(reviewErrorMessage("not_submitted")).toContain("정상 제출한 회원만");
    expect(reviewErrorMessage("content_too_short")).toContain("10자 이상");
    expect(reviewErrorMessage("알수없는오류", "기본 안내")).toBe("기본 안내");
  });

  it("평균 별점은 소수 첫째 자리로 표시한다", () => {
    expect(formatRating(4.33)).toBe("4.3");
    expect(formatRating(0)).toBe("0.0");
  });
});

describe("ExamRatingSummary", () => {
  it("후기가 없으면 안내 문구만 보여 준다", () => {
    render(<ExamRatingSummary summary={{ count: 0, average_rating: 0 }} />);
    expect(screen.getByText("아직 후기가 없습니다")).toBeInTheDocument();
  });

  it("평균 별점과 후기 수를 표시한다", () => {
    render(<ExamRatingSummary summary={{ count: 3, average_rating: 4.33 }} />);
    expect(screen.getByText("4.3")).toBeInTheDocument();
    expect(screen.getByText("후기 3개")).toBeInTheDocument();
  });
});

describe("ExamShareDialog", () => {
  it("공유 링크는 항상 시험 소개 페이지이고 복사·집계가 기록된다", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });

    render(<ExamShareDialog open exam={EXAM} coverUrl="" onOpenChange={() => {}} />, {
      wrapper: MemoryRouter,
    });

    fireEvent.click(screen.getByRole("button", { name: /링크 복사/ }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    expect(writeText.mock.calls[0][0]).toContain("/korean-exams/exam-1/intro");
    await waitFor(() => {
      expect(svc.trackExamShare).toHaveBeenCalledWith(
        expect.objectContaining({ examId: "exam-1", eventType: "share_click", channel: "copy" })
      );
    });
  });

  it("카카오 키가 없으면 카카오 공유 버튼을 노출하지 않는다", async () => {
    render(<ExamShareDialog open exam={EXAM} coverUrl="" onOpenChange={() => {}} />, {
      wrapper: MemoryRouter,
    });
    await waitFor(() => expect(svc.getExamShareConfig).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: /카카오톡/ })).toBeNull();
  });
});

describe("ExamReviewSection", () => {
  const renderSection = () =>
    render(<ExamReviewSection examId="exam-1" />, { wrapper: MemoryRouter });

  it("제출한 회원에게는 후기 작성 폼과 공개 후기를 보여 준다", async () => {
    me.mockResolvedValue({ id: "u1", role: "user" });
    svc.getExamReviewData.mockResolvedValue({
      ok: true,
      summary: { count: 1, average_rating: 5 },
      reviews: [
        {
          id: "r1",
          rating: 5,
          content: "문제 구성이 좋았습니다",
          created_date: "2026-11-01T00:00:00.000Z",
          author_label: "수강생",
        },
      ],
      my_review: null,
      can_write: true,
    });

    renderSection();

    expect(await screen.findByText("문제 구성이 좋았습니다")).toBeInTheDocument();
    expect(screen.getByText("이 시험은 어떠셨나요?")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "후기 등록" })).toBeInTheDocument();
  });

  it("미응시 회원에게는 작성 폼 대신 안내를 보여 준다", async () => {
    me.mockResolvedValue({ id: "u1", role: "user" });
    svc.getExamReviewData.mockResolvedValue({
      ok: true,
      summary: { count: 0, average_rating: 0 },
      reviews: [],
      my_review: null,
      can_write: false,
    });

    renderSection();

    expect(
      await screen.findByText(/이 시험을 제출한 회원만 후기를 작성할 수 있습니다/)
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "후기 등록" })).toBeNull();
  });
});