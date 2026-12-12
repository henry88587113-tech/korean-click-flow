import { describe, it, expect } from "vitest";
import {
  extractKoreanLearningUnits,
  shouldRunFallback,
  mergeUnitResults,
  stripLatinParenthetical,
  isJunkTitleLine,
  splitEmbeddedNumberedLines,
} from "@/lib/koreanLearningExtractor";

// §22 fixture: 실제 "SET 1 ~할 때" 이미지에서 Tesseract가 내놓을 RAW 형태 시뮬레이션.
// (번호 + 한국어 표현 + 로마자 발음 + 영어 번역 + 제목 + SET 라벨 + 페이지번호/URL 혼재)
const SET1_RAW = [
  "SET 1",
  "~할 때",
  "When I... Expressions",
  "1 밥을 먹을 때",
  "(babeul meogeul ttae)",
  "when I eat",
  "2 운동할 때",
  "(undonghal ttae)",
  "when I exercise",
  "3 공부할 때",
  "(gongbuhal ttae)",
  "when I study",
  "4 잘 때",
  "(jal ttae)",
  "when I sleep",
  "5 요리할 때",
  "(yorihal ttae)",
  "when I cook",
  "6 책을 읽을 때",
  "(chaegeul ilgeul ttae)",
  "when I read a book",
  "7 걸을 때",
  "(georeul ttae)",
  "when I walk",
  "8 노래할 때",
  "(noraehal ttae)",
  "when I sing",
  "9 청소할 때",
  "(cheongsohal ttae)",
  "when I clean",
  "10 여행할 때",
  "(yeohaenghal ttae)",
  "when I travel",
  "MALMOONCLICK",
  "www.malmoonclick.com",
  "p.10",
].join("\n");

const SET1_EXPECTED = [
  "밥을 먹을 때",
  "운동할 때",
  "공부할 때",
  "잘 때",
  "요리할 때",
  "책을 읽을 때",
  "걸을 때",
  "노래할 때",
  "청소할 때",
  "여행할 때",
];

describe("extractKoreanLearningUnits — §22 SET 1 실제 이미지 검증", () => {
  const result = extractKoreanLearningUnits(SET1_RAW);

  it("finalCount = 10, 한국어 10개만 남는다", () => {
    expect(result.sentences).toEqual(SET1_EXPECTED);
    expect(result.stats.finalCount).toBe(10);
  });

  it("영어 번역이 0개다", () => {
    for (const s of result.sentences) expect(s).not.toMatch(/[A-Za-z]/);
  });

  it("로마자 발음이 0개다", () => {
    expect(result.sentences.join(" ")).not.toMatch(/babeul|undonghal|gongbuhal/);
  });

  it("제목/SET 라벨/페이지번호/URL/garbage가 0개다", () => {
    for (const s of result.sentences) {
      expect(s).not.toMatch(/SET|Expressions|MALMOON|malmoonclick|^\d|p\./);
      expect(s).not.toBe("~할 때");
    }
  });

  it("중복이 0개다", () => {
    expect(new Set(result.sentences).size).toBe(result.sentences.length);
  });

  it("TTS source = 화면 cleanText (번호/영어/로마자 없음)", () => {
    for (const s of result.sentences) {
      expect(/^\d/.test(s)).toBe(false);
      expect(s.startsWith("(")).toBe(false);
    }
  });

  it("짧은 표현(잘 때, 걸을 때)도 버려지지 않는다", () => {
    expect(result.sentences).toContain("잘 때");
    expect(result.sentences).toContain("걸을 때");
  });

  it("번호 1~10 순서가 섞이지 않는다", () => {
    expect(result.sentences).toEqual(SET1_EXPECTED);
  });

  it("후보가 충분하면 fallback을 실행하지 않는다", () => {
    expect(result.needsFallback).toBe(false);
  });
});

