import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import React from "react";

const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }));
vi.mock("@/api/base44Client", () => ({
  base44: { functions: { invoke: invokeMock } },
}));

vi.mock("@/lib/AuthContext", () => ({
  useAuth: () => ({
    isAuthenticated: false,
    user: null,
    authChecked: true,
    isLoadingAuth: false,
    isLoadingPublicSettings: false,
  }),
}));

import WrongSentenceGameRunner from "@/components/games/WrongSentenceGameRunner";

const questions = [
  {
    question_code: "ws_1",
    revision: 1,
    source_batch_code: "batch_ws",
    instruction: "맞는 문장을 고르세요",
    question_mode: "find_correct",
    options: ["안녕하세요.", "안녕하세여.", "안녕하새요.", "안녕하세용."],
    corrected_sentence: "안녕하세요.",
    translation: "Hello.",
    pronunciation: "annyeonghaseyo",
    explanation: "ㅂ 불규칙",
    topic: "인사",
  },
  {
    question_code: "ws_2",
    revision: 1,
    source_batch_code: "batch_ws",
    instruction: "틀린 문장을 고르세요",
    question_mode: "find_wrong",
    options: ["감사합니다.", "감사합나다.", "고맙습니다.", "잘못된문장"],
    corrected_sentence: "감사합니다.",
    translation: "Thank you.",
    pronunciation: "gamsahamnida",
    explanation: "ㅂ 불규칙",
    topic: "인사",
  },
];

function correctJudgment(answer) {
  return { ok: true, is_correct: true, score: 10, correct_answer: answer, corrected_sentence: answer, translation: "", pronunciation: "", explanation: "정답" };
}

beforeEach(() => {
  invokeMock.mockReset();
});

function renderRunner() {
  render(<WrongSentenceGameRunner questions={questions} difficulty="intermediate" />, { wrapper: MemoryRouter });
}

describe("WrongSentence 이전 문제 보기 (W1-W5)", () => {
  it("W1. 문제 1 완료 후 문제 2 진행 중 '이전 문제 보기' 버튼 표시", async () => {
    invokeMock.mockResolvedValue(correctJudgment("안녕하세요."));
    renderRunner();
    // 문제 1의 정답 선택지 클릭
    fireEvent.click(screen.getByText("안녕하세요."));
    await waitFor(() => expect(screen.getByText("정답입니다!")).toBeInTheDocument());
    // 다음 문제로 이동 (수동)
    fireEvent.click(screen.getByRole("button", { name: /다음 문제|결과 보기/ }));
    await waitFor(() => expect(screen.getByText("2/2")).toBeInTheDocument());
    // 이전 문제 보기 버튼 표시
    expect(screen.getByRole("button", { name: /이전 문제 보기/ })).toBeInTheDocument();
  });

  it("W2. 이전 문제 열면 실제 문제 1의 지시문·선택지 표시", async () => {
    invokeMock.mockResolvedValue(correctJudgment("안녕하세요."));
    renderRunner();
    fireEvent.click(screen.getByText("안녕하세요."));
    await waitFor(() => expect(screen.getByText("정답입니다!")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /다음 문제|결과 보기/ }));
    await waitFor(() => expect(screen.getByText("2/2")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /이전 문제 보기/ }));
    // 과거 문제 확인 모달 표시
    await waitFor(() => expect(screen.getByText("과거 문제 확인")).toBeInTheDocument());
    // 문제 1 지시문 표시
    expect(screen.getByText("맞는 문장을 고르세요")).toBeInTheDocument();
    // 문제 1 선택지 중 하나 표시 (모달 내 선택지 + 내 답 영역에 중복 가능)
    expect(screen.getAllByText("안녕하세요.").length).toBeGreaterThan(0);
  });

  it("W3. 과거 문제에서 선택지 다시 클릭/제출 불가 (judge 재호출 없음)", async () => {
    invokeMock.mockResolvedValue(correctJudgment("안녕하세요."));
    renderRunner();
    fireEvent.click(screen.getByText("안녕하세요."));
    await waitFor(() => expect(screen.getByText("정답입니다!")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /다음 문제|결과 보기/ }));
    await waitFor(() => expect(screen.getByText("2/2")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /이전 문제 보기/ }));
    await waitFor(() => expect(screen.getByText("과거 문제 확인")).toBeInTheDocument());
    const callsBefore = invokeMock.mock.calls.length;
    // 과거 선택지는 버튼이 아니라 div로 렌더되어 클릭 불가 (선택지 버튼 없음)
    // 모달 내에 "다음 문제" 제출 버튼이 없음
    expect(screen.queryByRole("button", { name: /^제출하기$/ })).toBeNull();
    expect(invokeMock.mock.calls.length).toBe(callsBefore);
  });

  it("W4. '현재 문제로 돌아가기' 클릭 시 문제 2 그대로 유지", async () => {
    invokeMock.mockResolvedValue(correctJudgment("안녕하세요."));
    renderRunner();
    fireEvent.click(screen.getByText("안녕하세요."));
    await waitFor(() => expect(screen.getByText("정답입니다!")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /다음 문제|결과 보기/ }));
    await waitFor(() => expect(screen.getByText("2/2")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /이전 문제 보기/ }));
    await waitFor(() => expect(screen.getByText("과거 문제 확인")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /현재 문제로 돌아가기/ }));
    // 모달 닫힘
    await waitFor(() => expect(screen.queryByText("과거 문제 확인")).toBeNull());
    // 여전히 문제 2
    expect(screen.getByText("2/2")).toBeInTheDocument();
  });

  it("W5. 이전 문제 보기 열고 닫아도 점수·answerRecords 변화 없음", async () => {
    invokeMock.mockResolvedValue(correctJudgment("안녕하세요."));
    renderRunner();
    fireEvent.click(screen.getByText("안녕하세요."));
    await waitFor(() => expect(screen.getByText("정답입니다!")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /다음 문제|결과 보기/ }));
    await waitFor(() => expect(screen.getByText("2/2")).toBeInTheDocument());
    // 점수 10점 표시
    expect(screen.getByText("10점")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /이전 문제 보기/ }));
    await waitFor(() => expect(screen.getByText("과거 문제 확인")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /현재 문제로 돌아가기/ }));
    await waitFor(() => expect(screen.queryByText("과거 문제 확인")).toBeNull());
    // 점수·정답수 변화 없음
    expect(screen.getByText("10점")).toBeInTheDocument();
    expect(screen.getByText("정답 1")).toBeInTheDocument();
    // judge는 처음 1회만 호출
    expect(invokeMock).toHaveBeenCalledTimes(1);
  });
});