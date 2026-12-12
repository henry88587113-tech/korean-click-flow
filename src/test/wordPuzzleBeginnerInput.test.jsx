/**
 * word_puzzle beginner 입력/판정 흐름 테스트.
 *
 * 검증 대상 — WordPuzzleGameRunner beginner 모드:
 * 1. 2글자 단어(보다)에서 첫 글자(보)만으로는 판정되지 않는다.
 * 2. 마지막 글자(다) 입력 즉시 judgeWordPuzzleWord 정확히 1회 호출 (next state 기준).
 * 3. 정답 → 보드 초록 + "맞았어요! +10점" 피드백.
 * 4. 오답 → 빨간 X + "틀렸어요. 다시 해보세요." + mistake_count 증가.
 * 5. 오답 후 650ms 뒤 재입력 가능.
 * 6. 교차 셀이 이미 확정된 단어도 나머지 칸만 채우면 정상 판정(확정 글자 포함 user_answer).
 * 7. 정답 확인 버튼으로도 동일 submitCurrentWord 경로 판정.
 * 8. 자동판정 + 확인버튼 / 더블탭 — 서버 판정 중복 호출 없음 (judgingRef 잠금).
 * 9. 완료된 단어는 다시 활성화·수정 불가.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import WordPuzzleGameRunner from "@/components/games/WordPuzzleGameRunner";
import { judgeWordPuzzleWord } from "@/services/wordPuzzleService";

vi.mock("@/services/wordPuzzleService", () => ({
  WORD_PUZZLE_TOTAL_WORDS: 10,
  WORD_PUZZLE_POINTS_PER_WORD: 10,
  WORD_PUZZLE_MAX_SCORE: 100,
  WORD_PUZZLE_TOTAL_SECONDS: 300,
  WORD_PUZZLE_LEVELS: ["beginner", "intermediate_advanced"],
  fetchWordPuzzle: vi.fn(),
  judgeWordPuzzleWord: vi.fn(async () => ({ ok: true, isCorrect: true })),
  fetchWordPuzzleAnswerKeys: vi.fn(async () => ({ ok: true, answers: {} })),
}));

vi.mock("@/hooks/useGameAccessGate", () => ({
  useGameAccessGate: () => ({
    profileLoading: false,
    blockReason: null,
    requestStart: (cb) => cb(),
    clearBlock: () => {},
  }),
}));

vi.mock("@/hooks/useGameResultSave", () => ({
  useGameResultSave: () => ({
    isAuthenticated: false,
    saveState: "idle",
    saveResult: vi.fn(),
    retrySave: vi.fn(),
    resetSave: vi.fn(),
  }),
}));

// ===== 5x5 테스트 퍼즐 — 10단어, 교차 포함 =====
// across: 1 보다(0,0) 2 바보(1,0) 3 나무(2,0) 4 가방(3,0) 5 눈물(4,0)
// down:   6 보바(0,0) 7 다보(0,1) 8 나가(2,0) 9 무방(2,1) 10 눈(4,0)
const WORD_DEFS = [
  { no: 1, dir: "across", row: 0, col: 0, ans: "보다", pool: ["보", "다", "나"] },
  { no: 2, dir: "across", row: 1, col: 0, ans: "바보", pool: ["바", "보", "나"] },
  { no: 3, dir: "across", row: 2, col: 0, ans: "나무", pool: ["나", "무", "가"] },
  { no: 4, dir: "across", row: 3, col: 0, ans: "가방", pool: ["가", "방", "눈"] },
  { no: 5, dir: "across", row: 4, col: 0, ans: "눈물", pool: ["눈", "물", "가"] },
  { no: 6, dir: "down", row: 0, col: 0, ans: "보바", pool: ["보", "바", "다"] },
  { no: 7, dir: "down", row: 0, col: 1, ans: "다보", pool: ["다", "보", "무"] },
  { no: 8, dir: "down", row: 2, col: 0, ans: "나가", pool: ["나", "가", "방"] },
  { no: 9, dir: "down", row: 2, col: 1, ans: "무방", pool: ["무", "방", "눈"] },
  { no: 10, dir: "down", row: 4, col: 0, ans: "눈", pool: ["눈", "물", "가"] },
];
const ANSWERS = Object.fromEntries(WORD_DEFS.map((d) => [d.no, d.ans]));

function makeRelayWords() {
  return WORD_DEFS.map((d) => ({
    question_code: "wp_test_0001",
    revision: 1,
    game_type: "word_puzzle",
    source_batch_code: "wp_test_batch",
    puzzle_id: "wp_test",
    category: "테스트",
    level: "beginner",
    grid_rows: 5,
    grid_cols: 5,
    blocked_cells: [],
    words: undefined, // 릴레이 word DTO — normalize가 릴레이 분기로 진입
    word_no: d.no,
    direction: d.dir,
    start_row: d.row,
    start_col: d.col,
    length: d.ans.length,
    clue: `clue-${d.no}`,
    tile_pool: d.pool,
  }));
}

function renderRunner(onRelayComplete = vi.fn()) {
  return render(
    <MemoryRouter>
      <WordPuzzleGameRunner
        executionMode="relay"
        questionsOverride={makeRelayWords()}
        difficulty="beginner"
        onRelayComplete={onRelayComplete}
      />
    </MemoryRouter>
  );
}

/** 보드 grid의 셀 div 목록 (row-major: index = r*5 + c) */
function boardCells(container) {
  return container.querySelector(".grid")?.querySelectorAll(":scope > div") || [];
}

