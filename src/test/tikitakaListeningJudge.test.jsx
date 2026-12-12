import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import React from "react";

// base44.functions.invoke를 테스트에서 제어한다.
const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }));
vi.mock("@/api/base44Client", () => ({
  base44: { functions: { invoke: invokeMock } },
}));

// AuthProvider 없이 useAuth 스텁 제공 (비회원 상태).
vi.mock("@/lib/AuthContext", () => ({
  useAuth: () => ({
    isAuthenticated: false,
    user: null,
    authChecked: true,
    isLoadingAuth: false,
    isLoadingPublicSettings: false,
  }),
}));

// 음성 재생 훅(useSpeechPlayer)을 안정 참조 스텁으로 대체한다.
// (러너가 useSpeechPlayer를 사용하므로, 서버 TTS fallback invoke가 발생하지 않도록 스텁화)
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

import TikitakaGameRunner from "@/components/games/TikitakaGameRunner";
import ListeningGameRunner from "@/components/games/ListeningGameRunner";

const tikitakaConfig = {
  level: "beginner",
  gameType: "tikitaka",
  language: "korean",
  backTo: "/games/tikitaka",
  questions: [
    {
      question_code: "tk_1",
      revision: 1,
      game_type: "tikitaka",
      prompt: "가: 안녕하세요 / 나: ___",
      options: ["안녕", "반가워", "잘가", "고마워"],
      meaning: "",
      hint: "",
      example: "",
      example_translation: "",
      pronunciation: "",
      pronunciation_symbol: "",
    },
    {
      question_code: "tk_2",
      revision: 1,
      game_type: "tikitaka",
      prompt: "가: 감사합니다 / 나: ___",
      options: ["고마워", "안녕", "잘가", "반가워"],
      meaning: "",
      hint: "",
      example: "",
      example_translation: "",
      pronunciation: "",
      pronunciation_symbol: "",
    },
  ],
};

const listeningConfig = {
  level: "beginner",
  gameType: "listening",
  language: "korean",
  backTo: "/games/listening",
  questions: [
    {
      question_code: "ls_1",
      revision: 1,
      game_type: "listening",
      prompt: "오늘은 날씨가 좋습니다.",
      options: ["학교", "병원", "식당", "공원"],
      meaning: "",
      hint: "",
      pronunciation: "",
      pronunciation_symbol: "",
    },
    {
      question_code: "ls_2",
      revision: 1,
      game_type: "listening",
      prompt: "내일은 비가 옵니다.",
      options: ["비", "눈", "바람", "해"],
      meaning: "",
      hint: "",
      pronunciation: "",
      pronunciation_symbol: "",
    },
  ],
};

function correctJudgment(answer) {
  return {
    ok: true,
    is_correct: true,
    score: 10,
    correct_answer: answer,
    feedback: "정답입니다.",
    error_type: "none",
  };
}

beforeEach(() => {
  invokeMock.mockReset();
});

describe("TikitakaGameRunner — 답안 터치·판정·이동", () => {
  it("A/B. 정답 판정 성공 시 정답 표시 후 다음 문제로 이동 (첫 보기 index 0 포함)", async () => {
    invokeMock.mockResolvedValue(correctJudgment("안녕"));
    render(<TikitakaGameRunner config={tikitakaConfig} />, { wrapper: MemoryRouter });

    expect(screen.getByText("1 / 2")).toBeInTheDocument();
    // 첫 보기(선택지 중 하나) 터치 — shuffle 여부와 무관하게 해당 텍스트 버튼 클릭
    fireEvent.click(screen.getByText("안녕"));

    await waitFor(() =>
      expect(screen.getByText("정답입니다!")).toBeInTheDocument()
    );
    // 자동 이동 없음 — 여전히 첫 문제 유지
    expect(screen.getByText("1 / 2")).toBeInTheDocument();
    // "다음 문제" 버튼 클릭으로 다음 문제 이동
    fireEvent.click(screen.getByRole("button", { name: /다음 문제/ }));
    await waitFor(
      () => expect(screen.getByText("2 / 2")).toBeInTheDocument(),
      { timeout: 3000 }
    );
    expect(invokeMock).toHaveBeenCalledTimes(1);
    expect(invokeMock).toHaveBeenCalledWith(
      "judgeTikitakaAnswer",
      expect.objectContaining({
        question_code: "tk_1",
        selected_answer: "안녕",
      })
    );
  });

  it("C. 판정 실패 시 오류 안내 + 버튼 임금 해제 + 재시도 성공", async () => {
    invokeMock
      .mockResolvedValueOnce({ ok: false, error: "unauthenticated" })
      .mockResolvedValueOnce(correctJudgment("안녕"));
    render(<TikitakaGameRunner config={tikitakaConfig} />, { wrapper: MemoryRouter });

    fireEvent.click(screen.getByText("안녕"));
    await waitFor(() =>
      expect(
        screen.getByText("정답을 확인하지 못했습니다. 다시 시도해 주세요.")
      ).toBeInTheDocument()
    );

    // 실패 후 버튼이 다시 활성화 → 같은 답안 재터치로 재시도
    fireEvent.click(screen.getByText("안녕"));
    await waitFor(() =>
      expect(screen.getByText("정답입니다!")).toBeInTheDocument()
    );
    // 자동 이동 없음 — "다음 문제" 버튼 클릭으로 다음 문제 이동
    fireEvent.click(screen.getByRole("button", { name: /다음 문제/ }));
    await waitFor(
      () => expect(screen.getByText("2 / 2")).toBeInTheDocument(),
      { timeout: 3000 }
    );
    expect(invokeMock).toHaveBeenCalledTimes(2);
  });

  it("D. 빠른 두 번 터치 시 판정 요청은 한 번만", async () => {
    let resolveInvoke;
    invokeMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveInvoke = resolve;
        })
    );
    render(<TikitakaGameRunner config={tikitakaConfig} />, { wrapper: MemoryRouter });

    fireEvent.click(screen.getByText("안녕"));
    // 첫 요청이 진행 중일 때 두 번째 터치 → 잠금으로 차단
    fireEvent.click(screen.getByText("안녕"));
    expect(invokeMock).toHaveBeenCalledTimes(1);

    // 진행 중이던 요청을 정상 응답으로 완료
    await waitFor(() => expect(typeof resolveInvoke).toBe("function"));
    resolveInvoke(correctJudgment("안녕"));
    await waitFor(() =>
      expect(screen.getByText("정답입니다!")).toBeInTheDocument()
    );
  });
});

