import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import WordRushResultScreen from "@/components/games/WordRushResultScreen";

function renderResult(overrides = {}) {
  const result = {
    official_count: 4,
    total_input_count: 6,
    accuracy: 80,
    max_combo: 4,
    average_response_time_ms: 850,
    accepted_words: [
      { original_word: "사과", normalized_word: "사과" },
      { original_word: "굴", normalized_word: "굴" },
    ],
    theme_accepted_words: [
      { original_word: "소주", normalized_word: "소주", ambiguous: true },
      { original_word: "김치찌개", normalized_word: "김치찌개" },
    ],
    theme_rejected_words: [{ original_word: "컴퓨터", normalized_word: "컴퓨터" }],
    dictionary_not_found_words: [{ original_word: "김취", normalized_word: "김취" }],
    duplicate_words: [],
    rejected_words: [],
    theme_uncertain_words: [],
    check_failed_words: [],
    unresolved_words: [],
    ...overrides,
  };

  return render(
    <MemoryRouter>
      <WordRushResultScreen result={result} onRetry={vi.fn()} onExit={vi.fn()} />
    </MemoryRouter>
  );
}

describe("WordRushResultScreen 학생용 표시", () => {
  it("내부 승인과 사전 인정 단어를 하나의 인정 단어 목록으로 합친다", () => {
    renderResult();
    expect(screen.getAllByText("인정 단어").length).toBeGreaterThan(0);
    expect(screen.getByText("사과")).toBeTruthy();
    expect(screen.getByText("소주")).toBeTruthy();
    expect(screen.getByText("김치찌개")).toBeTruthy();
    expect(screen.queryByText("내부 승인 단어")).toBeNull();
    expect(screen.queryByText("사전·테마 자동 인정")).toBeNull();
  });

  it("동음이의어 같은 내부 기술 문구를 노출하지 않는다", () => {
    renderResult();
    expect(screen.queryByText(/동음이의어|다의어|ambiguous|exact match/i)).toBeNull();
  });

  it("개수가 0인 예외 카드는 숨긴다", () => {
    renderResult();
    expect(screen.queryByText("중복 단어")).toBeNull();
    expect(screen.queryByText("입력 형식 오류")).toBeNull();
    expect(screen.queryByText("추가 확인이 필요한 단어")).toBeNull();
    expect(screen.queryByText("아직 확인 중인 단어")).toBeNull();
  });
});
