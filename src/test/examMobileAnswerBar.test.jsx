// 모바일 응시 하단 답안 바 회귀 테스트
// - 문제지 화면에서 ①②③④ 선택 시 기존 저장 API로 저장된다.
// - 저장 성공 후 다음 문항으로 자동 이동한다.
// - 저장 실패 시 이동하지 않고 재시도 버튼을 제공한다.
// - 마지막 문항에서는 자동 제출하지 않고 제출 버튼을 별도로 표시한다.
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within, fireEvent, waitFor } from "@testing-library/react";
import ExamRunner from "@/components/exams/ExamRunner";
import { saveExamAttemptAnswer } from "@/services/examService";

vi.mock("@/services/examService", () => ({
  saveExamAttemptAnswer: vi.fn(),
  submitExamAttempt: vi.fn(),
  refreshExamPaperUrl: vi.fn(),
}));

const exam = { id: "exam-1", title: "말문클릭 한국어 시험" };
const attempt = { id: "attempt-1", exam_version: 1 };
const questions = [
  { question_number: 1 },
  { question_number: 2 },
  { question_number: 3 },
];

function renderRunner() {
  return render(
    <ExamRunner
      exam={exam}
      attempt={attempt}
      questions={questions}
      initialAnswers={[]}
      paper={{ pdf_url: "", webzine_url: "" }}
      timeLimit={null}
      onSubmitted={() => {}}
      onExit={() => {}}
    />
  );
}

const bar = () => screen.getByTestId("exam-mobile-answer-bar");
const currentNumber = (scope) => within(scope).getByTestId("exam-mobile-current-number");

describe("ExamRunner 모바일 하단 답안 바", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    saveExamAttemptAnswer.mockResolvedValue({ ok: true });
  });

  it("하단 바에서 선택한 답안을 기존 저장 API로 저장한다", async () => {
    renderRunner();
    fireEvent.click(within(bar()).getByLabelText("2번 선택"));

    await waitFor(() => {
      expect(saveExamAttemptAnswer).toHaveBeenCalledWith("attempt-1", 1, 2);
    });
  });

  it("저장 성공 후 다음 문항으로 자동 이동한다", async () => {
    renderRunner();
    expect(currentNumber(bar())).toHaveTextContent("1번");

    fireEvent.click(within(bar()).getByLabelText("3번 선택"));

    await waitFor(() => {
      expect(currentNumber(bar())).toHaveTextContent("2번");
    });
  });

  it("저장 실패 시 이동하지 않고 재시도 후 이동한다", async () => {
    saveExamAttemptAnswer.mockRejectedValueOnce(new Error("network"));
    renderRunner();

    fireEvent.click(within(bar()).getByLabelText("1번 선택"));

    const retry = await within(bar()).findByRole("button", { name: /저장 실패 · 재시도/ });
    expect(currentNumber(bar())).toHaveTextContent("1번");

    fireEvent.click(retry);

    await waitFor(() => {
      expect(currentNumber(bar())).toHaveTextContent("2번");
    });
    expect(saveExamAttemptAnswer).toHaveBeenCalledTimes(2);
  });

  it("마지막 문항에서는 자동 이동·자동 제출 없이 제출 버튼을 표시한다", async () => {
    renderRunner();
    const scope = bar();

    fireEvent.click(within(scope).getByLabelText("1번 선택"));
    await waitFor(() => expect(currentNumber(scope)).toHaveTextContent("2번"));
    fireEvent.click(within(scope).getByLabelText("2번 선택"));
    await waitFor(() => expect(currentNumber(scope)).toHaveTextContent("3번"));

    // 마지막 문항 안내
    expect(within(scope).getByText("마지막 문항")).toBeInTheDocument();

    fireEvent.click(within(scope).getByLabelText("4번 선택"));
    await waitFor(() => expect(within(scope).getByText("시험 제출하기")).toBeInTheDocument());

    // 세 문항을 모두 응답했으므로 제출 버튼이 강조(파란색)된다.
    const submit = within(scope).getByRole("button", { name: "시험 제출하기" });
    expect(submit.className).toContain("bg-blue-600");

    // 자동 제출은 일어나지 않는다(마지막 문항에 그대로 머문다).
    expect(currentNumber(scope)).toHaveTextContent("3번");
  });

  it("이전 문항으로 돌아가 답을 수정해도 다시 저장된다", async () => {
    renderRunner();
    const scope = bar();

    fireEvent.click(within(scope).getByLabelText("1번 선택")); // 1번 → ① 저장 후 2번으로 이동
    await waitFor(() => expect(currentNumber(scope)).toHaveTextContent("2번"));

    fireEvent.click(within(scope).getByRole("button", { name: "이전 문항" }));
    await waitFor(() => expect(currentNumber(scope)).toHaveTextContent("1번"));

    fireEvent.click(within(scope).getByLabelText("3번 선택")); // 1번 문항 답 수정
    await waitFor(() => {
      expect(saveExamAttemptAnswer).toHaveBeenCalledWith("attempt-1", 1, 3);
    });
  });

  it("미응답이 남아 있으면 제출 버튼은 약하게 표시되고 미응답 수를 안내한다", () => {
    renderRunner();
    const scope = bar();
    const submit = within(scope).getByRole("button", { name: /시험 제출하기 · 미응답 3/ });
    expect(submit.className).not.toContain("bg-blue-600");
  });
});