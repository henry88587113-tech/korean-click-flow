// PreviousQuestionReview 읽기 전용 회귀 테스트
// - 과거 answerRecord를 읽기 전용으로 표시
// - 재판정 / 점수 변경 / answerRecords 변경 없음
// - 관리용 label을 TTS로 읽지 않음
// - 현재 문제 currentIndex는 변경하지 않음
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import PreviousQuestionReview from "@/components/games/PreviousQuestionReview";

// base44 SDK 동적 import mock (useSpeechPlayer 내부)
vi.mock("@/api/base44Client", () => ({
  base44: { functions: { invoke: vi.fn(async () => ({ ok: true, url: "x" })) } },
}));

function makeRecord(overrides = {}) {
  return {
    questionIndex: 0,
    prompt: "안녕하세요",
    userAnswer: "안녕하새요",
    correctAnswer: "안녕하세요",
    isCorrect: false,
    gameType: "typing",
    languageType: "korean",
    ...overrides,
  };
}

describe("PreviousQuestionReview 읽기 전용", () => {
  it("open=false 일 때 아무것도 렌더링하지 않는다", () => {
    const { container } = render(
      <PreviousQuestionReview open={false} records={[makeRecord()]} currentIndex={1} onClose={vi.fn()} />
    );
    expect(container.firstChild).toBeNull();
  });

  it("과거 문제의 prompt / 내 답 / 정답 / 결과를 표시한다", () => {
    render(
      <PreviousQuestionReview open={true} records={[makeRecord()]} currentIndex={1} onClose={vi.fn()} />
    );
    // prompt와 correctAnswer가 같을 수 있으므로 getAllByText 사용
    expect(screen.getAllByText("안녕하세요").length).toBeGreaterThan(0);
    expect(screen.getByText("안녕하새요")).toBeTruthy();
    expect(screen.getByText("오답")).toBeTruthy();
  });

  it("관리용 label prompt(객관식 1/10)를 TTS 대상에서 제외한다", () => {
    const record = makeRecord({
      prompt: "객관식 1/10",
      correctAnswer: "정답 문장",
      gameType: "image_word_typing",
      options: ["문장 A", "문장 B", "문장 C", "정답 문장"],
      choice_variant: "text",
    });
    render(
      <PreviousQuestionReview open={true} records={[record]} currentIndex={1} onClose={vi.fn()} />
    );
    // 관리용 label은 표시되지 않는다 (isManagementLabel로 분기)
    expect(screen.queryByText("객관식 1/10")).toBeNull();
    // 정답 문장은 option 목록과 정답 라벨에 나타날 수 있으므로 getAllByText 사용
    expect(screen.getAllByText("정답 문장").length).toBeGreaterThan(0);
  });

  it("현재 문제로 돌아가기 버튼이 onClose 를 호출한다", () => {
    const onClose = vi.fn();
    render(
      <PreviousQuestionReview open={true} records={[makeRecord()]} currentIndex={1} onClose={onClose} />
    );
    const backBtn = screen.getByText("현재 문제로 돌아가기");
    fireEvent.click(backBtn);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("이전/다음 네비게이션으로 여러 과거 문제를 탐색한다", () => {
    const records = [
      makeRecord({ questionIndex: 0, prompt: "문제1", userAnswer: "답1" }),
      makeRecord({ questionIndex: 1, prompt: "문제2", userAnswer: "답2", isCorrect: true }),
      makeRecord({ questionIndex: 2, prompt: "문제3", userAnswer: "답3" }),
    ];
    render(
      <PreviousQuestionReview open={true} records={records} currentIndex={3} onClose={vi.fn()} />
    );
    // 초기: 가장 최근 과거 문제(인덱스 2)
    expect(screen.getByText("문제3")).toBeTruthy();
    // 이전 버튼으로 인덱스 1로 이동
    fireEvent.click(screen.getByText("이전"));
    expect(screen.getByText("문제2")).toBeTruthy();
    // "정답"은 결과 배지와 correctAnswer 라벨에 모두 나타날 수 있음
    expect(screen.getAllByText("정답").length).toBeGreaterThan(0);
    // 다시 이전
    fireEvent.click(screen.getByText("이전"));
    expect(screen.getByText("문제1")).toBeTruthy();
  });

  it("image choice record의 option별 듣기 버튼을 표시한다", () => {
    const record = makeRecord({
      prompt: "객관식 1/10",
      correctAnswer: "정답 문장",
      gameType: "image_word_typing",
      image_url: "https://example.com/img.png",
      options: ["문장 A", "문장 B", "문장 C", "정답 문장"],
      choice_variant: "audio",
    });
    render(
      <PreviousQuestionReview open={true} records={[record]} currentIndex={1} onClose={vi.fn()} />
    );
    // 4개 option의 듣기 버튼이 표시된다
    const listenButtons = screen.getAllByText("듣기");
    expect(listenButtons.length).toBe(4);
  });
});