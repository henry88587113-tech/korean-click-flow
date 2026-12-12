// Dictation 이전 문제 보기 — record 선택 drift 방어 어댑터 검증.
// answerRecords 배열 index와 questionIndex가 일치하지 않는 drift 상황에서도
// PreviousQuestionReview가 questionIndex로 정확한 record를 식별하는지 확인한다.
// (정상 1:1 흐름에서는 records[safeViewIndex]와 동일.)
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("@/api/base44Client", () => ({
  base44: { functions: { invoke: vi.fn(async () => ({ ok: true, url: "x" })) } },
}));

const { stableSpeak } = vi.hoisted(() => ({ stableSpeak: vi.fn(() => true) }));
vi.mock("@/hooks/useSpeechPlayer", () => ({
  useSpeechPlayer: () => ({
    state: "idle",
    supported: true,
    speaking: false,
    loading: false,
    speak: stableSpeak,
    cancel: vi.fn(() => {}),
  }),
}));

import PreviousQuestionReview from "@/components/games/PreviousQuestionReview";

function dictationRecord({ questionIndex, prompt, userAnswer }) {
  return {
    questionIndex,
    prompt,
    dictationPrompt: prompt,
    userAnswer,
    correctAnswer: "서버정답",
    isCorrect: false,
    gameType: "listening_dictation",
    languageType: "korean",
    points: 0,
    maxPoints: 10,
  };
}

describe("Dictation PreviousQuestionReview — drift 방어 어댑터", () => {
  it("배열 index≠questionIndex drift 시에도 questionIndex로 정확한 record 식별", async () => {
    // drift: Q2(questionIndex=1) record가 배열에 2개 중복 → 이후 배열 index가 어긋난다.
    // 배열: [Q0, Q1, Q1(dup), Q2, Q3]  /  questionIndex: 0,1,1,2,3
    // currentIndex=4(Q5) → safeViewIndex=3.
    //   - records[3](배열 index) = questionIndex 2 = 호박 (잘못됨)
    //   - adapter: find(questionIndex===3) = 바나나 (정확)
    const driftRecords = [
      dictationRecord({ questionIndex: 0, prompt: "코코넛", userAnswer: "오답0" }),
      dictationRecord({ questionIndex: 1, prompt: "요구르트", userAnswer: "오답1" }),
      dictationRecord({ questionIndex: 1, prompt: "요구르트", userAnswer: "오답1" }),
      dictationRecord({ questionIndex: 2, prompt: "호박", userAnswer: "오답2" }),
      dictationRecord({ questionIndex: 3, prompt: "바나나", userAnswer: "오답3" }),
    ];
    render(
      <PreviousQuestionReview
        open={true}
        records={driftRecords}
        currentIndex={4}
        onClose={vi.fn()}
      />
    );
    await waitFor(() => expect(screen.getByText(/\(4\/4\)/)).toBeInTheDocument());
    // 4/4 화면은 questionIndex===3 record의 prompt(바나나)를 표시해야 한다.
    expect(screen.getByText("바나나")).toBeInTheDocument();
    // drift가 없었다면 records[3]=호박이 표시됐을 것 — 호박이 문제 영역에 표시되면 안 된다.
    // (호박은 다른 view position의 record이므로 4/4 화면에 등장하지 않는다.)
    // "문제 듣기" TTS도 동일 canonical prompt(바나나)를 재생.
    stableSpeak.mockClear();
    fireEvent.click(screen.getByRole("button", { name: /문제 듣기/ }));
    expect(stableSpeak).toHaveBeenCalledWith("바나나", "ko-KR");
  });

  it("정상 1:1 흐름에서는 기존 records[safeViewIndex] 선택과 동일 결과", async () => {
    const records = [
      dictationRecord({ questionIndex: 0, prompt: "코코넛", userAnswer: "오답0" }),
      dictationRecord({ questionIndex: 1, prompt: "요구르트", userAnswer: "오답1" }),
      dictationRecord({ questionIndex: 2, prompt: "호박", userAnswer: "오답2" }),
      dictationRecord({ questionIndex: 3, prompt: "바나나", userAnswer: "오답3" }),
    ];
    render(
      <PreviousQuestionReview open={true} records={records} currentIndex={4} onClose={vi.fn()} />
    );
    await waitFor(() => expect(screen.getByText(/\(4\/4\)/)).toBeInTheDocument());
    expect(screen.getByText("바나나")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /이전/ }));
    await waitFor(() => expect(screen.getByText(/\(3\/4\)/)).toBeInTheDocument());
    expect(screen.getByText("호박")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /이전/ }));
    await waitFor(() => expect(screen.getByText(/\(2\/4\)/)).toBeInTheDocument());
    expect(screen.getByText("요구르트")).toBeInTheDocument();
  });

  it("비-dictation 게임(typing)은 adapter 미적용 — 기존 records[safeViewIndex] 유지", async () => {
    // typing record는 gameType이 listening_dictation이 아니므로 adapter 분기 없음.
    const records = [
      { questionIndex: 0, prompt: "타이핑1", userAnswer: "답1", correctAnswer: "정답1", isCorrect: false, gameType: "typing", languageType: "korean" },
      { questionIndex: 1, prompt: "타이핑2", userAnswer: "답2", correctAnswer: "정답2", isCorrect: false, gameType: "typing", languageType: "korean" },
    ];
    render(
      <PreviousQuestionReview open={true} records={records} currentIndex={2} onClose={vi.fn()} />
    );
    await waitFor(() => expect(screen.getByText(/\(2\/2\)/)).toBeInTheDocument());
    expect(screen.getByText("타이핑2")).toBeInTheDocument();
  });
});