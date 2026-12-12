// 번호형 교재 ROW SLOT 모드 검증(CASE A~D).
// 실제 브라우저 케이스(번호 1~10, PASS fragment 혼입)에서
// 최종 정확히 10개, row당 1문장, 누락 row rescue, generic 모드 유지를 검증한다.

import { describe, it, expect } from "vitest";
import {
  detectNumberedRowMode,
  buildRowSlots,
  buildRowRegions,
  assignCandidatesToRows,
  selectRowBest,
  findNumberedLineSentence,
} from "@/lib/numberedRowSlots";
import { compareKey } from "@/lib/koreanLearningExtractor";
import { runMultiPassOcr } from "@/lib/multiPassOcr";

const FULL_TEN = [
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

const MERGED = "누나는 아빠집에갈거야. 40 친구는 영희네 집으로 갔어요.";
const FRAGMENTS = ["갔어요", "도서관에 가요.", "교실에 가고 있어요."];

const norm = (s) => (s || "").replace(/[^\p{L}\p{N}]/gu, "");

describe("CASE A — 번호 10 + fragment 혼합 → 최종 10", () => {
  it("runMultiPassOcr 통합: 번호 10개 → 최대 10개, fragment 별도 추가 없음", async () => {
    const raw = [
      "~에 가요 연습",
      ...FULL_TEN.map((s, i) => `${i + 1} ${s}`),
      MERGED,
      ...FRAGMENTS,
    ].join("\n");
    const recognize = async () => ({ text: raw });
    const res = await runMultiPassOcr({ canvas: {}, recognize });
    expect(res.sentences).toEqual(FULL_TEN); // 번호 1→10 순서
    expect(res.stats.numberedRowMode).toBe(true);
    expect(res.stats.detectedNumbers).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(res.stats.rowSlotCount).toBe(10);
    expect(res.stats.finalCount).toBe(10);
    expect(res.stats.rowRescuedNumbers).toEqual([]);
  });
});

describe("CASE B — row당 1문장 선택(전체 표현 우선, merged garbage 배제)", () => {
  it("6번 row: 전체문장 + fragment 2개 + merged garbage → 전체문장 1개만", () => {
    const allKeys = [...FULL_TEN, MERGED, ...FRAGMENTS].map(compareKey);
    const best = selectRowBest(
      [
        { text: "아버지는 회사에 갈 거예요.", number: 6 },
        { text: "회사에 갈 거예요.", number: null },
        { text: "갈 거예요.", number: null },
        { text: MERGED, number: null },
      ],
      allKeys
    );
    expect(best).toBe("아버지는 회사에 갈 거예요.");
  });

  it("서로 다른 정상 문장이 한 row에 있어도 둘 다 garbage 취급하지 않는다", () => {
    const allKeys = FULL_TEN.map(compareKey);
    const best = selectRowBest(
      FULL_TEN.slice(0, 2).map((t, i) => ({ text: t, number: i + 1 })),
      allKeys
    );
    // hangul 음절 수가 더 많은 쪽(전체 표현)이 선택된다
    expect(["저는 엄마 집에 가요.", "누나는 아빠 집에 갈 거예요."]).toContain(best);
  });
});

describe("CASE C — 번호 1~10 중 6번 누락 → 6번 row rescue → 최종 10", () => {
  it("빈 번호 row만 rescue하고 전체 페이지를 다시 합치지 않는다", async () => {
    // bbox 있는 구조 라인: 각 row y = 50 + (n-1)*100 (이미지 높이 1000)
    const line = (n, text) => ({
      text,
      confidence: 90,
      bbox: { x0: 0, y0: 50 + (n - 1) * 100, x1: 400, y1: 50 + (n - 1) * 100 + 40 },
    });
    const partialLines = [
      ...FULL_TEN.map((s, i) => line(i + 1, `${i + 1} ${s}`)).filter((_, i) => i !== 5),
      line(6, "6"), // 6번은 번호만 읽힘(문장 누락)
    ];
    let calls = 0;
    const recognize = async () => {
      calls += 1;
      if (calls === 1) {
        return {
          data: {
            text: partialLines.map((l) => l.text).join("\n"),
            blocks: [
              {
                paragraphs: [
                  { lines: partialLines },
                ],
              },
            ],
          },
        };
      }
      // row rescue 재OCR: 6번 row 영역에 6번 문장만 읽힌다
      return { text: "6 아버지는 회사에 갈 거예요." };
    };
    const canvas = { height: 1000, getContext: () => null };
    const res = await runMultiPassOcr({ canvas, recognize });
    expect(res.sentences).toEqual(FULL_TEN);
    expect(res.stats.numberedRowMode).toBe(true);
    expect(res.stats.rowRescuedNumbers).toEqual([6]);
    expect(res.stats.finalCount).toBe(10);
  });
});

describe("CASE D — 번호 없는 일반 이미지 → generic mode 유지", () => {
  it("generic cleanup 경로를 유지하고 row 모드를 활성화하지 않는다", async () => {
    const raw = [
      "저는 엄마 집에 가요.",
      "누나는 아빠 집에 갈 거예요.",
      "동생은 도서관에 가요.",
      "누나는 아빠 집에 갈 거예요.", // 중복 — generic dedupe로 1개만
    ].join("\n");
    const recognize = async () => ({ text: raw });
    const res = await runMultiPassOcr({ canvas: {}, recognize });
    expect(res.stats.numberedRowMode).toBe(false);
    expect(res.sentences).toEqual([
      "저는 엄마 집에 가요.",
      "누나는 아빠 집에 갈 거예요.",
      "동생은 도서관에 가요.",
    ]);
  });
});

describe("detectNumberedRowMode — 활성 조건", () => {
  const numbered = (nums) =>
    nums.map((n, i) => ({ text: `문장입니다${i}`, number: n, yRatio: null }));

  it("4개 미만 체인이면 비활성", () => {
    expect(detectNumberedRowMode(numbered([1, 2, 3])).activated).toBe(false);
  });

  it("gap 허용 체인 4개(1,2,4,6)는 누락 보간으로 활성", () => {
    const det = detectNumberedRowMode(numbered([1, 2, 4, 6]));
    expect(det.activated).toBe(true);
    expect(det.numbers).toEqual([1, 2, 3, 4, 5, 6]);
    expect(det.diag.interpolatedNumbers).toEqual([3, 5]);
  });

  it("연속 4개 이상이면 활성(5/8/10/15행 모두)", () => {
    for (const n of [5, 8, 10, 15]) {
      const d = detectNumberedRowMode(
        Array.from({ length: n }, (_, i) => ({
          text: `문장${i}`,
          number: i + 1,
          yRatio: (i + 1) / (n + 2),
        }))
      );
      expect(d.activated).toBe(true);
      expect(d.hasGeometry).toBe(true);
    }
  });

  it("y가 위→아래로 증가하지 않으면 비활성", () => {
    const d = detectNumberedRowMode([
      { text: "문장1", number: 1, yRatio: 0.8 },
      { text: "문장2", number: 2, yRatio: 0.6 },
      { text: "문장3", number: 3, yRatio: 0.4 },
      { text: "문장4", number: 4, yRatio: 0.2 },
    ]);
    expect(d.activated).toBe(false);
  });
});

describe("row 영역 계산 — 인접 anchor 중간 경계, 고정 등분 금지", () => {
  it("anchor 중간 경계로 나뉘고 첫/마지막 행은 이미지 경계까지", () => {
    const det = detectNumberedRowMode([
      { text: "문장1", number: 1, yRatio: 0.1 },
      { text: "문장2", number: 2, yRatio: 0.3 },
      { text: "문장3", number: 3, yRatio: 0.6 },
      { text: "문장4", number: 4, yRatio: 0.8 },
    ]);
    const { slots, ys } = buildRowSlots(det);
    expect(slots).toEqual([1, 2, 3, 4]);
    const regions = buildRowRegions(slots, ys);
    expect(regions.get(1).y0).toBe(0);
    expect(regions.get(1).y1).toBeCloseTo(0.2, 5);
    expect(regions.get(2).y0).toBeCloseTo(0.2, 5);
    expect(regions.get(2).y1).toBeCloseTo(0.45, 5);
    expect(regions.get(4).y1).toBe(1);
  });

  it("빈 번호 slot은 인접 anchor로 보간하고 fragment를 bbox y로 배치한다", () => {
    // 2번 번호 누락(번호만 깨짐) — anchor 1,3,4,5,6
    const det = detectNumberedRowMode([
      { text: "문장1", number: 1, yRatio: 0.1 },
      { text: "문장3", number: 3, yRatio: 0.3 },
      { text: "문장4", number: 4, yRatio: 0.5 },
      { text: "문장5", number: 5, yRatio: 0.7 },
      { text: "문장6", number: 6, yRatio: 0.9 },
    ]);
    expect(det.activated).toBe(true); // 연속 4개(3~6) → 활성
    const { slots, ys } = buildRowSlots(det);
    expect(slots).toEqual([1, 2, 3, 4, 5, 6]);
    // 2번 anchor 없음 → 1(0.1)과 3(0.3) 간격으로 보간 → 0.2
    expect(ys.get(2)).toBeCloseTo(0.2, 5);
    const { rows } = assignCandidatesToRows(
      [
        { text: "문장1", number: 1, yRatio: 0.1 },
        { text: "부분문장", number: null, yRatio: 0.22 },
      ],
      slots,
      ys,
      true
    );
    expect(rows.get(1).map((c) => c.text)).toContain("문장1");
    expect(rows.get(2).map((c) => c.text)).toContain("부분문장");
  });
});

describe("findNumberedLineSentence — geometry 없는 모드의 빈 slot 복구", () => {
  it("수집 RAW에서 해당 번호 행만 찾아 정제한다", () => {
    const raw = [
      "1 저는 엄마 집에 가요.",
      "5 동생은 도서관에 가요.",
      "6 아버지는 회사에 갈 거예요.",
      "(romaja)",
      "when I go",
    ].join("\n");
    expect(findNumberedLineSentence([raw], 6)).toBe("아버지는 회사에 갈 거예요.");
    expect(findNumberedLineSentence([raw], 10)).toBe(null);
  });
});

// ── ROW NUMBER COLUMN 판정(§1~§5): x-column 외부 숫자 보호 ────────────
// ROW 번호는 페이지 왼쪽 세로 column(x center 거의 동일). 상단 제목
// (반복 훈련 14), SET 3, 하단 7 / 11은 x가 다르므로 anchor에서 제외된다.
const COLUMN_X = 0.05;
const rowCandidate = (n, i, x = COLUMN_X) => ({
  text: `문장${n}입니다정답후보`,
  number: n,
  yRatio: 0.15 + i * 0.08,
  xRatio: x,
});

describe("TEST A — 상단 제목 '반복 훈련 14' 제외", () => {
  it("x-column 모드: 1~10만 anchor, 14는 ignored, rowSlotCount=10", () => {
    const cands = [
      ...FULL_TEN.map((_, i) => rowCandidate(i + 1, i)),
      { text: "반복 훈련 14", number: 14, yRatio: 0.02, xRatio: 0.5 },
    ];
    const det = detectNumberedRowMode(cands);
    expect(det.activated).toBe(true);
    expect(det.hasColumnGeometry).toBe(true);
    expect(det.numbers).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(det.diag.allDetectedNumbers).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 14]);
    expect(det.diag.ignoredNumbers).toEqual([14]);
    const { slots } = buildRowSlots(det);
    expect(slots).toHaveLength(10);
  });

  it("값 기반 폴백(x 없음): run 확장으로 14를 범위에 포함하지 않는다", () => {
    const cands = [
      ...FULL_TEN.map((_, i) => ({ ...rowCandidate(i + 1, i), xRatio: null })),
      { text: "반복 훈련", number: 14, yRatio: 0.02, xRatio: null },
    ];
    const det = detectNumberedRowMode(cands);
    expect(det.activated).toBe(true);
    expect(det.numbers).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(det.diag.ignoredNumbers).toEqual([14]);
    const { slots } = buildRowSlots(det);
    expect(slots).toHaveLength(10);
  });
});