async function clickTile(text) {
  const tiles = await waitFor(() => {
    const found = screen
      .getAllByRole("button", { name: text })
      .filter((el) => el.className.includes("bg-blue-50"));
    if (found.length === 0) throw new Error(`tile ${text} not found`);
    return found;
  });
  fireEvent.click(tiles[0]);
}

function findClue(no) {
  return screen.getByRole("button", { name: new RegExp(`clue-${no} \\(`) });
}

function judgeCalls() {
  return judgeWordPuzzleWord.mock.calls.map((c) => c[0]);
}

beforeEach(() => {
  vi.clearAllMocks();
  judgeWordPuzzleWord.mockImplementation(async ({ wordNo, userAnswer }) => ({
    ok: true,
    isCorrect: userAnswer === ANSWERS[wordNo],
  }));
});

afterEach(() => {
  cleanup();
});

describe("word_puzzle beginner 입력/판정", () => {
  it("1+2. 첫 글자만으로는 판정 없음 → 마지막 글자 입력 즉시 정확히 1회 판정(user_answer=보다)", async () => {
    renderRunner();
    await clickTile("보");
    expect(judgeCalls()).toHaveLength(0); // 1. 아직 미완성 — 판정 없음
    await clickTile("다");
    await waitFor(() => expect(judgeCalls()).toHaveLength(1)); // 2. 마지막 입력 즉시 1회
    const call = judgeCalls()[0];
    expect(call.userAnswer).toBe("보다");
    expect(call.wordNo).toBe(1);
    // 다 입력이 next state에 포함되어 조립되었는지(빈 답 아님)
    expect(call.userAnswer.length).toBe(2);
  });

  it("3. 정답 — 보드 초록 글자 공개 + 맞았어요! +10점", async () => {
    const { container } = renderRunner();
    await clickTile("보");
    await clickTile("다");
    await waitFor(() => screen.getByText("맞았어요! +10점"));
    const cells = boardCells(container);
    // w1 across (0,0)-(0,1) → 1,2번째 셀 초록 + 보/다
    expect(cells[0].className).toContain("bg-emerald-100");
    expect(cells[1].className).toContain("bg-emerald-100");
    expect(cells[0].textContent).toContain("보");
    expect(cells[1].textContent).toContain("다");
  });

  it("4+5. 오답 — 빨간 X + 틀렸어요 + 실수 1회, 650ms 뒤 재입력 가능", async () => {
    judgeWordPuzzleWord.mockImplementation(async () => ({ ok: true, isCorrect: false }));
    const { container } = renderRunner();
    await clickTile("보");
    await clickTile("다");
    await waitFor(() => screen.getByText("틀렸어요. 다시 해보세요."));
    const cells = boardCells(container);
    expect(cells[0].className).toContain("bg-red-100"); // 빨간 X 플래시
    // 오답 판정도 정확히 1회
    expect(judgeCalls()).toHaveLength(1);
    // 650ms 뒤 재입력 가능 — 조각 버튼 재활성화 확인
    await waitFor(
      () => {
        const tile = screen.getAllByRole("button", { name: "보" }).find((el) => !el.disabled);
        if (!tile) throw new Error("tile not re-enabled yet");
      },
      { timeout: 2000 }
    );
    // 재시도 후 정답 처리 가능 (mock을 정답으로 복구)
    judgeWordPuzzleWord.mockImplementation(async ({ wordNo, userAnswer }) => ({
      ok: true,
      isCorrect: userAnswer === ANSWERS[wordNo],
    }));
    await clickTile("보");
    await clickTile("다");
    await waitFor(() => screen.getByText("맞았어요! +10점"));
  });

  it("6. 교차 셀 확정 단어 — 6번(down 보바) 풀어 (0,0) 확정 후 1번(보다)은 다만 채워도 '보다'로 판정", async () => {
    renderRunner();
    // 6번 활성화 — clue 클릭
    fireEvent.click(findClue(6));
    await clickTile("보");
    await clickTile("바");
    await waitFor(() => expect(judgeCalls()).toHaveLength(1));
    expect(judgeCalls()[0]).toMatchObject({ wordNo: 6, userAnswer: "보바" });
    // 자동 이동 후 다시 1번 활성화 — (0,0)은 이미 확정(보)
    await waitFor(() => findClue(1), { timeout: 2000 });
    fireEvent.click(findClue(1));
    // 1번은 확정 글자 보(0,0)가 있으므로 다 하나만 채워도 완성
    await waitFor(
      () => {
        const tiles = screen
          .getAllByRole("button", { name: "다" })
          .filter((el) => el.className.includes("bg-blue-50") && !el.disabled);
        if (tiles.length === 0) throw new Error("tile 다 not found");
      },
      { timeout: 2000 }
    );
    await clickTile("다");
    await waitFor(() => expect(judgeCalls()).toHaveLength(2));
    expect(judgeCalls()[1]).toMatchObject({ wordNo: 1, userAnswer: "보다" });
  });

  it("7. 정답 확인 버튼 — 자동판정 실패(오류) 후 버튼으로 동일 경로 재판정", async () => {
    judgeWordPuzzleWord.mockImplementationOnce(async () => ({ ok: false, error: "judge_failed" }));
    renderRunner();
    await clickTile("보");
    await clickTile("다");
    await waitFor(() => screen.getByText("일시적 판정 오류 — 다시 시도해 주세요."));
    expect(judgeCalls()).toHaveLength(1);
    // 오류 피드백 종료 대기 — 입력은 유지되고 버튼 활성
    await waitFor(
      () => {
        const btn = screen.getByRole("button", { name: "정답 확인" });
        if (btn.disabled) throw new Error("submit button still disabled");
      },
      { timeout: 2000 }
    );
    fireEvent.click(screen.getByRole("button", { name: "정답 확인" }));
    await waitFor(() => expect(judgeCalls()).toHaveLength(2));
    expect(judgeCalls()[1]).toMatchObject({ wordNo: 1, userAnswer: "보다" });
    await waitFor(() => screen.getByText("맞았어요! +10점"));
  });

  it("8. 자동판정 진행 중 더블탭·확인버튼 — 판정 중복 호출 없음", async () => {
    let resolveJudge;
    judgeWordPuzzleWord.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveJudge = () => resolve({ ok: true, isCorrect: true });
        })
    );
    renderRunner();
    await clickTile("보");
    await clickTile("다"); // 자동판정 시작 — pending
    await waitFor(() => expect(judgeCalls()).toHaveLength(1));
    // 판정 대기 중 완료 단어 클릭·확인버튼 클릭 시도 — 사용한 조각은 목록에서 제거된다(탭 대상 없음)
    fireEvent.click(findClue(1));
    const submitBtn = screen.queryByRole("button", { name: "정답 확인" });
    if (submitBtn && !submitBtn.disabled) fireEvent.click(submitBtn);
    expect(judgeCalls()).toHaveLength(1); // 잠금 — 중복 없음
    resolveJudge();
    await waitFor(() => screen.getByText("맞았어요! +10점"));
    expect(judgeCalls()).toHaveLength(1);
  });

  it("9. 완료된 단어는 재활성화·수정 불가", async () => {
    renderRunner();
    await clickTile("보");
    await clickTile("다");
    await waitFor(() => screen.getByText("맞았어요! +10점"));
    // 자동 이동 대기 — 2번 활성화
    await waitFor(
      () => {
        const clue2 = findClue(2);
        if (!clue2.className.includes("bg-blue-100")) throw new Error("not advanced yet");
      },
      { timeout: 2500 }
    );
    // 완료된 1번 clue 클릭 — 활성화 무시
    fireEvent.click(findClue(1));
    await waitFor(() => {
      expect(findClue(2).className).toContain("bg-blue-100");
      expect(findClue(1).className).toContain("bg-emerald-50");
    });
    // 2번 조각 입력 시 2번으로 판정되어야 함(1번으로 재판정 불가)
    await clickTile("바");
    await clickTile("보");
    await waitFor(() => expect(judgeCalls()).toHaveLength(2));
    expect(judgeCalls()[1]).toMatchObject({ wordNo: 2, userAnswer: "바보" });
  });
});