describe("extractKoreanLearningUnits — 번호+로마자+영어가 한 줄로 합쳐진 행(§8)", () => {
  const raw = [
    "1 밥을 먹을 때 (babeul meogeul ttae) when I eat",
    "2 운동할 때 (undonghal ttae) when I exercise",
    "3 공부할 때 (gongbuhal ttae) when I study",
  ].join("\n");

  it("괄호 로마자와 영어 번역을 제거하고 한국어만 남긴다", () => {
    expect(extractKoreanLearningUnits(raw).sentences).toEqual([
      "밥을 먹을 때",
      "운동할 때",
      "공부할 때",
    ]);
  });

  it("로마자 발음 괄호만 정확히 제거한다(§9)", () => {
    expect(stripLatinParenthetical("밥을 먹을 때 (babeul meogeul ttae)")).toBe(
      "밥을 먹을 때  "
    );
    // 한국어/짧은 고유명사 괄호는 보존
    expect(stripLatinParenthetical("제가 (K-pop)을 좋아해요")).toBe(
      "제가 (K-pop)을 좋아해요"
    );
  });

  it("텍스트 레이어 PDF처럼 전체가 한 줄로 합쳐진 입력도 행으로 분할한다", () => {
    const oneLine = SET1_RAW.replace(/\n/g, " ");
    const result = extractKoreanLearningUnits(oneLine);
    expect(result.sentences).toEqual(SET1_EXPECTED);
    expect(splitEmbeddedNumberedLines(oneLine).split("\n").length).toBeGreaterThan(3);
  });
});

describe("extractKoreanLearningUnits — 다른 형식 회귀(§23)", () => {
  it("TYPE A: 일반 완성 문장", () => {
    const raw = ["저는 오늘 학교에 가요.", "친구와 같이 밥을 먹어요."].join("\n");
    expect(extractKoreanLearningUnits(raw).sentences).toEqual([
      "저는 오늘 학교에 가요.",
      "친구와 같이 밥을 먹어요.",
    ]);
  });

  it("TYPE B: 짧은 문법 표현 (종결/마침표 없이 허용)", () => {
    const raw = ["학교에 갈 때", "친구를 만나서", "한국에 가고 싶어요"].join("\n");
    expect(extractKoreanLearningUnits(raw).sentences).toEqual([
      "학교에 갈 때",
      "친구를 만나서",
      "한국에 가고 싶어요",
    ]);
  });

  it("TYPE C: 한국어 + 영어 번역", () => {
    const raw = [
      "1 저는 아침에 일어나요.",
      "I get up in the morning.",
      "2 저는 점심을 먹어요.",
      "I have lunch.",
      "3 저는 저녁에 산책해요.",
    ].join("\n");
    expect(extractKoreanLearningUnits(raw).sentences).toEqual([
      "저는 아침에 일어나요.",
      "저는 점심을 먹어요.",
      "저는 저녁에 산책해요.",
    ]);
  });

  it("TYPE D: 한국어 + 로마자 + 영어", () => {
    const raw = [
      "1 한국에 가고 싶어요",
      "(hanguke gago sipeoyo)",
      "I want to go to Korea",
      "2 친구를 만나서 밥을 먹었어요.",
      "(chingureul mannaseo bapeul meogeosseoyo)",
      "I met a friend and ate",
    ].join("\n");
    expect(extractKoreanLearningUnits(raw).sentences).toEqual([
      "한국에 가고 싶어요",
      "친구를 만나서 밥을 먹었어요.",
    ]);
  });

  it("TYPE F: 번호 없는 일반 문장/표현 리스트", () => {
    const raw = ["밥을 먹을 때", "운동할 때", "청소할 때"].join("\n");
    expect(extractKoreanLearningUnits(raw).sentences).toEqual([
      "밥을 먹을 때",
      "운동할 때",
      "청소할 때",
    ]);
  });

  it("TYPE G: 제목 + 본문 + footer가 함께 있는 교재 페이지", () => {
    const raw = [
      "SET 2",
      "-기 위해서",
      "Grammar Notes",
      "이렇게 사용해요!",
      "1 저는 건강해지기 위해서 매일 걸어요.",
      "I walk every day to become healthier.",
      "2 엄마는 돈을 아끼기 위해서 도시락을 싸요.",
      "My mom packs lunch to save money.",
      "3 우리는 시간을 아끼기 위해서 지하철을 타요.",
      "말하기 미션",
      "매일 3문장씩 말해 보세요.",
      "www.malmoonclick.com",
      "p.5",
    ].join("\n");
    const result = extractKoreanLearningUnits(raw);
    expect(result.sentences).toEqual([
      "저는 건강해지기 위해서 매일 걸어요.",
      "엄마는 돈을 아끼기 위해서 도시락을 싸요.",
      "우리는 시간을 아끼기 위해서 지하철을 타요.",
    ]);
    expect(result.sentences.join(" ")).not.toContain("위해서\n");
  });

  it("잡문 토큰은 후보가 아니다(§11)", () => {
    for (const junk of [
      "SET 1",
      "목차",
      "CONTENTS",
      "한국어",
      "LISTENING",
      "Practice",
      "MALMOONCLICK",
      "p.14",
      "www.malmoonclick.com",
    ]) {
      expect(isJunkTitleLine(junk)).toBe(true);
      const result = extractKoreanLearningUnits([junk, "저는 학교에 가요."].join("\n"));
      expect(result.sentences).toEqual(["저는 학교에 가요."]);
    }
  });
});

