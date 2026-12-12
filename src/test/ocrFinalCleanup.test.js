// §18 최종 후보 정리 검증: MULTI-PASS 병합 후 부분문장/병합 garbage 제거.
// 실제 브라우저 케이스: 정상 10문장 + OCR 조각 4개(14개 후보) → 최종 10개.

import { describe, it, expect } from "vitest";
import {
  compareKey,
  isMergedGarbage,
  refineFinalCandidates,
  refineFinalSentences,
} from "@/lib/koreanLearningExtractor";
import { runMultiPassOcr } from "@/lib/multiPassOcr";

// 원본 이미지의 실제 10문장(1→10 시각 순서)
export const FINAL_TEN = [
  "저는 엄마 집에 가요.",
  "누나는 아빠 집에 갈 거예요.",
  "친구는 영희네 집으로 갔어요.",
  "저는 지금 학교에 가고 있어요.",
  "동생은 도서관에 가요.",
  "아버지는 회사에 갈 거예요.",
  "우리는 할머니 집에 갔어요.",
  "선생님은 교실에 가고 있어요.",
  "저는 시장에 가요.",
  "친구들은 공원에 갈 거예요.",
];

// 실제 브라우저에서 관측된 추가 OCR 조각
const MERGED = "누나는 아빠집에갈거야. 40 친구는 영희네 집으로 갔어요.";
const FRAGMENTS = ["갔어요", "도서관에 가요.", "교실에 가고 있어요."];

describe("compareKey — 정규화 범위", () => {
  it("공백·번호·punctuation·중간 숫자 garbage만 제거한다", () => {
    expect(compareKey("저는 엄마 집에 가요.")).toBe("저는엄마집에가요");
    expect(compareKey("갔어요. 40 친구는 갔어요")).toContain("갔어요");
    expect(compareKey("1 밥을 먹을 때")).toBe(compareKey("밥을 먹을 때"));
  });
});

describe("isMergedGarbage — 두 문장이 붙은 OCR garbage", () => {
  it("중간 숫자 garbage + 두 서술 구조 합체 형태를 판정한다", () => {
    expect(isMergedGarbage(MERGED)).toBe(true);
  });

  it("정상 개별 문장은 절대 garbage로 판정하지 않는다", () => {
    for (const s of FINAL_TEN) {
      expect(isMergedGarbage(s)).toBe(false);
    }
  });

  it("짧은 부분문장과 중간 숫자가 없는 후보는 garbage가 아니다", () => {
    expect(isMergedGarbage("갔어요")).toBe(false);
    expect(isMergedGarbage("도서관에 가요.")).toBe(false);
    expect(isMergedGarbage("저는 3시에 만나요.")).toBe(false);
  });

  it("다른 정상 후보 2개 이상이 합쳐진 형태도 garbage로 판정한다", () => {
    const others = ["친구는 영희네 집으로 갔어요.", "우리는 할머니 집에 갔어요."].map(
      compareKey
    );
    expect(
      isMergedGarbage(
        "친구는 영희네 집으로 갔어요. 우리는 할머니 집에 갔어요.",
        others
      )
    ).toBe(true);
  });
});

describe("refineFinalSentences — 부분문장 제거(§18-1)", () => {
  it("정상 후보 B의 의미 있는 substring인 짧은 후보 A를 제거한다", () => {
    const res = refineFinalSentences([...FINAL_TEN, ...FRAGMENTS]);
    expect(res.sentences).toEqual(FINAL_TEN);
    expect(res.fragmentRemovedCount).toBe(3);
    expect(res.garbageRemovedCount).toBe(0);
  });

  it("서로 다른 정상 문장은 제거하지 않는다", () => {
    const res = refineFinalSentences([
      "저는 시장에 가요.",
      "저는 엄마 집에 가요.",
      "동생은 도서관에 가요.",
    ]);
    expect(res.sentences).toHaveLength(3);
    expect(res.fragmentRemovedCount).toBe(0);
  });
});

describe("refineFinalCandidates — 14개 후보 → 최종 10개", () => {
  const fourteen = [
    ...FINAL_TEN.map((text, i) => ({
      text,
      number: i + 1,
      bbox: { x0: 10, y0: i * 40, x1: 300, y1: i * 40 + 30 },
    })),
    { text: MERGED, number: null, bbox: null },
    ...FRAGMENTS.map((text) => ({ text, number: null, bbox: null })),
  ];

  it("병합 garbage 1개 + 부분문장 3개를 제거하고 정확히 10개만 남긴다", () => {
    const res = refineFinalCandidates(fourteen);
    expect(res.items.map((it) => it.text)).toEqual(FINAL_TEN);
    expect(res.garbageRemovedCount).toBe(1);
    expect(res.fragmentRemovedCount).toBe(3);
  });

  it("OCR pass가 달라도 번호 정보로 원본 1→10 순서를 복원한다", () => {
    const shuffled = [
      { text: FINAL_TEN[4], number: 5 },
      { text: FINAL_TEN[0], number: 1 },
      { text: FINAL_TEN[9], number: 10 },
      { text: FINAL_TEN[2], number: 3 },
    ];
    const res = refineFinalCandidates(shuffled);
    expect(res.items.map((it) => it.text)).toEqual([
      FINAL_TEN[0],
      FINAL_TEN[2],
      FINAL_TEN[4],
      FINAL_TEN[9],
    ]);
  });

  it("번호 정보가 없는 일반 페이지는 기존 순서를 유지한다", () => {
    const plain = [
      { text: "첫 번째 문장입니다.", number: null, bbox: null },
      { text: "두 번째 문장입니다.", number: null, bbox: null },
    ];
    const res = refineFinalCandidates(plain);
    expect(res.items.map((it) => it.text)).toEqual(plain.map((p) => p.text));
  });
});

describe("runMultiPassOcr — 최종 정리 통합(§18)", () => {
  it("14개 후보(정상 10 + OCR 조각 4)에서 최종 10개를 남긴다", async () => {
    const raw = [
      "~에 가요 연습",
      ...FINAL_TEN.map((s, i) => `${i + 1} ${s}`),
      MERGED,
      ...FRAGMENTS,
    ].join("\n");
    const recognize = async () => ({ text: raw });
    const res = await runMultiPassOcr({ canvas: {}, recognize });
    expect(res.sentences).toEqual(FINAL_TEN);
    expect(res.stats.finalCount).toBe(10);
    expect(res.stats.garbageRemovedCount).toBe(1);
    expect(res.stats.fragmentRemovedCount).toBe(3);
    expect(res.stats.mergedRawCandidates).toBe(14);
  });
});