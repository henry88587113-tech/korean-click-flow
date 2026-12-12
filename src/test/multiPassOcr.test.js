// §MULTI-PASS: OCR 획득 단계(multiPassOcr) 검증.
// fixture 문자열만이 아니라 pass 단계별 count, 병합, 누락 복구 주체까지 검증한다.
// 실제 canvas 없이 recognize를 주입받아 동작한다(canvas 헬퍼는 jsdom에서 원본을
// 그대로 돌려주는 guard가 있다).

import { describe, it, expect } from "vitest";
import {
  buildSlidingBands,
  dropSubsumedVariants,
  isInsufficient,
  runMultiPassOcr,
  PASS_C_WINDOW,
  PASS_C_OVERLAP,
} from "@/lib/multiPassOcr";
import { SET1_RAW, SET1_EXPECTED } from "./multiPassOcrFixtures";

// 실제 브라우저에서 자주 보이는 부분 인식: 4/10만 읽힘
const SET1_PARTIAL = [
  "SET 1",
  "~할 때",
  "1 밥을 먹을 때",
  "(babeul meogeul ttae)",
  "when I eat",
  "2 운동할 때",
  "when I exercise",
  "3 공부할 때",
  "when I study",
  "4 잘 때",
  "when I sleep",
  "MALMOONCLICK",
].join("\n");

describe("buildSlidingBands — 고정 등분 금지, window/overlap 규격", () => {
  it("window는 이미지 높이의 25%, overlap은 35%(step 65%)이다", () => {
    const bands = buildSlidingBands();
    for (const b of bands) {
      expect(b.y1 - b.y0).toBeCloseTo(PASS_C_WINDOW, 5);
    }
    expect(bands[1].y0).toBeCloseTo(PASS_C_WINDOW * (1 - PASS_C_OVERLAP), 5);
  });

  it("전체 [0,1]을 덮고 5행/10행/15행 어디든 동일하게 동작한다", () => {
    const bands = buildSlidingBands();
    expect(bands[0].y0).toBe(0);
    expect(bands[bands.length - 1].y1).toBe(1);
    // 인접 밴드 사이 빈틈 없음(overlap 존재)
    for (let i = 1; i < bands.length; i++) {
      expect(bands[i].y0).toBeLessThan(bands[i - 1].y1);
    }
    // 10등분이 아니다
    expect(bands.length).not.toBe(10);
  });
});

describe("dropSubsumedVariants — 부분 인식 변형 흡수, 다른 표현 보존", () => {
  it("완성형이 있으면 접두어 변형은 흡수된다", () => {
    expect(
      dropSubsumedVariants(["노래할", "노래할 때", "운동할 때"])
    ).toEqual(["노래할 때", "운동할 때"]);
  });

  it("서로 다른 표현(운동할 때/공부할 때/청소할 때)은 절대 제거하지 않는다", () => {
    expect(
      dropSubsumedVariants(["운동할 때", "공부할 때", "청소할 때"])
    ).toEqual(["운동할 때", "공부할 때", "청소할 때"]);
  });
});

describe("isInsufficient — 누락 복구 기준(§6)", () => {
  it("정상 추출이면 충분하다(과잉 pass 금지)", () => {
    expect(
      isInsufficient({
        stats: { rawHangulCount: 40, numberedRowCount: 10, rawLineCount: 30 },
        finalCount: 10,
      })
    ).toBe(false);
  });

  it("한글 RAW는 많은데 후보가 0개면 부족하다", () => {
    expect(
      isInsufficient({ stats: { rawHangulCount: 40 }, finalCount: 0 })
    ).toBe(true);
  });

  it("번호 행이 다수인데 후보가 적으면 부족하다", () => {
    expect(
      isInsufficient({ stats: { numberedRowCount: 10 }, finalCount: 4 })
    ).toBe(true);
  });

  it("라인이 많은데 후보가 5 이하면 부족하다", () => {
    expect(
      isInsufficient({ stats: { rawLineCount: 12 }, finalCount: 4 })
    ).toBe(true);
  });

  it("글자가 많은 교재에서 6개만 추출되면 PASS C를 실행한다", () => {
    expect(
      isInsufficient({ stats: { rawHangulCount: 70, rawLineCount: 14 }, finalCount: 6 })
    ).toBe(true);
  });

  it("2~3문장짜리 간단한 이미지는 충분하다(억지 10문장 금지)", () => {
    expect(
      isInsufficient({ stats: { rawHangulCount: 12, rawLineCount: 3 }, finalCount: 2 })
    ).toBe(false);
  });
});