describe("ListeningGameRunner — 답안 터치·판정·이동", () => {
  it("A/B. 정답 판정 성공 시 정답 표시 후 다음 문제로 이동 (첫 보기 포함)", async () => {
    invokeMock.mockResolvedValue(correctJudgment("학교"));
    render(<ListeningGameRunner config={listeningConfig} />, { wrapper: MemoryRouter });

    expect(screen.getByText("1 / 2")).toBeInTheDocument();
    fireEvent.click(screen.getByText("학교"));

    await waitFor(() =>
      expect(screen.getByText("정답입니다!")).toBeInTheDocument()
    );
    // 자동 이동 없음 — 여전히 첫 문제 유지
    expect(screen.getByText("1 / 2")).toBeInTheDocument();
    // "다음 문제" 버튼 클릭으로 다음 문제 이동
    fireEvent.click(screen.getByRole("button", { name: /다음 문제/ }));
    await waitFor(
      () => expect(screen.getByText("2 / 2")).toBeInTheDocument(),
      { timeout: 3000 }
    );
    expect(invokeMock).toHaveBeenCalledTimes(1);
    expect(invokeMock).toHaveBeenCalledWith(
      "judgeListeningAnswer",
      expect.objectContaining({
        question_code: "ls_1",
        selected_answer: "학교",
      })
    );
    expect(invokeMock.mock.calls[0][1]).toHaveProperty("attempt_id");
    expect(typeof invokeMock.mock.calls[0][1].attempt_id).toBe("string");
  });

  it("D. 음성 재생 실패와 무관하게 답안 터치·판정 정상 동작", async () => {
    // useSpeechSynthesis 스텁은 speak가 항상 성공하지만,
    // 음성 상태가 답안 선택을 막지 않음을 검증한다.
    invokeMock.mockResolvedValue(correctJudgment("비"));
    render(<ListeningGameRunner config={listeningConfig} />, { wrapper: MemoryRouter });

    // 두 번째 문제의 보기 "비"는 첫 문제에는 없으므로 첫 문제 보기로 진입
    fireEvent.click(screen.getByText("학교"));
    await waitFor(() =>
      expect(screen.getByText("정답입니다!")).toBeInTheDocument()
    );
    // 자동 이동 없음 — "다음 문제" 버튼 클릭으로 다음 문제 이동
    fireEvent.click(screen.getByRole("button", { name: /다음 문제/ }));
    await waitFor(
      () => expect(screen.getByText("2 / 2")).toBeInTheDocument(),
      { timeout: 3000 }
    );
  });

  it("C. 판정 실패 시 오류 안내 후 재시도 가능", async () => {
    invokeMock
      .mockResolvedValueOnce({ ok: false, error: "question_not_found" })
      .mockResolvedValueOnce(correctJudgment("학교"));
    render(<ListeningGameRunner config={listeningConfig} />, { wrapper: MemoryRouter });

    fireEvent.click(screen.getByText("학교"));
    await waitFor(() =>
      expect(
        screen.getByText("정답을 확인하지 못했습니다. 다시 시도해 주세요.")
      ).toBeInTheDocument()
    );

    fireEvent.click(screen.getByText("학교"));
    await waitFor(() =>
      expect(screen.getByText("정답입니다!")).toBeInTheDocument()
    );
    // 자동 이동 없음 — "다음 문제" 버튼 클릭으로 다음 문제 이동
    fireEvent.click(screen.getByRole("button", { name: /다음 문제/ }));
    await waitFor(
      () => expect(screen.getByText("2 / 2")).toBeInTheDocument(),
      { timeout: 3000 }
    );
    expect(invokeMock).toHaveBeenCalledTimes(2);
  });
});