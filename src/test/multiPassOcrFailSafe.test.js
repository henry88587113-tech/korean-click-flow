// §3/§5/§6 fail-safe 검증: MULTI-PASS가 0건이 되더라도 결과가 악화되지 않는다.
// 1) 구조 라인(confidence 게이트)이 전부 쳐내도 RAW text 추출이 복구한다(fail-open).
// 2) 모든 pass 후처리가 0건이면 legacy 직접 추출이 rescue로 복구한다.

import { describe, it, expect, vi } from "vitest";

// 후처리 엔진을 런타임에 0건으로 강제하는 스위치(legacy rescue 검증용)
const failSafeState = vi.hoisted(() => ({ forceZero: false }));
vi.mock("@/lib/koreanLearningExtractor", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    extractKoreanLearningUnits: (rawText, structuredLines) => {
      if (failSafeState.forceZero) {
        return {
          sentences: [],
          stats: {
            rawLineCount: 20,
            rawHangulCount: 60,
            layoutCandidateCount: 20,
            koreanCandidateCount: 0,
            numberedRowCount: 10,
            cleanerPassedCount: 0,
            dedupedCount: 0,
            finalCount: 0,
          },
          needsFallback: true,
        };
      }
      return actual.extractKoreanLearningUnits(rawText, structuredLines);
    },
  };
});

const { runMultiPassOcr } = await import("@/lib/multiPassOcr");
import { SET1_RAW, SET1_EXPECTED } from "./multiPassOcrFixtures";

describe("runMultiPassOcr — fail-open(§6)", () => {
  it("구조 라인 confidence가 전부 낮아도 RAW text 추출로 복구한다", async () => {
    // 구조 라인은 "1 밥을 먹을 때" 형태 10개 + confidence 30 → 번호 모드
    // confidence 게이트(<40)로 구조 추출은 0건이 되지만, RAW text 추출은
    // confidence 게이트가 없어 10건을 그대로 복구해야 한다.
    const lines = SET1_EXPECTED.map((s, i) => ({
      text: `${i + 1} ${s}`,
      confidence: 30,
      bbox: { x0: 10, y0: i * 40, x1: 300, y1: i * 40 + 30 },
      rowAttributes: { row_height: 30 },
    }));
    const blocks = [{ paragraphs: [{ lines }] }];
    const recognize = async () => ({ text: SET1_RAW, blocks });
    const res = await runMultiPassOcr({ canvas: {}, recognize });
    expect(res.sentences).toEqual(SET1_EXPECTED);
    expect(res.stats.finalCount).toBe(10);
    // 구조 라인이 실제로 전달됐는지(rawLineCount > 0) 확인
    expect(res.stats.rawLineCount).toBeGreaterThan(0);
  });
});

describe("runMultiPassOcr — legacy rescue(§3)", () => {
  it("모든 pass 후처리가 0건이면 legacy 직접 추출로 복구한다", async () => {
    failSafeState.forceZero = true;
    try {
      const recognize = async () => ({ text: SET1_RAW });
      const res = await runMultiPassOcr({ canvas: {}, recognize });
      expect(res.stats.legacyRescueUsed).toBe(true);
      expect(res.stats.finalCount).toBe(SET1_EXPECTED.length);
      for (const s of SET1_EXPECTED) {
        expect(res.sentences).toContain(s);
      }
    } finally {
      failSafeState.forceZero = false;
    }
  });
});