describe("TEST B — 상단 'SET 3' / 하단 '7 / 11' 제외", () => {
  it("x-column 모드: header/footer 숫자는 무시, rowSlotCount=10", () => {
    const cands = [
      ...FULL_TEN.map((_, i) => rowCandidate(i + 1, i)),
      { text: "SET 3.", number: 3, yRatio: 0.02, xRatio: 0.55 },
      { text: "페이지 나눔", number: 7, yRatio: 0.97, xRatio: 0.9 },
      { text: "전체 나눔", number: 11, yRatio: 0.97, xRatio: 0.88 },
    ];
    const det = detectNumberedRowMode(cands);
    expect(det.activated).toBe(true);
    expect(det.numbers).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(det.diag.ignoredNumbers).toEqual([3, 7, 11]);
    const { slots } = buildRowSlots(det);
    expect(slots).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });
});

describe("TEST C — 누락 번호 보간(1,2,3,4,6,7,8,9,10 → 5 복구)", () => {
  it("x-column 모드: 5를 보간하고 slots 1~10", () => {
    const cands = FULL_TEN.map((_, i) => rowCandidate(i + 1, i)).filter(
      (c) => c.number !== 5
    );
    const det = detectNumberedRowMode(cands);
    expect(det.activated).toBe(true);
    expect(det.numbers).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(det.diag.interpolatedNumbers).toEqual([5]);
    expect(det.diag.ignoredNumbers).toEqual([]);
    const { slots } = buildRowSlots(det);
    expect(slots).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it("값 기반 폴백(x 없음): 1,2,4,5,6,8,9,10 → 3,7 보간", () => {
    const nums = [1, 2, 4, 5, 6, 8, 9, 10];
    const cands = nums.map((n, i) => ({
      text: `문장${n}입니다정답후보`,
      number: n,
      yRatio: 0.1 + i * 0.09,
      xRatio: null,
    }));
    const det = detectNumberedRowMode(cands);
    expect(det.activated).toBe(true);
    expect(det.numbers).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(det.diag.interpolatedNumbers).toEqual([3, 7]);
    const { slots } = buildRowSlots(det);
    expect(slots).toHaveLength(10);
  });
});

describe("runMultiPassOcr 통합 — 상단 제목 14가 rowSlotCount를 넓히지 않는다", () => {
  it("구조 라인 + 번호 word bbox → 최종 10, ignoredNumbers [14]", async () => {
    const canvas = { height: 1000, width: 800, getContext: () => null };
    // 실제 케이스 A처럼 상단 제목이 번호 행으로 읽히는 상황을 재현한다
    // (OCR이 제목 줄을 "14 오늘의 연습"으로 내놓음 → 번호 후보 14 생성).
    const headerLine = {
      text: "14 오늘의 연습",
      confidence: 90,
      bbox: { x0: 120, y0: 20, x1: 760, y1: 60 },
      words: [
        { text: "14", bbox: { x0: 700, y0: 20, x1: 760, y1: 60 } },
        { text: "오늘의", bbox: { x0: 120, y0: 20, x1: 240, y1: 60 } },
        { text: "연습", bbox: { x0: 260, y0: 20, x1: 440, y1: 60 } },
      ],
    };
    const rowLines = FULL_TEN.map((s, i) => ({
      text: `${i + 1} ${s}`,
      confidence: 90,
      bbox: { x0: 30, y0: 100 + i * 80, x1: 700, y1: 100 + i * 80 + 40 },
      words: [
        { text: `${i + 1}`, bbox: { x0: 30, y0: 100 + i * 80, x1: 55, y1: 140 + i * 80 } },
      ],
    }));
    const lines = [headerLine, ...rowLines];
    const recognize = async () => ({
      data: { text: lines.map((l) => l.text).join("\n"), blocks: [{ paragraphs: [{ lines }] }] },
    });
    const res = await runMultiPassOcr({ canvas, recognize });
    expect(res.stats.numberedRowMode).toBe(true);
    expect(res.stats.rowNumberColumn).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(res.stats.ignoredNumbers).toEqual([14]);
    expect(res.stats.interpolatedNumbers).toEqual([]);
    expect(res.stats.rowSlotCount).toBe(10);
    expect(res.stats.finalCount).toBe(10);
  });
});