// 🔤 OCR 한국어 오인식 최소 보정 검증.
// - 어버지 → 아버지 PASS
// - 정상 "어" 단어(어머니/어디/어제) 변경 없음 PASS
// - 안전한 조사 경계 spacing만 보정
// - 기존 10문장 개수/순서/fragment cleanup 유지

import { describe, it, expect } from "vitest";
import { normalizeOcrKoreanText } from "@/lib/ocrSpellingUtils";
import { extractKoreanLearningUnits } from "@/lib/koreanLearningExtractor";
import { runMultiPassOcr } from "@/lib/multiPassOcr";
import { SET1_RAW, SET1_EXPECTED } from "./multiPassOcrFixtures";

describe("normalizeOcrKoreanText — 오타 보정(어버지 → 아버지)", () => {
  it("조사가 붙은 어버지는 아버지로 보정된다", () => {
    expect(normalizeOcrKoreanText("어버지는 비빔밥을먹을거요.")).toBe(
      "아버지는 비빔밥을 먹을 거요."
    );
    expect(normalizeOcrKoreanText("어버지")).toBe("아버지");
    expect(normalizeOcrKoreanText("어버지가 갔어요.")).toBe("아버지가 갔어요.");
    expect(normalizeOcrKoreanText("어버지를 만났어요.")).toBe("아버지를 만났어요.");
  });

  it("OCR 오인식 O버지/0버지도 아버지로 보정된다", () => {
    expect(normalizeOcrKoreanText("O버지는 회사에 가요.")).toBe(
      "아버지는 회사에 가요."
    );
    expect(normalizeOcrKoreanText("0버지는 회사에 가요.")).toBe(
      "아버지는 회사에 가요."
    );
    expect(normalizeOcrKoreanText("어버지는 회사에 가요.")).toBe(
      "아버지는 회사에 가요."
    );
    // 조사별 보정
    expect(normalizeOcrKoreanText("O버지가 갔어요.")).toBe("아버지가 갔어요.");
    expect(normalizeOcrKoreanText("0버지를 만났어요.")).toBe("아버지를 만났어요.");
    expect(normalizeOcrKoreanText("O버지의 차예요.")).toBe("아버지의 차예요.");
  });

  it("정상 단어(오늘/오리/0원/어머니)는 절대 변경되지 않는다", () => {
    expect(normalizeOcrKoreanText("오늘 학교에 가요.")).toBe("오늘 학교에 가요.");
    expect(normalizeOcrKoreanText("오리가 있어요.")).toBe("오리가 있어요.");
    expect(normalizeOcrKoreanText("0원이에요.")).toBe("0원이에요.");
    expect(normalizeOcrKoreanText("어머니 집에 가요.")).toBe("어머니 집에 가요.");
    expect(normalizeOcrKoreanText("어디에 가세요?")).toBe("어디에 가세요?");
  });

  it("정상 '어' 단어는 절대 변경되지 않는다", () => {
    expect(normalizeOcrKoreanText("어머니는 요리를 하세요.")).toBe(
      "어머니는 요리를 하세요."
    );
    expect(normalizeOcrKoreanText("어디에 가세요?")).toBe("어디에 가세요?");
    expect(normalizeOcrKoreanText("어제 친구를 만났어요.")).toBe(
      "어제 친구를 만났어요."
    );
    expect(normalizeOcrKoreanText("언제 어디서 만날 거예요?")).toBe(
      "언제 어디서 만날 거예요?"
    );
  });
});

describe("normalizeOcrKoreanText — 안전한 spacing만 보정", () => {
  it("조사 + 동사 어간이 붙은 경우만 띄운다", () => {
    expect(normalizeOcrKoreanText("밥을먹을때")).toBe("밥을 먹을때");
    expect(normalizeOcrKoreanText("노래를듣다")).toBe("노래를 듣다");
    expect(normalizeOcrKoreanText("운동을하다")).toBe("운동을 하다");
  });

  it("을/를 + 거예요/거요 종결 어미가 붙은 경우만 띄운다", () => {
    expect(normalizeOcrKoreanText("비빔밥을먹을거예요")).toBe(
      "비빔밥을 먹을 거예요"
    );
  });

  it("정상 spacing 문장은 그대로 유지된다(멱등)", () => {
    const correct = "아버지는 비빔밥을 먹을 거예요.";
    expect(normalizeOcrKoreanText(correct)).toBe(correct);
    expect(normalizeOcrKoreanText("밥을 먹을 때")).toBe("밥을 먹을 때");
    // 의미 추측 금지: 그거예요 같은 정상 단어 보호
    expect(normalizeOcrKoreanText("그거예요.")).toBe("그거예요.");
    // 기존 문장을 새로 만들지 않는다(거요 → 거예요 복원 금지)
    expect(normalizeOcrKoreanText("먹을거요")).toBe("먹을 거요");
  });
});

describe("통합 — 추출 개수/순서/fragment cleanup 유지", () => {
  it("기존 SET1 10문장은 개수·순서·문장 그대로 유지된다", () => {
    const res = extractKoreanLearningUnits(SET1_RAW, null);
    expect(res.sentences).toEqual(SET1_EXPECTED);
  });

  it("OCR 오타 문장이 최종 cleanText에서 보정되어 나온다", () => {
    const raw = [
      "SET 1",
      "~에 가요 연습",
      "1 어버지는 비빔밥을먹을거요.",
      "2 누나는 아빠 집에 갈 거예요.",
      "3 어머니는 요리를 하세요.",
    ].join("\n");
    const res = extractKoreanLearningUnits(raw, null);
    expect(res.sentences).toContain("아버지는 비빔밥을 먹을 거요.");
    expect(res.sentences).toContain("어머니는 요리를 하세요.");
    expect(res.stats.finalCount).toBe(3);
  });

  it("MULTI-PASS 경로에서도 동일 보정이 적용되고 10문장을 유지한다", async () => {
    const raw = SET1_RAW.replace("아버지는", "어버지는");
    const recognize = async () => ({ data: { text: raw, blocks: [] } });
    const res = await runMultiPassOcr({ canvas: {}, recognize });
    expect(res.sentences).toEqual(SET1_EXPECTED);
  });
});