describe("runMultiPassOcr — pass 단계별 획득 경로", () => {
  const canvas = {}; // 2d context 없는 환경 → 전처리 헬퍼는 원본을 그대로 반환

  it("Tesseract.js 실제 RecognizeResult({ data }) 반환형을 처리한다", async () => {
    const recognize = async () => ({ data: { text: SET1_RAW, blocks: [] } });
    const res = await runMultiPassOcr({ canvas, recognize });
    expect(res.sentences).toEqual(SET1_EXPECTED);
    expect(res.stats.passA_textLength).toBeGreaterThan(0);
    expect(res.stats.finalCount).toBe(10);
  });

  it("PASS A만으로 충분하면 B·C를 실행하지 않는다(빠른 경로, §10)", async () => {
    const calls = [];
    const recognize = async (c, lang, psm) => {
      calls.push({ lang, psm });
      return { text: SET1_RAW };
    };
    const res = await runMultiPassOcr({ canvas, recognize });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toEqual({ lang: "kor", psm: "3" });
    expect(res.sentences).toEqual(SET1_EXPECTED);
    expect(res.stats.finalCount).toBe(10);
    expect(res.stats.passA_finalCount).toBe(10);
  });

  it("PASS A 부족 → PASS B(kor+kor+eng)에서 누락 6개를 복구한다", async () => {
    const calls = [];
    const recognize = async (c, lang, psm) => {
      calls.push({ lang, psm });
      // PASS A만 부분 인식, PASS B(전처리)에서 전체 복구 시나리오
      return { text: calls.length === 1 ? SET1_PARTIAL : SET1_RAW };
    };
    const res = await runMultiPassOcr({ canvas, recognize });
    // kor, kor+eng 두 번의 전체 페이지 OCR
    expect(calls.map((c) => c.lang)).toEqual(["kor", "kor", "kor+eng"]);
    expect(res.sentences).toEqual(SET1_EXPECTED);
    expect(res.stats.passA_finalCount).toBe(4);
    expect(res.stats.passB_finalCount).toBe(20); // kor 10 + kor+eng 10
    expect(res.stats.recoveredBy.B).toBe(6); // 10 - 4
    expect(res.stats.finalCount).toBe(10);
  });

  it("A·B 모두 부족하면 PASS C(슬라이딩 밴드, SPARSE_TEXT)가 복구한다", async () => {
    const calls = [];
    let regionCalls = 0;
    const bandTexts = [
      "5 요리할 때\n6 책을 읽을 때",
      "7 걸을 때\n8 노래할 때",
      "9 청소할 때\n10 여행할 때",
      "",
      "",
      "",
      "",
    ];
    const recognize = async (c, lang, psm) => {
      if (psm === "11") {
        const text = bandTexts[regionCalls] || "";
        regionCalls += 1;
        calls.push({ lang, psm, region: true });
        return { text };
      }
      calls.push({ lang, psm, region: false });
      return { text: SET1_PARTIAL };
    };
    const res = await runMultiPassOcr({ canvas, recognize });
    const bandCount = buildSlidingBands().length;
    expect(res.stats.passC_regions).toBe(bandCount);
    expect(regionCalls).toBe(bandCount);
    expect(calls.filter((c) => c.region).every((c) => c.psm === "11")).toBe(true);
    expect(res.sentences).toEqual(SET1_EXPECTED);
    expect(res.stats.passA_finalCount).toBe(4);
    expect(res.stats.recoveredBy.C).toBe(6);
    expect(res.stats.finalCount).toBe(10);
  });

  it("같은 문장은 여러 pass에서 1개만, 다른 표현은 모두 유지된다(§5)", async () => {
    const recognize = async () => ({ text: SET1_PARTIAL });
    const res = await runMultiPassOcr({ canvas, recognize });
    const keys = res.sentences.map((s) => s.replace(/[^\p{L}\p{N}]/gu, ""));
    expect(new Set(keys).size).toBe(keys.length); // 중복 0
    expect(keys).toContain("운동할때");
    expect(keys).toContain("공부할때");
  });

  it("진행 단계 라벨(문장 찾는 중/누락 문장 확인 중)을 전달한다", async () => {
    const stages = [];
    let first = true;
    const recognize = async () => {
      const text = first ? SET1_PARTIAL : SET1_RAW;
      first = false;
      return { text };
    };
    await runMultiPassOcr({
      canvas,
      recognize,
      onProgress: (p, s) => stages.push(s),
    });
    expect(stages[0]).toBe("문장 찾는 중");
    expect(stages).toContain("누락 문장 확인 중");
  });
});