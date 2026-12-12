import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import React from "react";

// base44.functions.invoke(judgeDictationAnswer) 제어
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

// useSpeechPlayer 스텁 — speak 호출을 캡처하여 "문제 듣기" TTS 검증에 사용
const { stableSpeak, stableCancel } = vi.hoisted(() => ({
  stableSpeak: vi.fn(() => true),
  stableCancel: vi.fn(() => {}),
}));
vi.mock("@/hooks/useSpeechPlayer", () => ({
  useSpeechPlayer: () => ({
    state: "idle",
    supported: true,
    speaking: false,
    loading: false,
    speak: stableSpeak,
    cancel: stableCancel,
  }),
}));

import DictationGameRunner from "@/components/games/DictationGameRunner";

const dictationConfig = {
  level: "beginner",
  gameType: "listening_dictation",
  language: "korean",
  backTo: "/games/listening-dictation",
  questions: [
    {
      question_code: "dt_1",
      revision: 1,
      game_type: "listening_dictation",
      prompt: "코코넛",
      meaning: "coconut",
      hint: "",
      pronunciation: "",
      pronunciation_symbol: "",
    },
    {
      question_code: "dt_2",
      revision: 1,
      game_type: "listening_dictation",
      prompt: "사과",
      meaning: "apple",
      hint: "",
      pronunciation: "",
      pronunciation_symbol: "",
    },
  ],
};

function correctJudgment(answer) {
  return { ok: true, is_correct: true, score: 10, correct_answer: answer, feedback: "정답입니다.", error_type: "none" };
}
function wrongJudgment(answer) {
  return { ok: true, is_correct: false, score: 0, correct_answer: answer, feedback: "정답은 코코넛입니다.", error_type: "typo" };
}

beforeEach(() => {
  invokeMock.mockReset();
  stableSpeak.mockClear();
  stableCancel.mockClear();
});

async function startAndAnswer(input, judgment) {
  invokeMock.mockResolvedValue(judgment);
  render(<DictationGameRunner config={dictationConfig} />, { wrapper: MemoryRouter });
  // 단판: "게임 시작" 버튼으로 시작
  fireEvent.click(screen.getByRole("button", { name: /게임 시작/ }));
  const inputEl = await screen.findByPlaceholderText("들은 문장을 한국어로 입력하세요");
  fireEvent.change(inputEl, { target: { value: input } });
  fireEvent.click(screen.getByRole("button", { name: /제출하기/ }));
  // 판정 후 "다음 문제" 버튼이 나타날 때까지 대기 (정답/오답 텍스트는 헤더·피드백 등 여러 곳에 있어 버튼으로 대기)
  await waitFor(() => expect(screen.getByRole("button", { name: /다음 문제|결과 보기/ })).toBeInTheDocument());
}

describe("Dictation 이전 문제 보기 — 실제 prompt 보존 (D1-D3)", () => {
  it("D1. 정답 후 이전 문제 보기에 실제 prompt(코코넛) 표시", async () => {
    await startAndAnswer("코코넛", correctJudgment("코코넛"));
    // 다음 문제로 이동 (수동 진행)
    fireEvent.click(screen.getByRole("button", { name: /다음 문제|결과 보기/ }));
    await waitFor(() => expect(screen.getByText("2 / 2")).toBeInTheDocument());
    // 이전 문제 보기 열기
    fireEvent.click(screen.getByRole("button", { name: /이전 문제 보기/ }));
    // 문제 영역에 실제 prompt "코코넛" 표시
    await waitFor(() => expect(screen.getAllByText("코코넛").length).toBeGreaterThan(0));
    expect(screen.queryByText("예")).toBeNull();
  });

  it("D2. 오답 후 이전 문제 보기에 실제 prompt(코코넛)·내 답(코코낫)·정답(코코넛) 표시", async () => {
    await startAndAnswer("코코낫", wrongJudgment("코코넛"));
    // 오답 피드백 확인 후 다음 문제로 이동
    fireEvent.click(screen.getByRole("button", { name: /다음 문제|결과 보기/ }));
    await waitFor(() => expect(screen.getByText("2 / 2")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /이전 문제 보기/ }));
    await waitFor(() => expect(screen.getAllByText("코코넛").length).toBeGreaterThan(0));
    // 내 답에 "코코낫" 표시
    expect(screen.getByText("코코낫")).toBeInTheDocument();
    // 문제 값이 "예" 등 잘못된 값이 아님
    expect(screen.queryByText("예")).toBeNull();
  });

  it("D3. 이전 문제 보기 '문제 듣기' TTS는 실제 prompt(코코넛)를 재생", async () => {
    await startAndAnswer("코코넛", correctJudgment("코코넛"));
    fireEvent.click(screen.getByRole("button", { name: /다음 문제|결과 보기/ }));
    await waitFor(() => expect(screen.getByText("2 / 2")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /이전 문제 보기/ }));
    // 문제 듣기 버튼 클릭 직전까지의 speak 호출(자동재생 등) 초기화
    stableSpeak.mockClear();
    fireEvent.click(screen.getByRole("button", { name: /문제 듣기/ }));
    expect(stableSpeak).toHaveBeenCalledWith("코코넛", "ko-KR");
  });
});