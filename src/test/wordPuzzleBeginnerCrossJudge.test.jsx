/**
 * word_puzzle beginner 교차·반복 음절 판정 재현/검증 테스트.
 *
 * 재현 대상 버그: 패스·3회 오답으로 공개된(빨간) 교차 글자가 입력 대상 제외·
 * user_answer 조립 어느 쪽에도 반영되지 않아, 학생이 나머지 글자만 올바르게
 * 배치해도 타일이 빨간 교차칸으로 밀려나 오답 판정되던 케이스.
 *
 * 검증 시나리오:
 * 1. 교차 글자 0개 단어 — 정확 배치 → 정답
 * 2. 교차 글자 1개(초록, 다른 단어 먼저 정답) — 나머지만 배치 → 정답(확정 글자 포함)
 * 3. 교차 글자 2개 이상(초록) — 나머지만 배치 → 정답
 * 4. 기다리다 반복 음절(다×2) — 동일 음절 타일 2개가 독립적으로 배치 가능
 * 5. 빨간(패스) 교차칸 포함 단어 — 나머지만 배치 → 확정 글자 포함 정답
 * 6. PC 드래그 배치 — 드롭 칸 배치 + 조립 cell 순서 검증
 * 7. 단판(single) 모드 — 동일 시나리오 정답
 * 8. 사용한 타일은 목록에서 제거되고, 동일 음절 중복 타일은 남는다
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, waitFor, cleanup, fireEvent, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import WordPuzzleGameRunner from "@/components/games/WordPuzzleGameRunner";
import {
  judgeWordPuzzleWord,
  fetchWordPuzzle,
  revealWordPuzzleWord,
} from "@/services/wordPuzzleService";

vi.mock("@/services/wordPuzzleService", () => ({
  WORD_PUZZLE_TOTAL_WORDS: 10,
  WORD_PUZZLE_POINTS_PER_WORD: 10,
  WORD_PUZZLE_MAX_SCORE: 100,
  WORD_PUZZLE_TOTAL_SECONDS: 300,
  WORD_PUZZLE_LEVELS: ["beginner", "intermediate_advanced"],
  fetchWordPuzzle: vi.fn(),
  judgeWordPuzzleWord: vi.fn(async () => ({ ok: true, isCorrect: true })),
  revealWordPuzzleWord: vi.fn(async () => ({ ok: true, answer: "" })),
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

// ===== 5x5 테스트 퍼즐 — 10단어, 초록/빨간 교차 + 반복 음절 =====
// w1 down (0,2)  가다라 : (0,2)가 (1,2)다 (2,2)라
// w2 across(1,1) 기다리다: (1,1)기 (1,2)다※교차 (1,3)리 (1,4)다 — 다 2회 반복
// w3 across(0,0) 바나 / w4 down(0,0) 바보 — (0,0) 교차
// 그 외 6~10: 교차 없는 채움 단어
const WORD_DEFS = [
  { no: 1, dir: "down", row: 0, col: 2, ans: "가다라", pool: ["가", "다", "라", "나"] },
  { no: 2, dir: "across", row: 1, col: 1, ans: "기다리다", pool: ["기", "다", "리", "다", "가"] },
  { no: 3, dir: "across", row: 0, col: 0, ans: "바나", pool: ["바", "나", "라"] },
  { no: 4, dir: "down", row: 0, col: 0, ans: "바보", pool: ["바", "보", "나"] },
  { no: 5, dir: "across", row: 3, col: 0, ans: "나무", pool: ["나", "무", "가"] },
  { no: 6, dir: "down", row: 2, col: 4, ans: "눈물", pool: ["눈", "물", "가"] },
  { no: 7, dir: "across", row: 4, col: 0, ans: "가방", pool: ["가", "방", "눈"] },
  { no: 8, dir: "down", row: 3, col: 2, ans: "사과", pool: ["사", "과", "나"] },
  { no: 9, dir: "across", row: 4, col: 3, ans: "하늘", pool: ["하", "늘", "가"] },
  { no: 10, dir: "down", row: 2, col: 3, ans: "토끼", pool: ["토", "끼", "나"] },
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
    word_no: d.no,
    direction: d.dir,
    start_row: d.row,
    start_col: d.col,
    length: d.ans.length,
    clue: `clue-${d.no}`,
    tile_pool: d.pool,
  }));
}

function makeSinglePuzzleDto() {
  return {
    question_code: "wp_test_single",
    source_batch_code: "wp_test_batch",
    puzzle_id: "wp_test",
    category: "테스트",
    level: "beginner",
    grid_rows: 5,
    grid_cols: 5,
    blocked_cells: [],
    words: WORD_DEFS.map((d) => ({
      word_no: d.no,
      direction: d.dir,
      start_row: d.row,
      start_col: d.col,
      length: d.ans.length,
      clue: `clue-${d.no}`,
      tile_pool: d.pool,
    })),
  };
}

function renderRelay(onRelayComplete = vi.fn()) {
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

function renderSingle() {
  fetchWordPuzzle.mockResolvedValue({ ok: true, puzzle: makeSinglePuzzleDto() });
  return render(
    <MemoryRouter>
      <WordPuzzleGameRunner executionMode="single" difficulty="beginner" />
    </MemoryRouter>
  );
}

function boardCells(container) {
  return container.querySelector(".grid")?.querySelectorAll(":scope > div") || [];
}

async function clickTile(text) {
  const tiles = await waitFor(() => {
    const found = screen
      .getAllByRole("button", { name: text })
      .filter((el) => el.className.includes("bg-blue-50") && !el.disabled);
    if (found.length === 0) throw new Error(`tile ${text} not found`);
    return found;
  });
  fireEvent.click(tiles[0]);
}

function findClue(no) {
  return screen.getByRole("button", { name: new RegExp(`clue-${no} \\(`) });
}

async function selectWord(no) {
  await waitFor(() => {
    const clue = findClue(no);
    if (clue.className.includes("bg-emerald-50") || clue.className.includes("bg-red-50")) {
      throw new Error(`word ${no} is locked`);
    }
  });
  fireEvent.click(findClue(no));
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
  revealWordPuzzleWord.mockImplementation(async ({ wordNo }) => ({
    ok: true,
    answer: ANSWERS[wordNo] || "",
  }));
});

afterEach(() => {
  cleanup();
});

describe("word_puzzle beginner 교차·반복 음절 판정", () => {
  it("1. 교차 글자 0개 — 나무 정확 배치 → user_answer=나무, is_correct=true", async () => {
    renderRelay();
    await selectWord(5);
    await clickTile("나");
    await clickTile("무");
    await waitFor(() => expect(judgeCalls()).toHaveLength(1));
    expect(judgeCalls()[0]).toMatchObject({ wordNo: 5, userAnswer: "나무" });
  });

  it("2. 초록 교차 1개 — 가다라 정답 후 기다리다: 나머지만 배치 → 확정 글자 포함 기다리다", async () => {
    renderRelay();
    // w1 (초기 활성) 정답 — (1,2) 다 확정
    await clickTile("가");
    await clickTile("다");
    await clickTile("라");
    await waitFor(() => expect(judgeCalls()).toHaveLength(1));
    expect(judgeCalls()[0]).toMatchObject({ wordNo: 1, userAnswer: "가다라" });
    // 자동 이동 대기 후 w2 선택
    await waitFor(
      () => {
        if (!findClue(2).className.includes("bg-blue-100")) throw new Error("not advanced");
      },
      { timeout: 2500 }
    );
    // (1,2) 확정 — 기/리/다만 배치
    await clickTile("기");
    await clickTile("리");
    await clickTile("다");
    await waitFor(() => expect(judgeCalls()).toHaveLength(2));
    expect(judgeCalls()[1]).toMatchObject({ wordNo: 2, userAnswer: "기다리다" });
  });

  it("3. 초록 교차 2개 — 바나 정답 후 바보: 보만 배치 → 바보", async () => {
    renderRelay();
    await selectWord(3);
    await clickTile("바");
    await clickTile("나");
    await waitFor(() => expect(judgeCalls()).toHaveLength(1));
    expect(judgeCalls()[0]).toMatchObject({ wordNo: 3, userAnswer: "바나" });
    // w3 정답 피드백(900ms) 종료 후 4번 선택 가능 — 피드백 중 클릭은 무시되므로 재시도
    await waitFor(
      () => {
        fireEvent.click(findClue(4));
        if (!findClue(4).className.includes("bg-blue-100")) throw new Error("not active yet");
      },
      { timeout: 2500 }
    );
    // 자동 이동 타이머가 학생의 명시 선택을 덮어쓰지 않는지 확인
    // — 타이머 만료 시점에 React 상태 갱신이 일어나므로 act()로 감싼다.
    await act(() => new Promise((resolve) => setTimeout(resolve, 350)));
    expect(findClue(4).className).toContain("bg-blue-100");
    // (0,0) 바 확정 — 보만 배치
    await clickTile("보");
    await waitFor(() => expect(judgeCalls()).toHaveLength(2));
    expect(judgeCalls()[1]).toMatchObject({ wordNo: 4, userAnswer: "바보" });
  });

  it("4. 반복 음절(다×2) — 동일 음절 타일 2개가 독립 배치되고 각 셀에 값이 저장된다", async () => {
    const { container } = renderRelay();
    await selectWord(2);
    await clickTile("다");
    // 첫 다 사용 후에도 두 번째 다 타일이 남아 있어야 한다
    await waitFor(() => {
      const das = screen
        .getAllByRole("button", { name: "다" })
        .filter((el) => el.className.includes("bg-blue-50") && !el.disabled);
      if (das.length === 0) throw new Error("second 다 tile missing");
    });
    await clickTile("다");
    const cells = boardCells(container);
    // w2 across (1,1)-(1,4) → cell index 6,7,8,9
    expect(cells[6].textContent).toContain("다");
    expect(cells[7].textContent).toContain("다");
    // 잔여 타일 — 기/리/가만 남는다(다 소진)
    await clickTile("리");
    await clickTile("기");
    await waitFor(() => expect(judgeCalls()).toHaveLength(1));
    // 다,다,리,기 순 배치 → user_answer=다다리기 (조립은 cell 순서)
    expect(judgeCalls()[0]).toMatchObject({ wordNo: 2, userAnswer: "다다리기" });
  });

  it("5. 빨간(패스) 교차칸 — 패스로 공개된 교차 글자가 user_answer에 포함되고 나머지만 배치해도 정답", async () => {
    renderRelay();
    // w1 패스 — (0,2)가 (1,2)다 (2,2)라 빨간 공개
    const passBtn = screen.getByRole("button", { name: "패스" });
    fireEvent.click(passBtn);
    await waitFor(() => expect(revealWordPuzzleWord).toHaveBeenCalled());
    // 자동 이동 대기 — 남은 첫 단어 w2 활성화
    await waitFor(
      () => {
        if (!findClue(2).className.includes("bg-blue-100")) throw new Error("not advanced");
      },
      { timeout: 2500 }
    );
    // (1,2) 빨간 다 확정 — 기/리/다만 배치 → 기 + (빨간 다) + 리 + 다
    await clickTile("기");
    await clickTile("리");
    await clickTile("다");
    await waitFor(() => expect(judgeCalls()).toHaveLength(1));
    expect(judgeCalls()[0]).toMatchObject({ wordNo: 2, userAnswer: "기다리다" });
  });

  it("6. PC 드래그 — 드롭 칸에 배치되고 조립은 cell 순서 (기→(1,1) 드래그, 리→(1,3) 드래그, 다 클릭)", async () => {
    const { container } = renderRelay();
    await selectWord(2);
    const cells = boardCells(container);
    const dropAt = (cellIndex, tileText) => {
      const target = cells[cellIndex];
      const orig = document.elementFromPoint;
      document.elementFromPoint = () => target;
      try {
        const tile = screen
          .getAllByRole("button", { name: tileText })
          .filter((el) => el.className.includes("bg-blue-50") && !el.disabled)[0];
        fireEvent.pointerDown(tile);
        fireEvent.pointerUp(window, { clientX: 10, clientY: 10 });
      } finally {
        document.elementFromPoint = orig;
      }
    };
    dropAt(6, "기"); // (1,1)
    dropAt(8, "리"); // (1,3)
    await clickTile("다"); // (1,2) — 첫 빈 입력칸
    await clickTile("다"); // (1,4)
    await waitFor(() => expect(judgeCalls()).toHaveLength(1));
    expect(judgeCalls()[0]).toMatchObject({ wordNo: 2, userAnswer: "기다리다" });
  });

  it("7. 단판(single) 모드 — 반복 음절 + 초록 교차 조합 정답", async () => {
    renderSingle();
    // w1 초기 활성 — 가다라 정답
    await clickTile("가");
    await clickTile("다");
    await clickTile("라");
    await waitFor(() => expect(judgeCalls()).toHaveLength(1));
    expect(judgeCalls()[0]).toMatchObject({ wordNo: 1, userAnswer: "가다라", questionCode: "wp_test_single" });
    await waitFor(
      () => {
        if (!findClue(2).className.includes("bg-blue-100")) throw new Error("not advanced");
      },
      { timeout: 2500 }
    );
    await clickTile("기");
    await clickTile("리");
    await clickTile("다");
    await waitFor(() => expect(judgeCalls()).toHaveLength(2));
    expect(judgeCalls()[1]).toMatchObject({ wordNo: 2, userAnswer: "기다리다" });
  });

  it("8. 사용한 타일은 목록에서 제거된다(중복 아닌 타일)", async () => {
    renderRelay();
    await selectWord(5); // 나무 pool [나, 무, 가]
    await waitFor(() => {
      const 나count = screen
        .getAllByRole("button", { name: "나" })
        .filter((el) => el.className.includes("bg-blue-50")).length;
      if (나count !== 1) throw new Error(`나 tile count ${나count}`);
    });
    await clickTile("나");
    // queryAllByRole 사용 — 모두 사용되어 타일이 0개인 상태가 기대값이므로
    // getAllByRole(0개 매치 시 예외 발생)은 이 검증에서 쓸 수 없다.
    await waitFor(() => {
      const left = screen
        .queryAllByRole("button", { name: "나" })
        .filter((el) => el.className.includes("bg-blue-50") && !el.disabled);
      if (left.length !== 0) throw new Error("used tile still listed");
    });
    await clickTile("무");
    await waitFor(() => expect(judgeCalls()).toHaveLength(1));
    expect(judgeCalls()[0]).toMatchObject({ wordNo: 5, userAnswer: "나무" });
  });
});