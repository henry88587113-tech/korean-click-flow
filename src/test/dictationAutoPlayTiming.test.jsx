// Dictation 다음 문제 자동재생 timing 안정화 테스트.
// 새 문제 전환 시: 이전 음성 cancel → 새 화면 렌더 → settling delay(300ms) → 새 prompt 재생.
// 화면 전환 전/동시에 새 음성이 시작되지 않고, stale timeout이 잘못된 문제를 재생하지 않는다.
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

// useSpeechPlayer mock — speak/cancel 을 vi.fn 으로捕获. speaking/loading=false.
const mocks = vi.hoisted(() => ({
  lastOptions: undefined,
  speak: vi.fn(() => true),
  cancel: vi.fn(() => {}),
  invoke: vi.fn(async () => ({
    data: { ok: true, is_correct: true, score: 10, correct_answer: "정답", feedback: "", error_type: "none" },
  })),
}));
vi.mock("@/hooks/useSpeechPlayer", () => ({
  useSpeechPlayer: (options) => {
    mocks.lastOptions = options;
    return {
      state: "idle",
      supported: true,
      speaking: false,
      loading: false,
      speak: mocks.speak,
      cancel: mocks.cancel,
    };
  },
}));

// useGameResultSave mock — 저장 로직 회피.
vi.mock("@/hooks/useGameResultSave", () => ({
  useGameResultSave: () => ({ isAuthenticated: false, saveState: "idle", saveResult: vi.fn() }),
}));

// useI18n mock — t(key) → key 문자열 반환.
vi.mock("@/i18n/I18nContext", () => ({
  useI18n: () => ({ t: (k) => k, locale: "ko" }),
}));

// base44.functions.invoke mock — judgeDictationAnswer 정답 응답.
vi.mock("@/api/base44Client", () => ({
  base44: { functions: { invoke: mocks.invoke } },
}));

import DictationGameRunner from "@/components/games/DictationGameRunner";

const speakMock = mocks.speak;
const cancelMock = mocks.cancel;

function makeConfig(questions) {
  return {
    questions,
    level: "beginner",
    language: "korean",
    backTo: "/games/listening-dictation",
  };
}

function renderRunner(config) {
  return render(
    <MemoryRouter>
      <DictationGameRunner config={config} />
    </MemoryRouter>
  );
}

async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

function startGame() {
  // 단판 ready 화면의 게임 시작 버튼
  fireEvent.click(screen.getByText("p2.run.gameStart"));
}

function getInput() {
  return screen.getByRole("textbox");
}

async function answerCurrent(answer) {
  const input = getInput();
  fireEvent.change(input, { target: { value: answer } });
  fireEvent.submit(input.closest("form"));
  await flushMicrotasks();
}

function clickNext() {
  // NextQuestionButton: 마지막 문제면 "결과 보기", 그 외 "다음 문제"
  const btn = screen.getByText("p2.run.nextQuestion") || screen.getByText("p2.run.seeResult");
  fireEvent.click(btn);
}

function clickManualListen() {
  // 큰 Volume2 버튼 (aria-label = playAria)
  fireEvent.click(screen.getByLabelText("p2.run.playAria"));
}

