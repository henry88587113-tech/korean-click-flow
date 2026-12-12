import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ExamCard from "@/components/exams/ExamCard";
import ExamCover from "@/components/exams/ExamCover";

// 한국어 시험보기 카드 — 표지·등록 정보·최근 응시·시작 버튼 회귀 방지.
const baseExam = {
  id: "exam-1",
  title: "말문클릭 한국어 시험",
  round_label: "1탄",
  exam_type: "mock",
  question_count: 20,
  total_score: 100,
  duration_minutes: 30,
  status: "published",
};

function renderCard(overrides = {}, examOverrides = {}) {
  const exam = { ...baseExam, ...examOverrides };
  return render(
    <MemoryRouter>
      <ExamCard exam={exam} {...overrides} />
    </MemoryRouter>
  );
}

describe("한국어 시험 카드", () => {
  it("표지·시험명·회차·문항 수·총점·시간을 표시하고 응시 화면으로 연결한다", () => {
    renderCard({ cover: { kind: "webzine", url: "https://cdnm.heyzine.com/cover-1.jpg" } });

    expect(screen.getByAltText("말문클릭 한국어 시험 표지")).toHaveAttribute(
      "src",
      "https://cdnm.heyzine.com/cover-1.jpg"
    );
    expect(screen.getByRole("heading", { name: "말문클릭 한국어 시험" })).toBeInTheDocument();
    expect(screen.getByText("1탄")).toBeInTheDocument();
    expect(screen.getByText("20문항")).toBeInTheDocument();
    expect(screen.getByText("100점")).toBeInTheDocument();
    expect(screen.getByText("30분")).toBeInTheDocument();
    expect(screen.getByText("아직 응시 기록이 없습니다")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /시험 시작/ })).toHaveAttribute(
      "href",
      "/korean-exams/exam-1"
    );
  });

  it("기존 응시 이력이 있으면 최근 점수와 응시 여부를 유지한다", () => {
    renderCard({ latestAttempt: { total_score: 85, status: "graded" } });

    expect(screen.getByText("최근 85점")).toBeInTheDocument();
    expect(screen.getByText("85점")).toBeInTheDocument();
    expect(screen.getByText(/응시 완료/)).toBeInTheDocument();
    expect(screen.queryByText("아직 응시 기록이 없습니다")).not.toBeInTheDocument();
  });

  it("표지가 없으면 표지 준비 중 상태로 카드를 그대로 보여 준다", () => {
    renderCard();
    expect(screen.getByText("표지 준비 중")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /시험 시작/ })).toBeInTheDocument();
  });

  it("관리자에게 비공개 시험은 '테스트 응시'로 노출하고 일반 시작 버튼은 숨긴다", () => {
    renderCard({ isAdmin: true }, { status: "draft" });

    expect(screen.getByText("작성중 · 관리자 전용")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /테스트 응시/ })).toHaveAttribute(
      "href",
      "/korean-exams/exam-1?test=1"
    );
    expect(screen.queryByRole("link", { name: /시험 시작/ })).not.toBeInTheDocument();
  });
});

describe("시험 표지", () => {
  it("웹진 표지는 잘라내지 않는(contain) 이미지로 표시한다", () => {
    render(<ExamCover cover={{ kind: "webzine", url: "https://cdnm.heyzine.com/c.jpg" }} title="시험" />);
    const img = screen.getByAltText("시험 표지");
    expect(img).toHaveAttribute("src", "https://cdnm.heyzine.com/c.jpg");
    expect(img.className).toContain("object-contain");
  });

  it("표지 정보가 없으면 준비 중 표시를 보여 준다", () => {
    render(<ExamCover cover={{ kind: "none", url: "" }} title="시험" />);
    expect(screen.getByText("표지 준비 중")).toBeInTheDocument();
  });
});