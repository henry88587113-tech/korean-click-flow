import { describe, expect, it } from "vitest";
import { mergeV5BeginnerLexicon } from "../../base44/shared/imageWordV5BeginnerLexicon";
import { resolveImageWordTarget } from "../lib/imageWordTypingUtils";

// 사용자가 지정한 5개 이미지 alias 추가 검증.
// 기존 canonical은 유지, 추가 단어는 alias로 동작(correct/duplicate).

describe("사용자 지정 5개 이미지 alias 추가 검증", () => {
  it("IMG_003 교실: 여자/여자애/여학생 → correct, 상호 duplicate", () => {
    const m = mergeV5BeginnerLexicon("IMG_003", [], {});
    expect(resolveImageWordTarget("여자", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("여자애", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("여학생", m.words, m.aliases, []).reason).toBe("correct");
    // 같은 concept → duplicate
    expect(resolveImageWordTarget("여자애", m.words, m.aliases, ["여자"]).reason).toBe("duplicate");
    expect(resolveImageWordTarget("여학생", m.words, m.aliases, ["여자"]).reason).toBe("duplicate");
  });

  it("IMG_008 버스 내부: 버스기사/기사/아줌마/할아버지/창문 → correct", () => {
    const m = mergeV5BeginnerLexicon("IMG_008", [], {});
    expect(resolveImageWordTarget("버스기사", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("기사", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("아줌마", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("할아버지", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("창문", m.words, m.aliases, []).reason).toBe("correct");
    // 기사/버스기사 같은 concept → duplicate
    expect(resolveImageWordTarget("버스기사", m.words, m.aliases, ["기사"]).reason).toBe("duplicate");
    // 아줌마/여자 같은 concept → duplicate
    expect(resolveImageWordTarget("아줌마", m.words, m.aliases, ["여자"]).reason).toBe("duplicate");
    // 할아버지/남자 같은 concept → duplicate
    expect(resolveImageWordTarget("할아버지", m.words, m.aliases, ["남자"]).reason).toBe("duplicate");
  });

  it("IMG_012 공항 대기: 여자 → correct", () => {
    const m = mergeV5BeginnerLexicon("IMG_012", [], {});
    expect(resolveImageWordTarget("여자", m.words, m.aliases, []).reason).toBe("correct");
    // 기존 정답 유지
    expect(resolveImageWordTarget("남자", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("비행기", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("IMG_025 욕실/양치: 샴푸/린스/바디워시/타올 → correct, 상호 duplicate", () => {
    const m = mergeV5BeginnerLexicon("IMG_025", [], {});
    expect(resolveImageWordTarget("샴푸", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("린스", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("바디워시", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("타올", m.words, m.aliases, []).reason).toBe("correct");
    // 샴푸/린스 같은 concept → duplicate
    expect(resolveImageWordTarget("린스", m.words, m.aliases, ["샴푸"]).reason).toBe("duplicate");
    expect(resolveImageWordTarget("바디워시", m.words, m.aliases, ["샴푸"]).reason).toBe("duplicate");
    // 타올/수건 같은 concept → duplicate
    expect(resolveImageWordTarget("타올", m.words, m.aliases, ["수건"]).reason).toBe("duplicate");
    // 기존 정답 유지
    expect(resolveImageWordTarget("수건", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("칫솔", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("IMG_031 캠퍼스: 남자/여자 → correct", () => {
    const m = mergeV5BeginnerLexicon("IMG_031", [], {});
    expect(resolveImageWordTarget("남자", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("여자", m.words, m.aliases, []).reason).toBe("correct");
    // 기존 정답 유지
    expect(resolveImageWordTarget("학생", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("벤치", m.words, m.aliases, []).reason).toBe("correct");
  });
});