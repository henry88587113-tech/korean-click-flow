import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import React from "react";

vi.mock("@/lib/AuthContext", () => ({
  useAuth: () => ({
    isAuthenticated: false,
    user: null,
    authChecked: true,
    isLoadingAuth: false,
    isLoadingPublicSettings: false,
  }),
}));

const { saveResultMock } = vi.hoisted(() => ({ saveResultMock: vi.fn() }));
vi.mock("@/hooks/useGameResultSave", () => ({
  useGameResultSave: () => ({
    isAuthenticated: false,
    saveState: "idle",
    saveResult: saveResultMock,
  }),
}));

import ImageWordTypingGameRunner from "@/components/games/ImageWordTypingGameRunner";

const config = {
  level: "beginner",
  gameType: "image_word_typing",
  language: "korean",
  backTo: "/games/image-word-typing",
  questions: [
    {
      question_code: "iw_1",
      revision: 1,
      source_batch_code: "batch_iw",
      image_url: "https://example.com/img1.jpg",
      target_word_count: 1,
      words: ["거울"],
      aliases: {},
      time_limit: 60,
    },
    {
      question_code: "iw_2",
      revision: 1,
      source_batch_code: "batch_iw",
      image_url: "https://example.com/img2.jpg",
      target_word_count: 1,
      words: ["칫솔"],
      aliases: {},
      time_limit: 60,
    },
  ],
};

beforeEach(() => {
  saveResultMock.mockClear();
});

function renderRunner() {
  render(<ImageWordTypingGameRunner config={config} />, { wrapper: MemoryRouter });
}

async function typeAndSubmit(word) {
  const input = await screen.findByPlaceholderText("단어 하나 입력");
  fireEvent.change(input, { target: { value: word } });
  fireEvent.click(screen.getByRole("button", { name: /^확인$/ }));
}

describe("ImageWordTyping 이전 이미지 보기 (I1-I5)", () => {
  it("I1. 이미지 1 완료 후 이미지 2 진행 중 '이전 이미지 보기' 열면 과거 이미지 확인 모달 표시", async () => {
    renderRunner();
    // 이미지 1에서 "거울" 입력 → 1/1 달성 → 자동 다음 이미지 이동
    await typeAndSubmit("거울");
    await waitFor(() => expect(screen.getByText("이미지 2/2")).toBeInTheDocument());
    // 이전 이미지 보기 버튼 표시
    fireEvent.click(screen.getByRole("button", { name: /이전 이미지 보기/ }));
    await waitFor(() => expect(screen.getByText("과거 이미지 확인")).toBeInTheDocument());
  });

  it("I2. 이전 이미지에 실제로 입력했던 단어 목록(거울) 표시", async () => {
    renderRunner();
    await typeAndSubmit("거울");
    await waitFor(() => expect(screen.getByText("이미지 2/2")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /이전 이미지 보기/ }));
    await waitFor(() => expect(screen.getByText("과거 이미지 확인")).toBeInTheDocument());
    // 입력했던 단어 "거울" 표시
    expect(screen.getByText("거울")).toBeInTheDocument();
  });

  it("I3. 과거 이미지 모달에서 입력/확인 버튼 없음 (읽기 전용)", async () => {
    renderRunner();
    await typeAndSubmit("거울");
    await waitFor(() => expect(screen.getByText("이미지 2/2")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /이전 이미지 보기/ }));
    await waitFor(() => expect(screen.getByText("과거 이미지 확인")).toBeInTheDocument());
    // 모달(dialog) 내부에만 입력/확인 컨트롤이 없는지 검증 (게임 본체 입력창은 모달 뒤에 남아 있음)
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).queryByPlaceholderText("단어 하나 입력")).toBeNull();
    expect(within(dialog).queryByRole("button", { name: /^확인$/ })).toBeNull();
  });

  it("I4. 이전 이미지 보기 열고 닫아도 점수·answerRecords 변화 없음", async () => {
    renderRunner();
    await typeAndSubmit("거울");
    await waitFor(() => expect(screen.getByText("이미지 2/2")).toBeInTheDocument());
    // 이미지 1 완료로 10점(이미지당 최대 10점, 1/1 달성)
    expect(screen.getByText("10점")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /이전 이미지 보기/ }));
    await waitFor(() => expect(screen.getByText("과거 이미지 확인")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /현재 이미지로 돌아가기/ }));
    await waitFor(() => expect(screen.queryByText("과거 이미지 확인")).toBeNull());
    // 점수 변화 없음
    expect(screen.getByText("10점")).toBeInTheDocument();
  });

  it("I5. '현재 이미지로 돌아가기' 클릭 시 이미지 2 진행 상태 그대로", async () => {
    renderRunner();
    await typeAndSubmit("거울");
    await waitFor(() => expect(screen.getByText("이미지 2/2")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /이전 이미지 보기/ }));
    await waitFor(() => expect(screen.getByText("과거 이미지 확인")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /현재 이미지로 돌아가기/ }));
    await waitFor(() => expect(screen.queryByText("과거 이미지 확인")).toBeNull());
    // 여전히 이미지 2 진행 중
    expect(screen.getByText("이미지 2/2")).toBeInTheDocument();
  });
});