describe("extractKoreanLearningUnits — 중복 제거(§16)", () => {
  it("같은 문장 중복은 제거하지만 공통 접미사 표현은 절대 병합하지 않는다", () => {
    const raw = [
      "1 운동할 때",
      "2 공부할 때",
      "3 청소할 때",
      "4 운동할 때",
      "운동할 때",
      "5 잘 때",
    ].join("\n");
    expect(extractKoreanLearningUnits(raw).sentences).toEqual([
      "운동할 때",
      "공부할 때",
      "청소할 때",
      "잘 때",
    ]);
  });
});

describe("extractKoreanLearningUnits — 구조 라인(bbox) 활용(§6, §14)", () => {
  // 2열 레이아웃: 왼쪽 1~2, 오른쪽 3~4 (OCR 라인 순서는 뒤섞여 들어와도)
  const structuredLines = [
    { text: "1 저는 아침에 일어나요.", confidence: 90, bbox: { x0: 100, y0: 200, x1: 500, y1: 240 } },
    { text: "3 저는 저녁에 산책해요.", confidence: 88, bbox: { x0: 700, y0: 200, x1: 1100, y1: 240 } },
    { text: "2 저는 점심을 먹어요.", confidence: 92, bbox: { x0: 100, y0: 300, x1: 500, y1: 340 } },
    { text: "4 저는 밤에 잠을 자요.", confidence: 89, bbox: { x0: 700, y0: 300, x1: 1100, y1: 340 } },
  ];

  it("2열 구조에서 열 내부 top-to-bottom 순서로 정렬한다", () => {
    const result = extractKoreanLearningUnits(
      structuredLines.map((l) => l.text).join("\n"),
      structuredLines
    );
    expect(result.sentences).toEqual([
      "저는 아침에 일어나요.",
      "저는 점심을 먹어요.",
      "저는 저녁에 산책해요.",
      "저는 밤에 잠을 자요.",
    ]);
    expect(result.stats.structured).toBe(true);
  });

  it("OCR confidence가 매우 낮은 라인은 배제한다(§15)", () => {
    const lowConf = [
      { text: "저는 학교에 가요.", confidence: 30, bbox: { x0: 100, y0: 100, x1: 500, y1: 140 } },
      { text: "저는 집에 와요.", confidence: 91, bbox: { x0: 100, y0: 200, x1: 500, y1: 240 } },
    ];
    const result = extractKoreanLearningUnits(null, lowConf);
    expect(result.sentences).toEqual(["저는 집에 와요."]);
  });
});

describe("shouldRunFallback — 레이아웃 fallback 판정(§7)", () => {
  it("RAW에 글자가 많은데 후보가 0개면 fallback이 필요하다", () => {
    expect(
      shouldRunFallback({ rawHangulCount: 80, finalCount: 0, numberedRowCount: 0 })
    ).toBe(true);
  });

  it("번호 행이 10개인데 후보가 2~3개뿐이면 fallback이 필요하다", () => {
    expect(
      shouldRunFallback({ rawHangulCount: 30, finalCount: 3, numberedRowCount: 10 })
    ).toBe(true);
    expect(
      shouldRunFallback({ rawHangulCount: 30, finalCount: 2, numberedRowCount: 10 })
    ).toBe(true);
  });

  it("후보가 충분하면 fallback이 필요 없다", () => {
    expect(
      shouldRunFallback({ rawHangulCount: 120, finalCount: 10, numberedRowCount: 10 })
    ).toBe(false);
    expect(shouldRunFallback({ rawHangulCount: 8, finalCount: 1, numberedRowCount: 0 })).toBe(
      false
    );
  });

  it("번호 10개가 모두 깨져 읽힌 RAW는 fallback 대상이다", () => {
    const garbled = Array.from({ length: 10 }, (_, i) => `${i + 1} 오딜맛념 12${i} 45${i}`).join(
      "\n"
    );
    const result = extractKoreanLearningUnits(garbled);
    expect(result.needsFallback).toBe(true);
  });
});

