// 🔁 FINAL CANONICAL DEDUPE 검증.
// 실제 브라우저 케이스: 번호형 교재 최종 14개 중 EXACT 동일 4쌍(1=12, 5=9,
// 6=10, 8=14) → 최종 10개, 첫 등장 순서 유지.
// 서로 다른 문장(먹어요/먹었어요)은 절대 제거하지 않는다.

import { describe, it, expect } from "vitest";
import {
  canonicalSentenceKey,
  dedupeExactSentences,
} from "@/lib/finalCanonicalDedupe";

// 실제 화면에서 관측된 14개 배열(중복 포함, 원문 그대로)
const ACTUAL_14 = [
  "아버지는 비빔밥을 먹을 거예요.",
  "저는 아이스크림을 먹고 있어요.",
  "저는 떡볶이를 먹고 있어요.",
  "저는 햄버거를 먹을 거예요.",
  "저는 피자를 먹었어요.",
  "저는 김밥을 먹어요.",
  "친구는 사과를 먹었어요.",
  "엄마는 빵을 먹을 거예요.",
  "저는 피자를 먹었어요.",
  "저는 김밥을 먹어요.",
  "동생은 라면을 먹고 있어요.",
  "아버지는 비빔밥을 먹을 거예요.",
  "우리는 치킨을 먹어요.",
  "엄마는 빵을 먹을 거예요.",
];

const EXPECTED_10 = [
  "아버지는 비빔밥을 먹을 거예요.",
  "저는 아이스크림을 먹고 있어요.",
  "저는 떡볶이를 먹고 있어요.",
  "저는 햄버거를 먹을 거예요.",
  "저는 피자를 먹었어요.",
  "저는 김밥을 먹어요.",
  "친구는 사과를 먹었어요.",
  "엄마는 빵을 먹을 거예요.",
  "동생은 라면을 먹고 있어요.",
  "우리는 치킨을 먹어요.",
];

describe("canonicalSentenceKey — canonicalization 범위", () => {
  it("공백/zero-width/NBSP/문장부호 앞 공백만 정규화한다", () => {
    expect(
      canonicalSentenceKey("저는 피자를 먹었어요. ")
    ).toBe(canonicalSentenceKey("저는  피자를 먹었어요."));
    expect(canonicalSentenceKey("저는\u00A0피자를 먹었어요.")).toBe(
      canonicalSentenceKey("저는 피자를 먹었어요.")
    );
    expect(canonicalSentenceKey("먹었어요 .")).toBe(
      canonicalSentenceKey("먹었어요.")
    );
    // zero-width는 보이지 않는 서식 문자 — 완전 제거한다(공백으로 치환하지 않음)
    expect(canonicalSentenceKey("저는\u200B피자를 먹었어요.")).toBe(
      "저는피자를 먹었어요."
    );
  });

  it("원문 문자열을 canonical 문자열로 교체하지 않는다", () => {
    const raw = "저는  피자를 먹었어요. ";
    expect(dedupeExactSentences([raw])[0]).toBe(raw);
  });
});

describe("dedupeExactSentences — 실제 14개 케이스", () => {
  it("input 14 → 중복 4개 제거 → 최종 10개, 첫 등장 순서 유지", () => {
    const out = dedupeExactSentences(ACTUAL_14);
    expect(out).toHaveLength(10);
    expect(out).toEqual(EXPECTED_10);
    // 개별 중복 쌍 검증: 1/12, 5/9, 6/10, 8/14
    expect(canonicalSentenceKey(ACTUAL_14[0])).toBe(
      canonicalSentenceKey(ACTUAL_14[11])
    );
    expect(canonicalSentenceKey(ACTUAL_14[4])).toBe(
      canonicalSentenceKey(ACTUAL_14[8])
    );
    expect(canonicalSentenceKey(ACTUAL_14[5])).toBe(
      canonicalSentenceKey(ACTUAL_14[9])
    );
    expect(canonicalSentenceKey(ACTUAL_14[7])).toBe(
      canonicalSentenceKey(ACTUAL_14[13])
    );
  });

  it("서로 다른 문장(먹어요/먹었어요)은 절대 병합하지 않는다", () => {
    const out = dedupeExactSentences([
      "저는 김밥을 먹어요.",
      "저는 김밥을 먹었어요.",
      "저는 피자를 먹어요.",
      "저는 피자를 먹었어요.",
      "엄마는 빵을 먹을 거예요.",
      "엄마는 빵을 먹었어요.",
    ]);
    expect(out).toHaveLength(6);
  });
});