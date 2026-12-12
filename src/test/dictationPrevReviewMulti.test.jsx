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

// 5문제 — prompt(실제 음성 단어) / 사용자 오답 / 서버 정답 응답을 모두 다르게 하여
// PreviousQuestionReview 화면에서 각 텍스트가 충돌 없이 식별되도록 한다.
const prompts = ["코코넛", "요구르트", "호박", "바나나", "사과"];
const dictationConfig = {
  level: "beginner",
  gameType: "listening_dictation",
  language: "korean",
  backTo: "/games/listening-dictation",
  questions: prompts.map((p, i) => ({
    question_code: `dt_${i + 1}`,
    revision: 1,
    game_type: "listening_dictation",
    prompt: p,
    meaning: `meaning${i + 1}`,
    hint: "",
    pronunciation: "",
    pronunciation_symbol: "",
  })),
};

// 판정 응답 — is_correct=false, correct_answer는 prompt와 다른 별도 문자열.
// prompt는 화면 "문제" 영역에만 등장하도록 한다.
function wrongJudgment(correctAnswer) {
  return {
    ok: true,
    is_correct: false,
    score: 0,
    correct_answer: correctAnswer,
    feedback: "오답",
    error_type: "typo",
  };
}

beforeEach(() => {
  invokeMock.mockReset();
  stableSpeak.mockClear();
  stableCancel.mockClear();
});

// Q1..Q4 까지 순차 정답 제출 후 Q5 진입. 각 문제 prompt를 오답으로 제출(판정 is_correct=false).
// 정답 텍스트는 prompt와 다른 별도 문자열을 서버가 반환하도록 목킹.
async function playThroughQ5() {
  invokeMock.mockImplementation(async (fnName) => {
    if (fnName !== "judgeDictationAnswer") return { ok: true };
    // 호출 시점의 user_answer를 알 수 없으니, correct_answer만 고정값으로 반환.
    // prompt별로 다른 정답 문자열을 반환하면 화면 식별이 어려워지므로 공통 "정답" 사용.
    return { ok: true, is_correct: false, score: 0, correct_answer: "서버정답", feedback: "오답", error_type: "typo" };
  });
  render(<DictationGameRunner config={dictationConfig} />, { wrapper: MemoryRouter });
  fireEvent.click(screen.getByRole("button", { name: /게임 시작/ }));
  for (let i = 0; i < 4; i++) {
    const inputEl = await screen.findByPlaceholderText("들은 문장을 한국어로 입력하세요");
    fireEvent.change(inputEl, { target: { value: `오답${i + 1}` } });
    fireEvent.click(screen.getByRole("button", { name: /제출하기/ }));
    await waitFor(() => expect(screen.getByRole("button", { name: /다음 문제|결과 보기/ })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /다음 문제|결과 보기/ }));
  }
  // Q5 진입 대기
  await waitFor(() => expect(screen.getByText("5 / 5")).toBeInTheDocument());
}

// PreviousQuestionReview에서 "문제" 영역 텍스트(displayPrompt)와
// "문제 듣기" TTS(speakableText)가 같은 record를 가리키는지 검증.
async function openPrevReview() {
  const btn = await screen.findByRole("button", { name: /이전 문제 보기/ });
  fireEvent.click(btn);
  await waitFor(() => expect(screen.getByText(/이전 문제 보기 \(/)).toBeInTheDocument());
}

// 지정한 prompt가 화면 "문제" 영역에 표시되는지 확인.
// prompt는 정답(서버정답)·내답(오답X)과 다르므로 getByText로 유일 식별 가능.
function expectDisplayPrompt(prompt) {
  expect(screen.getByText(prompt)).toBeInTheDocument();
}

// "문제 듣기" 클릭 시 TTS가 지정한 prompt를 재생하는지 확인.
function expectTtsPrompt(prompt) {
  stableSpeak.mockClear();
  fireEvent.click(screen.getByRole("button", { name: /문제 듣기/ }));
  expect(stableSpeak).toHaveBeenCalledWith(prompt, "ko-KR");
}

describe("Dictation 이전 문제 보기 — 5문제 다중 네비게이션 (화면===TTS)", () => {
  it("CASE 1: 4/4 → 바나나 (display===TTS, record.questionIndex===3)", async () => {
    await playThroughQ5();
    await openPrevReview();
    // 4/4 화면
    expect(screen.getByText(/\(4\/4\)/)).toBeInTheDocument();
    expectDisplayPrompt("바나나");
    expectTtsPrompt("바나나");
  });

  it("CASE 2: 이전 → 3/4 → 호박 (display===TTS, record.questionIndex===2)", async () => {
    await playThroughQ5();
    await openPrevReview();
    // 4/4 → 이전
    fireEvent.click(screen.getByRole("button", { name: /^이전$/ }));
    await waitFor(() => expect(screen.getByText(/\(3\/4\)/)).toBeInTheDocument());
    expectDisplayPrompt("호박");
    expectTtsPrompt("호박");
  });

  it("CASE 3: 이전 → 2/4 → 요구르트 (display===TTS, record.questionIndex===1)", async () => {
    await playThroughQ5();
    await openPrevReview();
    fireEvent.click(screen.getByRole("button", { name: /^이전$/ }));
    fireEvent.click(screen.getByRole("button", { name: /^이전$/ }));
    await waitFor(() => expect(screen.getByText(/\(2\/4\)/)).toBeInTheDocument());
    expectDisplayPrompt("요구르트");
    expectTtsPrompt("요구르트");
  });

  it("CASE 4: 이전 → 1/4 → 코코넛 (display===TTS, record.questionIndex===0)", async () => {
    await playThroughQ5();
    await openPrevReview();
    for (let i = 0; i < 3; i++) {
      fireEvent.click(screen.getByRole("button", { name: /^이전$/ }));
    }
    await waitFor(() => expect(screen.getByText(/\(1\/4\)/)).toBeInTheDocument());
    expectDisplayPrompt("코코넛");
    expectTtsPrompt("코코넛");
  });

  it("Navigation 다음: 1/4 → 4/4 순방향 복귀 시 record 일치", async () => {
    await playThroughQ5();
    await openPrevReview();
    for (let i = 0; i < 3; i++) {
      fireEvent.click(screen.getByRole("button", { name: /^이전$/ }));
    }
    await waitFor(() => expect(screen.getByText(/\(1\/4\)/)).toBeInTheDocument());
    // 다음 3회 → 4/4 복귀
    for (let i = 0; i < 3; i++) {
      fireEvent.click(screen.getByRole("button", { name: /^다음$/ }));
    }
    await waitFor(() => expect(screen.getByText(/\(4\/4\)/)).toBeInTheDocument());
    expectDisplayPrompt("바나나");
    expectTtsPrompt("바나나");
  });

  it("현재 문제 복귀: Q5 상태 유지 (currentIndex·점수·answerRecords 변경 없음)", async () => {
    await playThroughQ5();
    await openPrevReview();
    fireEvent.click(screen.getByRole("button", { name: /현재 문제로 돌아가기/ }));
    await waitFor(() => expect(screen.getByText("5 / 5")).toBeInTheDocument());
    // Q5 입력창 활성, 이전 문제 보기 버튼 재노출
    expect(screen.getByPlaceholderText("들은 문장을 한국어로 입력하세요")).not.toBeDisabled();
  });
});