describe("mergeUnitResults — 전체/결과 병합 중복 제거", () => {
  it("fallback 결과를 순서대로 덧붙이며 중복은 제거한다", () => {
    expect(
      mergeUnitResults(
        ["밥을 먹을 때", "운동할 때"],
        ["운동할 때", "공부할 때", "청소할 때"]
      )
    ).toEqual(["밥을 먹을 때", "운동할 때", "공부할 때", "청소할 때"]);
  });

  it("공백/기호만 다른 같은 문장도 중복으로 처리한다", () => {
    expect(mergeUnitResults(["밥을 먹을 때"], ["밥을먹을 때!"])).toEqual(["밥을 먹을 때"]);
  });
});

describe("extractKoreanLearningUnits — 번호 마커 일부 유실 복구", () => {
  it("번호 10개 중 일부 번호만 깨져도 정상 한국어 10문장을 보존한다", () => {
    const structured = [
      { text: "1 누나는 아빠 집에 갈 거예요.", confidence: 78, bbox: { x0: 10, y0: 100, x1: 500, y1: 130 } },
      { text: "2 친구는 영희네 집으로 갔어요.", confidence: 76, bbox: { x0: 10, y0: 150, x1: 500, y1: 180 } },
      { text: "3 아버지는 회사에 갈 거예요.", confidence: 72, bbox: { x0: 10, y0: 200, x1: 500, y1: 230 } },
      { text: "우리는 할머니 집에 갔어요.", confidence: 31, bbox: { x0: 10, y0: 250, x1: 500, y1: 280 } },
      { text: "5 선생님은 교실에 가고 있어요.", confidence: 28, bbox: { x0: 10, y0: 300, x1: 500, y1: 330 } },
      { text: "저는 시장에 가요.", confidence: 24, bbox: { x0: 10, y0: 350, x1: 500, y1: 380 } },
      { text: "7 동생은 학교에 갈 거예요.", confidence: 35, bbox: { x0: 10, y0: 400, x1: 500, y1: 430 } },
      { text: "친구들은 공원에 갈 거예요.", confidence: 22, bbox: { x0: 10, y0: 450, x1: 500, y1: 480 } },
      { text: "9 엄마는 마트에 갔어요.", confidence: 38, bbox: { x0: 10, y0: 500, x1: 500, y1: 530 } },
      { text: "저는 도서관에 가고 있어요.", confidence: 20, bbox: { x0: 10, y0: 550, x1: 500, y1: 580 } },
    ];
    const result = extractKoreanLearningUnits(structured.map((l) => l.text).join("\n"), structured);
    expect(result.sentences).toEqual([
      "누나는 아빠 집에 갈 거예요.",
      "친구는 영희네 집으로 갔어요.",
      "아버지는 회사에 갈 거예요.",
      "우리는 할머니 집에 갔어요.",
      "선생님은 교실에 가고 있어요.",
      "저는 시장에 가요.",
      "동생은 학교에 갈 거예요.",
      "친구들은 공원에 갈 거예요.",
      "엄마는 마트에 갔어요.",
      "저는 도서관에 가고 있어요.",
    ]);
  });

  it("짧은 '~할 때' 표현의 다음 번호가 유실돼도 서로 합치지 않는다", () => {
    const raw = [
      "1 밥을 먹을 때",
      "운동할 때",
      "3 공부할 때",
      "잘 때",
      "5 요리할 때",
      "책을 읽을 때",
      "7 걸을 때",
      "노래할 때",
      "9 청소할 때",
      "여행할 때",
    ].join("\n");
    expect(extractKoreanLearningUnits(raw).sentences).toEqual([
      "밥을 먹을 때",
      "운동할 때",
      "공부할 때",
      "잘 때",
      "요리할 때",
      "책을 읽을 때",
      "걸을 때",
      "노래할 때",
      "청소할 때",
      "여행할 때",
    ]);
  });
});