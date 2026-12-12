import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import SentenceOrderGameRunner from "@/components/games/SentenceOrderGameRunner";

// ── Hook Mock ──────────────────────────────────────────────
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

// ── Config ─────────────────────────────────────────────────
const TWO_Q = {
  level: "beginner",
  questions: [
    { parts: ["안녕", "하세요"], answer: "안녕 하세요", meaning: "인사", question_code: "q1" },
    { parts: ["감사", "합니다"], answer: "감사 합니다", meaning: "고마움", question_code: "q2" },
  ],
};
const ONE_Q = {
  level: "beginner",
  questions: [
    { parts: ["안녕", "하세요"], answer: "안녕 하세요", meaning: "인사", question_code: "q1" },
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
function clickPiece(text) {
  fireEvent.click(screen.getByText(text));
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

// ── Setup / Teardown ───────────────────────────────────────
beforeEach(() => {
  vi.useFakeTimers();
  saveResultMock.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
});

// ── 자동 제출 ──────────────────────────────────────────────
describe("문장 나열 자동 제출", () => {
  it("1. 마지막 조각 선택 시 자동 제출", () => {
    renderGame(ONE_Q);
    selectAllInOrder(["안녕", "하세요"]);
    expect(screen.queryByText("정답입니다!")).toBeNull();
    advance(280);
    expect(screen.getByText("정답입니다!")).toBeInTheDocument();
  });

  it("2. 미완성 배열은 자동 제출되지 않음", () => {
    renderGame(ONE_Q);
    clickPiece("안녕"); // 1/2 선택
    advance(500);
    expect(screen.queryByText("정답입니다!")).toBeNull();
    expect(screen.queryByText("오답입니다.")).toBeNull();
  });

  it("3. 준비시간 중 조각을 빼면 자동 제출 취소", () => {
    renderGame(ONE_Q);
    selectAllInOrder(["안녕", "하세요"]); // 모두 선택 → 280ms 타이머 예약
    clickPiece("안녕"); // 280ms 경과 전 선택 해제 → 미완성 → 타이머 취소
    advance(500);
    expect(screen.queryByText("정답입니다!")).toBeNull();
    expect(screen.queryByText("오답입니다.")).toBeNull();
  });

  it("4. 정답 배열 자동 판정", () => {
    renderGame(ONE_Q);
    selectAllInOrder(["안녕", "하세요"]);
    advance(280);
    expect(screen.getByText("정답입니다!")).toBeInTheDocument();
  });

  it("5. 오답 배열 자동 판정", () => {
    renderGame(ONE_Q);
    selectAllInReverse(["안녕", "하세요"]);
    advance(280);
    expect(screen.getByText("오답입니다.")).toBeInTheDocument();
  });

  it("6. 정답 확인 버튼 없이 게임 진행", () => {
    renderGame(ONE_Q);
    expect(screen.queryByRole("button", { name: "정답 확인" })).toBeNull();
  });

  it("7. 정답 후 자동 이동 없음 — 다음 문제 버튼 클릭 시 이동", () => {
    renderGame(TWO_Q);
    selectAllInOrder(["안녕", "하세요"]);
    advance(280);
    expect(screen.getByText("정답입니다!")).toBeInTheDocument();
    advance(5000);
    expect(screen.getByText("1 / 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /다음 문제/ }));
    expect(screen.getByText("2 / 2")).toBeInTheDocument();
  });

  it("8. 오답 후 자동 이동 없음 — 다음 문제 버튼 클릭 시 이동", () => {
    renderGame(TWO_Q);
    selectAllInReverse(["안녕", "하세요"]);
    advance(280);
    expect(screen.getByText("오답입니다.")).toBeInTheDocument();
    advance(5000);
    expect(screen.getByText("1 / 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /다음 문제/ }));
    expect(screen.getByText("2 / 2")).toBeInTheDocument();
  });

  it("9. 마지막 문제 후 '결과 보기' 클릭 시 결과 화면", () => {
    renderGame(ONE_Q);
    selectAllInOrder(["안녕", "하세요"]);
    advance(280);
    expect(screen.getByRole("button", { name: /결과 보기/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /결과 보기/ }));
    expect(screen.getByRole("button", { name: /다시 하기/ })).toBeInTheDocument();
  });

  it("10. 더블클릭 중복 판정 방지 — 한 문제 1회만 채점", () => {
    renderGame(ONE_Q);
    selectAllInOrder(["안녕", "하세요"]);
    advance(280);
    expect(screen.getByText("정답 1개")).toBeInTheDocument();
    advance(500); // 800ms 이동 전까지 중복 판정 없음
    expect(screen.getByText("정답 1개")).toBeInTheDocument();
  });

  it("11. 타이머 중복 실행 방지 — 점수 1회만 증가", () => {
    renderGame(ONE_Q);
    selectAllInOrder(["안녕", "하세요"]);
    advance(280);
    expect(screen.getByText("10점")).toBeInTheDocument();
    advance(500);
    expect(screen.getByText("10점")).toBeInTheDocument();
  });

  it("12. 상단 정답 수 실시간 증가", () => {
    renderGame(ONE_Q);
    expect(screen.getByText("정답 0개")).toBeInTheDocument();
    selectAllInOrder(["안녕", "하세요"]);
    advance(280);
    expect(screen.getByText("정답 1개")).toBeInTheDocument();
  });

  it("13. 상단 오답 수 실시간 증가", () => {
    renderGame(ONE_Q);
    selectAllInReverse(["안녕", "하세요"]);
    advance(280);
    expect(screen.getByText("오답 1개")).toBeInTheDocument();
  });

  it("14. 다음 문제에서도 정답·오답 누적 유지", () => {
    renderGame(TWO_Q);
    // Q1 정답
    selectAllInOrder(["안녕", "하세요"]);
    advance(280);
    fireEvent.click(screen.getByRole("button", { name: /다음 문제/ }));
    // Q2 오답
    selectAllInReverse(["감사", "합니다"]);
    advance(280);
    expect(screen.getByText("정답 1개")).toBeInTheDocument();
    expect(screen.getByText("오답 1개")).toBeInTheDocument();
  });

  it("15. 다시 하기 시 정답·오답 0으로 초기화", () => {
    renderGame(ONE_Q);
    selectAllInOrder(["안녕", "하세요"]);
    advance(280);
    fireEvent.click(screen.getByRole("button", { name: /결과 보기/ }));
    fireEvent.click(screen.getByRole("button", { name: /다시 하기/ }));
    expect(screen.getByText("정답 0개")).toBeInTheDocument();
    expect(screen.getByText("오답 0개")).toBeInTheDocument();
    expect(screen.getByText("0점")).toBeInTheDocument();
  });

  it("16. 자동 제출 대기시간이 responseTime에 포함되지 않음", () => {
    renderGame(ONE_Q);
    advance(5000); // 5초 경과
    selectAllInOrder(["안녕", "하세요"]); // 완성 시점 = 5000ms
    advance(280); // 자동 제출 실행 (준비시간 280ms는 응답시간 제외)
    fireEvent.click(screen.getByRole("button", { name: /결과 보기/ }));
    expect(saveResultMock).toHaveBeenCalledTimes(1);
    const arg = saveResultMock.mock.calls[0][0];
    expect(arg.answerRecords[0].responseTimeMs).toBe(5000);
  });

  it("18. 상단 표시 렌더링 — 진행·시간·정답·오답·점수 모두 표시", () => {
    renderGame(TWO_Q);
    expect(screen.getByText("1 / 2")).toBeInTheDocument();
    expect(screen.getByText(/시간 00:00/)).toBeInTheDocument();
    expect(screen.getByText("정답 0개")).toBeInTheDocument();
    expect(screen.getByText("오답 0개")).toBeInTheDocument();
    expect(screen.getByText("0점")).toBeInTheDocument();
  });

  it("19. 운영 데이터 변경 없음 — 자동 제출은 저장 1회만 호출", () => {
    renderGame(ONE_Q);
    selectAllInOrder(["안녕", "하세요"]);
    advance(280);
    fireEvent.click(screen.getByRole("button", { name: /결과 보기/ }));
    expect(saveResultMock).toHaveBeenCalledTimes(1);
  });
});