describe("Dictation 자동재생 timing 안정화", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    speakMock.mockClear();
    cancelMock.mockClear();
    mocks.invoke.mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("TEST A/B/C: 화면 전환 전 새 음성 없음 → 300ms 후 호박 재생 (요구르트 아님)", async () => {
    const config = makeConfig([
      { question_code: "D1", prompt: "요구르트", meaning: "yogurt" },
      { question_code: "D2", prompt: "호박", meaning: "pumpkin" },
    ]);
    renderRunner(config);
    // STEP1: 게임 시작 → Q1(요구르트) 즉시 재생 (handleStart)
    startGame();
    expect(speakMock).toHaveBeenCalledWith("요구르트");
    const speaksAfterStart = speakMock.mock.calls.length;

    // Q1 정답 제출
    await answerCurrent("요구르트");
    expect(screen.getByText("p2.run.nextQuestion")).toBeTruthy();

    // STEP: 다음 문제 클릭 — index 변경 직후/동시 새 음성 없음
    clickNext();
    // TEST A: 화면 전환 전(0ms) Q2 speak 호출 없음
    expect(speakMock.mock.calls.length).toBe(speaksAfterStart);

    // TEST B: 300ms settling 후 새 prompt 재생
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    // TEST C: 호박 재생, 요구르트 재생 금지 (이번 전환에서)
    expect(speakMock).toHaveBeenCalledWith("호박");
    // Q2 speak 는 정확히 1회 추가
    expect(speakMock.mock.calls.filter((c) => c[0] === "호박").length).toBe(1);
  });

  it("TEST D: 전환 시 cancel 로 기존 음성 정리 후 새 재생", async () => {
    const config = makeConfig([
      { question_code: "D1", prompt: "요구르트" },
      { question_code: "D2", prompt: "호박" },
    ]);
    renderRunner(config);
    startGame();
    await answerCurrent("요구르트");
    cancelMock.mockClear();
    clickNext();
    // 이전 음성 cleanup (handleNextQuestion cancel + effect cleanup cancel)
    expect(cancelMock).toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    expect(speakMock).toHaveBeenCalledWith("호박");
  });

  it("TEST E: 이전 문제 보기 진입 시 예약 자동음성 취소 → Q2 재생 안 됨", async () => {
    const config = makeConfig([
      { question_code: "D1", prompt: "요구르트" },
      { question_code: "D2", prompt: "호박" },
    ]);
    renderRunner(config);
    startGame();
    await answerCurrent("요구르트");
    clickNext();
    // Q2 진입 → 300ms 예약 상태. 이전 문제 보기 진입 전 Q2 미재생.
    const speaksBeforeReview = speakMock.mock.calls.length;
    expect(speakMock).not.toHaveBeenCalledWith("호박");

    // 이전 문제 보기 버튼 클릭 → 예약 timeout 취소
    fireEvent.click(screen.getByText("이전 문제 보기"));
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    // 예약 자동음성 취소로 Q2 재생 없음
    expect(speakMock.mock.calls.length).toBe(speaksBeforeReview);
    expect(speakMock).not.toHaveBeenCalledWith("호박");
  });

  it("TEST F: 수동 문제 듣기 → 새 prompt 재생, 예약 자동음성 중복 없음", async () => {
    const config = makeConfig([
      { question_code: "D1", prompt: "요구르트" },
      { question_code: "D2", prompt: "호박" },
    ]);
    renderRunner(config);
    startGame();
    await answerCurrent("요구르트");
    clickNext();
    // Q2 진입 직후(예약 상태) 수동 듣기
    expect(speakMock).not.toHaveBeenCalledWith("호박");
    clickManualListen();
    expect(speakMock).toHaveBeenCalledWith("호박");
    const manualSpeaks = speakMock.mock.calls.filter((c) => c[0] === "호박").length;
    // 예약 자동음성이 지연 후에도 추가 재생되지 않음
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    expect(speakMock.mock.calls.filter((c) => c[0] === "호박").length).toBe(manualSpeaks);
  });

  it("TEST H: 마지막 문제 결과 보기 → 새 문제 자동음성 예약 없음", async () => {
    const config = makeConfig([
      { question_code: "D1", prompt: "요구르트" },
      { question_code: "D2", prompt: "호박" },
    ]);
    renderRunner(config);
    startGame();
    // Q1
    await answerCurrent("요구르트");
    clickNext();
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    expect(speakMock).toHaveBeenCalledWith("호박");
    // Q2 (마지막)
    await answerCurrent("호박");
    expect(screen.getByText("p2.run.seeResult")).toBeTruthy();
    const speaksBeforeFinish = speakMock.mock.calls.length;
    fireEvent.click(screen.getByText("p2.run.seeResult"));
    // 결과 화면 전환 후에도 새 음성 예약 없음
    await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    expect(speakMock.mock.calls.length).toBe(speaksBeforeFinish);
  });

  it("TEST: 빠른 이동 stale 방지 — Q2 예약 후 Q3로 이동 시 Q2 stale 재생 없음, Q3 재생", async () => {
    const config = makeConfig([
      { question_code: "D1", prompt: "요구르트" },
      { question_code: "D2", prompt: "호박" },
      { question_code: "D3", prompt: "바나나" },
    ]);
    renderRunner(config);
    startGame();
    // Q1 → Q2 (Q2 자동재생 300ms 예약)
    await answerCurrent("요구르트");
    clickNext();
    // 200ms까지만 진행(예약 미실행)
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    expect(speakMock).not.toHaveBeenCalledWith("호박");
    // Q2 정답 제출 후 Q3로 이동 → Q2 예약 cleanup
    await answerCurrent("호박");
    clickNext();
    // 300ms 후 Q3(바나나) 재생, Q2(호박) stale 자동재생 없음
    await act(async () => { await vi.advanceTimersByTimeAsync(350); });
    expect(speakMock).toHaveBeenCalledWith("바나나");
    expect(speakMock).not.toHaveBeenCalledWith("호박");
  });

  it("TEST: Runner가 useSpeechPlayer에 받아쓰기 안정화 옵션 전달", () => {
    renderRunner(makeConfig([{ question_code: "D1", prompt: "요구르트" }]));
    expect(mocks.lastOptions).toEqual(
      expect.objectContaining({
        preferLanguageVoice: true,
        speakingWatchdogMs: 12000,
        retryBrowserOnceOnStall: true,
      })
    );
  });
});