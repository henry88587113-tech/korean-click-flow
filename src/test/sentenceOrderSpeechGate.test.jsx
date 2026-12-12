// 문장나열 학습형 수동 진행 + 음성 안전 정지 회귀 테스트.
// - 정답·오답 후 자동 이동 없음(5초/10초 대기해도 같은 문제 유지)
// - "다음 문제" 버튼 클릭 시 1개만 이동, 빠른 연속 클릭 중복 이동 방지
// - 마지막 문제 "결과 보기" 클릭 시 결과 화면
// - 판정 후 "문제 듣기" 정상 재생, 듣는 중 "다음 문제" 클릭 시 음성 안전 정지
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import SentenceOrderGameRunner from "@/components/games/SentenceOrderGameRunner";

// ── Speech Hook Mock (controllable) ────────────────────────
const speech = vi.hoisted(() => ({ speaking: false, loading: false }));
const speakMock = vi.hoisted(() => vi.fn());
const cancelMock = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/useSpeechPlayer", () => ({
  useSpeechPlayer: () => ({
    state: speech.speaking ? "speaking" : speech.loading ? "loading" : "idle",
    supported: true,
    speaking: speech.speaking,
    loading: speech.loading,
    speak: speakMock,
    cancel: cancelMock,
  }),
}));

// ── Save Mock ──────────────────────────────────────────────
const saveResultMock = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/useGameResultSave", () => ({
  useGameResultSave: () => ({
    isAuthenticated: true,
    saveState: "idle",
    saveResult: saveResultMock,
    retrySave: () => {},
    resetSave: () => {},
  }),
}));

// ── Config ────────────────────────────────────────────────
const TWO_Q = {
  level: "beginner",
  questions: [
    { parts: ["안녕", "하세요"], answer: "안녕 하세요", meaning: "인사", question_code: "q1" },
    { parts: ["감사", "합니다"], answer: "감사 합니다", meaning: "고마움", question_code: "q2" },
  ],
};

// ── Helpers ────────────────────────────────────────────────
function renderGame(config) {
  return render(
    <MemoryRouter>
      <SentenceOrderGameRunner config={config} />
    </MemoryRouter>
  );
}
function selectAllInOrder(parts) {
  for (const text of parts) fireEvent.click(screen.getByText(text));
}
function selectAllInReverse(parts) {
  for (const text of [...parts].reverse()) fireEvent.click(screen.getByText(text));
}
function advance(ms) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

// ── Setup / Teardown ──────────────────────────────────────
beforeEach(() => {
  vi.useFakeTimers();
  saveResultMock.mockClear();
  speakMock.mockClear();
  cancelMock.mockClear();
  speech.speaking = false;
  speech.loading = false;
});
afterEach(() => {
  vi.useRealTimers();
});

describe("문장나열 학습형 수동 진행", () => {
  it("TEST1: 정답 제출 후 자동 이동 없음", () => {
    renderGame(TWO_Q);
    selectAllInOrder(["안녕", "하세요"]);
    advance(280); // 자동 제출 → 정답 판정
    advance(5000); // 5초 대기
    expect(screen.getByText("1 / 2")).toBeInTheDocument();
  });

  it("TEST2: 오답 제출 후 자동 이동 없음", () => {
    renderGame(TWO_Q);
    selectAllInReverse(["안녕", "하세요"]);
    advance(280); // 자동 제출 → 오답 판정
    advance(5000);
    expect(screen.getByText("1 / 2")).toBeInTheDocument();
  });

  it("TEST3: 10초 대기해도 같은 문제 피드백 유지", () => {
    renderGame(TWO_Q);
    selectAllInOrder(["안녕", "하세요"]);
    advance(280);
    advance(10000);
    expect(screen.getByText("1 / 2")).toBeInTheDocument();
    expect(screen.getByText("정답입니다!")).toBeInTheDocument();
  });

  it("TEST4: 다음 문제 클릭 시 1개만 이동", () => {
    renderGame(TWO_Q);
    selectAllInOrder(["안녕", "하세요"]);
    advance(280);
    fireEvent.click(screen.getByRole("button", { name: /다음 문제/ }));
    expect(screen.getByText("2 / 2")).toBeInTheDocument();
  });

  it("TEST5: 빠른 연속 클릭 — 중복 이동 없음(결과 화면 미진입)", () => {
    renderGame(TWO_Q);
    selectAllInOrder(["안녕", "하세요"]);
    advance(280);
    const btn = screen.getByRole("button", { name: /다음 문제/ });
    fireEvent.click(btn);
    fireEvent.click(btn); // advancingRef 로 차단
    fireEvent.click(btn);
    expect(screen.getByText("2 / 2")).toBeInTheDocument();
    // Q2 도달 후 결과 화면으로 넘어가지 않음(중복 이동 없음)
    expect(screen.queryByRole("button", { name: /다시 하기/ })).toBeNull();
  });

  it("TEST6: 마지막 문제 '결과 보기' 클릭 시 결과 화면", () => {
    renderGame({ level: "beginner", questions: [TWO_Q.questions[0]] });
    selectAllInOrder(["안녕", "하세요"]);
    advance(280);
    fireEvent.click(screen.getByRole("button", { name: /결과 보기/ }));
    expect(screen.getByRole("button", { name: /다시 하기/ })).toBeInTheDocument();
  });

  it("TEST7: 판정 후 '문제 듣기' 클릭 시 정상 재생", () => {
    renderGame(TWO_Q);
    selectAllInOrder(["안녕", "하세요"]);
    advance(280);
    expect(screen.getByText("정답입니다!")).toBeInTheDocument();
    const listenBtn = screen.getByRole("button", { name: /문제 듣기|다시 듣기/ });
    fireEvent.click(listenBtn);
    expect(speakMock).toHaveBeenCalled();
  });

  it("TEST8: 음성 재생 중이어도 자동 이동 없음, '다음 문제' 클릭 시 음성 정지 후 이동", () => {
    renderGame(TWO_Q);
    selectAllInOrder(["안녕", "하세요"]);
    advance(280);
    speech.speaking = true; // 문제 듣기 재생 중
    advance(5000); // 자동 이동 없음
    expect(screen.getByText("1 / 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /다음 문제/ }));
    expect(cancelMock).toHaveBeenCalled(); // 음성 안전 정지
    expect(screen.getByText("2 / 2")).toBeInTheDocument();
  });
});