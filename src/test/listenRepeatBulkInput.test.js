// 공식 듣기교재 — 전체 원문 일괄 입력 [페이지별 분리] 파서 검증.

import { describe, it, expect } from "vitest";
import { parseBulkPages, parseRawSentenceLines } from "@/lib/listenRepeatRawText";

describe("parseBulkPages — [PAGE n] 블록 분리", () => {
  it("3페이지 블록 → 페이지별 문장 배열 분리", () => {
    const raw = [
      "[PAGE 1]",
      "저는 떡볶이를 먹고 있어요.",
      "저는 햄버거를 먹을 거예요.",
      "",
      "[PAGE 2]",
      "저는 피자를 먹었어요.",
      "저는 김밥을 먹어요.",
      "[PAGE 3]",
      "동생은 라면을 먹고 있어요.",
    ].join("\n");
    const pages = parseBulkPages(raw);
    expect(pages).toEqual([
      { page: 1, sentences: ["저는 떡볶이를 먹고 있어요.", "저는 햄버거를 먹을 거예요."] },
      { page: 2, sentences: ["저는 피자를 먹었어요.", "저는 김밥을 먹어요."] },
      { page: 3, sentences: ["동생은 라면을 먹고 있어요."] },
    ]);
  });

  it("마커 없는 PAGE 표기([PAGE 1] 대신 PAGE 1)도 허용", () => {
    const pages = parseBulkPages("PAGE 1\n문장1\n문장2\nPAGE 2\n문장3");
    expect(pages).toEqual([
      { page: 1, sentences: ["문장1", "문장2"] },
      { page: 2, sentences: ["문장3"] },
    ]);
  });

  it("첫 마커 이전 줄(제목/설명)은 무시한다", () => {
    const pages = parseBulkPages("교재 제목\n잡문\n[PAGE 1]\n문장1");
    expect(pages).toEqual([{ page: 1, sentences: ["문장1"] }]);
  });

  it("문장 없는 마커 페이지는 결과에서 제외", () => {
    const pages = parseBulkPages("[PAGE 1]\n[PAGE 2]\n문장1");
    expect(pages).toEqual([{ page: 2, sentences: ["문장1"] }]);
  });

  it("빈 입력 → 빈 배열(자동 저장 없음)", () => {
    expect(parseBulkPages("")).toEqual([]);
    expect(parseBulkPages(null)).toEqual([]);
    expect(parseBulkPages("문장만 있고 마커는 없음")).toEqual([]);
  });
});

describe("직접 입력 파서(공식 원문 source of truth)", () => {
  it("빈 줄 제거 + 앞뒤 공백 제거 + 입력 순서 유지", () => {
    const parsed = parseRawSentenceLines("  저는 피자를 먹었어요.  \n\n저는 김밥을 먹어요.\n");
    expect(parsed).toEqual(["저는 피자를 먹었어요.", "저는 김밥을 먹어요."]);
  });
});