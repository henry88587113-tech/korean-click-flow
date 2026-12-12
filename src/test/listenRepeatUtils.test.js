import { describe, it, expect } from "vitest";
import {
  hasHangul,
  extractKoreanFromLine,
  cleanAndExtractKorean,
  splitSentences,
} from "@/lib/listenRepeatUtils";

describe("listenRepeatUtils — 한국어 추출", () => {
  it("hasHangul: Hangul Unicode 기준 판별", () => {
    expect(hasHangul("안녕하세요")).toBe(true);
    expect(hasHangul("Hello world")).toBe(false);
    expect(hasHangul("12345")).toBe(false);
    expect(hasHangul("")).toBe(false);
  });

  it("영어만 있는 줄은 제거한다", () => {
    expect(cleanAndExtractKorean("I'm looking forward to seeing you.\nHello world")).toBe("");
  });

  it("영어+한국어 한 줄에서 한국어 부분을 우선 추출한다", () => {
    expect(
      extractKoreanFromLine("I'm looking forward to seeing you. | 당신을 만나는 것이 기대돼요.")
    ).toBe("당신을 만나는 것이 기대돼요.");
  });

  it("페이지 번호·숫자만·장식 문자 줄은 제거한다", () => {
    const cleaned = cleanAndExtractKorean("12\n- 3 -\n***\n===\n오늘 날씨가 좋아요.");
    expect(cleaned).toBe("오늘 날씨가 좋아요.");
  });

  it("빈 줄은 제거하고 한국어 줄만 남긴다", () => {
    const cleaned = cleanAndExtractKorean("\n\n첫 문장입니다.\n\n둘째 문장입니다.\n");
    expect(cleaned).toBe("첫 문장입니다.\n둘째 문장입니다.");
  });
});

describe("listenRepeatUtils — 문장 분리", () => {
  it("줄바꿈 기준으로 나눈다", () => {
    expect(
      splitSentences(
        "친구가 도와준 덕분에 숙제를 빨리 끝냈어요.\n일찍 일어난 덕분에 아침을 천천히 먹었어요."
      )
    ).toEqual([
      "친구가 도와준 덕분에 숙제를 빨리 끝냈어요.",
      "일찍 일어난 덕분에 아침을 천천히 먹었어요.",
    ]);
  });

  it("문장 종결 부호(. ? !) 뒤 공백에서만 나눈다", () => {
    expect(splitSentences("안녕하세요? 반갑습니다. 잘 부탁해요!")).toEqual([
      "안녕하세요?",
      "반갑습니다.",
      "잘 부탁해요!",
    ]);
  });

  it("과도하게 잘개 쪼개지 않는다 — 종결 부호가 없으면 한 줄은 한 문장", () => {
    expect(splitSentences("여러분, 오늘도 함께 한국어를 공부해요")).toHaveLength(1);
  });

  it("한국어가 없는 조각은 문장에서 제외한다", () => {
    expect(splitSentences("안녕하세요.\n123\nabc")).toEqual(["안녕하세요."]);
  });
});