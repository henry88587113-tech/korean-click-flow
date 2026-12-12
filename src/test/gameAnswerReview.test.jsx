import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import GameAnswerReview from "@/components/student/GameAnswerReview";
import { base44 } from "@/api/base44Client";
import { formatDateTime } from "@/lib/learningStatsUtils";
import {
  makeReviewTestGameSession,
  makeReviewTestAnswers,
} from "./testHelpers";

// ── Mocks ─────────────────────────────────────────────────
vi.mock("@/components/SiteHeader", () => ({
  default: () => null,
}));

vi.mock("@/api/base44Client", () => ({
  base44: {
    entities: {
      GameSession: { filter: vi.fn() },
      GameAnswer: { filter: vi.fn() },
    },
  },
}));

// ── Setup ─────────────────────────────────────────────────
beforeEach(() => {
  base44.entities.GameSession.filter.mockResolvedValue([
    makeReviewTestGameSession(),
  ]);
  base44.entities.GameAnswer.filter.mockResolvedValue(makeReviewTestAnswers());
});

afterEach(() => {
  vi.clearAllMocks();
});

function renderReview(clientSessionId = "test_client_sid") {
  return render(
    <MemoryRouter>
      <GameAnswerReview clientSessionId={clientSessionId} />
    </MemoryRouter>
  );
}

// ── E. 오답보기 ────────────────────────────────────────────
describe("오답보기", () => {
  it("34. 오답만 보기에서 오답 3개만 표시", async () => {
    renderReview();
    // 로딩 완료 대기
    await screen.findByText("오답 보기");

    // 오답 3개 (문제 1, 5, 10)
    expect(screen.getByText("문제 1")).toBeInTheDocument();
    expect(screen.getByText("문제 5")).toBeInTheDocument();
    expect(screen.getByText("문제 10")).toBeInTheDocument();
    // 정답은 표시되지 않음
    expect(screen.queryByText("문제 2")).not.toBeInTheDocument();
    expect(screen.queryByText("문제 3")).not.toBeInTheDocument();
    expect(screen.queryByText("문제 7")).not.toBeInTheDocument();
  });

  it("35. 문제 1, 5, 10만 표시", async () => {
    renderReview();
    await screen.findByText("오답 보기");

    const questionLabels = ["문제 1", "문제 5", "문제 10"];
    for (const label of questionLabels) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    // 전체 문제 수에서 7개 정답 문제는 보이지 않아야 함
    for (let i = 2; i <= 9; i++) {
      if (i === 5) continue;
      expect(screen.queryByText(`문제 ${i}`)).not.toBeInTheDocument();
    }
  });

  it("36. 전체 답변 보기에서 10개 모두 표시", async () => {
    renderReview();
    await screen.findByText("오답 보기");

    // 전체 답변 보기 클릭
    fireEvent.click(screen.getByRole("button", { name: /전체 답변 보기/ }));

    await waitFor(() => {
      for (let i = 1; i <= 10; i++) {
        expect(screen.getByText(`문제 ${i}`)).toBeInTheDocument();
      }
    });
  });

  it("37. 문제 순서 유지", async () => {
    renderReview();
    await screen.findByText("오답 보기");
    fireEvent.click(screen.getByRole("button", { name: /전체 답변 보기/ }));

    await waitFor(() => expect(screen.getByText("문제 1")).toBeInTheDocument());

    // 모든 문제 번호 텍스트 노드 수집
    const allQuestionTexts = [];
    for (let i = 1; i <= 10; i++) {
      const el = screen.getByText(`문제 ${i}`);
      allQuestionTexts.push(el.textContent);
    }
    expect(allQuestionTexts).toEqual([
      "문제 1",
      "문제 2",
      "문제 3",
      "문제 4",
      "문제 5",
      "문제 6",
      "문제 7",
      "문제 8",
      "문제 9",
      "문제 10",
    ]);
  });

  it("38. 정답 카드와 오답 카드 상태 구분", async () => {
    renderReview();
    await screen.findByText("오답 보기");
    fireEvent.click(screen.getByRole("button", { name: /전체 답변 보기/ }));

    await waitFor(() => expect(screen.getByText("문제 1")).toBeInTheDocument());

    // 정답 배지와 오답 배지가 모두 존재
    const correctBadges = screen.getAllByText("정답");
    const wrongBadges = screen.getAllByText("오답");
    expect(correctBadges.length).toBe(7);
    expect(wrongBadges.length).toBe(3);
  });

  it("39. 내가 입력한 답 표시", async () => {
    renderReview();
    await screen.findByText("오답 보기");

    // 오답 카드에서 내 답 확인
    expect(screen.getByText(/내 답: 틀린답1/)).toBeInTheDocument();
    // 시간초과 문제는 "(입력 없음)" 표시
    expect(screen.getByText(/내 답: \(입력 없음\)/)).toBeInTheDocument();
  });

  it("40. 정답 표시", async () => {
    renderReview();
    await screen.findByText("오답 보기");

    // 오답 카드의 정답 표시
    expect(screen.getByText(/정답: 안녕하세요\./)).toBeInTheDocument();
    expect(screen.getByText(/정답: 맛있게 드세요\./)).toBeInTheDocument();
  });

  it("41. 오답 설명 표시", async () => {
    renderReview();
    await screen.findByText("오답 보기");

    // 오답 카드에 설명이 표시됨 (Q1, Q5 동일 설명 → 2개)
    const typoExplanations = screen.getAllByText(
      /설명: 입력한 답이 정답과 다릅니다\./
    );
    expect(typoExplanations.length).toBe(2);
    expect(
      screen.getByText(/설명: 시간이 종료되었습니다\./)
    ).toBeInTheDocument();
  });

  it("42. 정답 설명 표시", async () => {
    renderReview();
    await screen.findByText("오답 보기");
    fireEvent.click(screen.getByRole("button", { name: /전체 답변 보기/ }));

    await waitFor(() => expect(screen.getByText("문제 2")).toBeInTheDocument());

    // 정답 카드에도 설명 표시
    const correctExplanations = screen.getAllByText(/설명: 정답입니다\./);
    expect(correctExplanations.length).toBe(7);
  });

  it("43. 상단 요약 700점 / 7 / 3 / 70%", async () => {
    renderReview();
    await screen.findByText("오답 보기");

    expect(screen.getByText("70점")).toBeInTheDocument();
    expect(screen.getByText("7개")).toBeInTheDocument();
    expect(screen.getByText("3개")).toBeInTheDocument();
    expect(screen.getByText("70%")).toBeInTheDocument();
  });

  it("44. 완료 시각 표시", async () => {
    renderReview();
    await screen.findByText("오답 보기");

    expect(screen.getByText("완료 시간")).toBeInTheDocument();
    const expectedDate = formatDateTime("2026-07-28T10:00:00.000Z");
    expect(screen.getByText(expectedDate)).toBeInTheDocument();
  });
});