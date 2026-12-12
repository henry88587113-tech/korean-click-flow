import { describe, expect, it } from "vitest";
import { parseCsvText } from "@/lib/questionCsvUtils";
import {
  WORD_PUZZLE_CSV_HEADERS,
  WORD_PUZZLE_UPLOAD_LEVELS,
  createWordPuzzleCsvTemplate,
  validateWordPuzzleCsv,
} from "@/lib/wordPuzzleCsvUtils";

function toCsvText(headers, rows) {
  const escape = (value) => {
    const text = String(value ?? "");
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return `\uFEFF${headers.map(escape).join(",")}\n${rows
    .map((row) => headers.map((h) => escape(row[h])).join(","))
    .join("\n")}\n`;
}

function buildPuzzleRows({ puzzleId, level, answerPairs, tilePool }) {
  return answerPairs.map(([wordNo, direction, startRow, startCol, answer], index) => ({
    puzzle_id: puzzleId,
    level,
    category: "샘플",
    grid_rows: "5",
    grid_cols: "5",
    word_no: String(wordNo),
    direction,
    start_row: String(startRow),
    start_col: String(startCol),
    clue: `${wordNo}번 힌트`,
    answer,
    tile_pool: level === "beginner" ? tilePool || [...answer, "가", "나", "다"].join("|") : "",
    image_url: "",
  })).map((row, i) => ({ ...row, __rowNumber: i + 2, __columnCount: WORD_PUZZLE_CSV_HEADERS.length }));
}

// 교차 규칙을 통과하는 검증 완료 5x5 퍼즐 (템플릿과 동일 구성)
const SAMPLE_PAIRS = [
  [1, "across", 0, 0, "우산"],
  [2, "down", 0, 0, "우주"],
  [3, "down", 0, 1, "산소"],
  [4, "across", 1, 0, "주소"],
  [5, "down", 0, 2, "산책"],
  [6, "across", 1, 2, "책상"],
  [7, "down", 1, 3, "상자"],
  [8, "across", 2, 3, "자두"],
  [9, "across", 0, 3, "노래"],
  [10, "down", 3, 3, "나무"],
];

describe("word_puzzle 관리자 CSV 업로드 3단계 난이도", () => {
  it("업로드 선택 level은 beginner / intermediate / advanced 3개뿐이다", () => {
    expect(WORD_PUZZLE_UPLOAD_LEVELS).toEqual(["beginner", "intermediate", "advanced"]);
    expect(WORD_PUZZLE_UPLOAD_LEVELS).not.toContain("intermediate_advanced");
  });

  it("intermediate 샘플 CSV를 통과시킨다", () => {
    const rows = buildPuzzleRows({ puzzleId: "WP_I_TEST", level: "intermediate", answerPairs: SAMPLE_PAIRS });
    const parsed = parseCsvText(toCsvText(WORD_PUZZLE_CSV_HEADERS, rows));
    const result = validateWordPuzzleCsv(parsed, { difficulty: "intermediate" });
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.stats.puzzleCount).toBe(1);
  });

  it("advanced 샘플 CSV를 통과시킨다", () => {
    const rows = buildPuzzleRows({ puzzleId: "WP_A_TEST", level: "advanced", answerPairs: SAMPLE_PAIRS });
    const parsed = parseCsvText(toCsvText(WORD_PUZZLE_CSV_HEADERS, rows));
    const result = validateWordPuzzleCsv(parsed, { difficulty: "advanced" });
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it("선택 난이도와 CSV level이 다르면 오류를 낸다", () => {
    const rows = buildPuzzleRows({ puzzleId: "WP_M_TEST", level: "beginner", answerPairs: SAMPLE_PAIRS });
    const parsed = parseCsvText(toCsvText(WORD_PUZZLE_CSV_HEADERS, rows));
    const result = validateWordPuzzleCsv(parsed, { difficulty: "intermediate" });
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.message.includes("다릅니다"))).toBe(true);
  });

  it("beginner는 tile_pool 필수 + 음절 포함을 요구한다", () => {
    const noPool = buildPuzzleRows({ puzzleId: "WP_B_T1", level: "beginner", answerPairs: SAMPLE_PAIRS })
      .map((r) => ({ ...r, tile_pool: "" }));
    const parsed = parseCsvText(toCsvText(WORD_PUZZLE_CSV_HEADERS, noPool));
    const result = validateWordPuzzleCsv(parsed, { difficulty: "beginner" });
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.message.includes("tile_pool이 필요"))).toBe(true);
  });

  it("10행이 아닌 퍼즐 그룹은 오류를 낸다", () => {
    const rows = buildPuzzleRows({ puzzleId: "WP_S_TEST", level: "intermediate", answerPairs: SAMPLE_PAIRS })
      .slice(0, 9);
    const parsed = parseCsvText(toCsvText(WORD_PUZZLE_CSV_HEADERS, rows));
    const result = validateWordPuzzleCsv(parsed, { difficulty: "intermediate" });
    expect(result.ok).toBe(false);
  });

  it("다운로드 템플릿 자체가 검증을 통과한다", () => {
    const parsed = parseCsvText(createWordPuzzleCsvTemplate());
    const result = validateWordPuzzleCsv(parsed, { difficulty: "beginner" });
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.stats.puzzleCount).toBe(1);
  });
});