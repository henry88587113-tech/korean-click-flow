import { describe, expect, it } from "vitest";
import { mergeV5BeginnerLexicon } from "../../base44/shared/imageWordV5BeginnerLexicon";
import { resolveImageWordTarget } from "../lib/imageWordTypingUtils";

// 사용자가 지정한 5개 이미지 추가 어휘 검증 (IMG_041/034/020/030/007).
// 기존 정답 유지 + 신규 단어 correct/duplicate + 동일 concept 중복 점수 방지.

describe("사용자 지정 5개 이미지 추가 어휘 검증", () => {
  it("IMG_041 도서관: 펜/볼펜 duplicate, 남자/여자 correct, 기존 정답 유지", () => {
    const m = mergeV5BeginnerLexicon("IMG_041", [], {});
    expect(resolveImageWordTarget("펜", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("볼펜", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("볼펜", m.words, m.aliases, ["펜"]).reason).toBe("duplicate");
    expect(resolveImageWordTarget("여자", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("남자", m.words, m.aliases, []).reason).toBe("correct");
    // 기존 정답 유지
    expect(resolveImageWordTarget("도서관", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("책장", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("책", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("학생", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("IMG_034 병원 접수: 펜/볼펜 duplicate, 기존 정답 유지", () => {
    const m = mergeV5BeginnerLexicon("IMG_034", [], {});
    expect(resolveImageWordTarget("펜", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("볼펜", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("볼펜", m.words, m.aliases, ["펜"]).reason).toBe("duplicate");
    // 기존 정답 유지
    expect(resolveImageWordTarget("병원", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("휠체어", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("청진기", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("접수대", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("IMG_020 가족 식사: 계란/달걀 duplicate, 여자애/여자아이 duplicate(아이), 엄마/아빠 duplicate(여자/남자), 기존 정답 유지", () => {
    const m = mergeV5BeginnerLexicon("IMG_020", [], {});
    expect(resolveImageWordTarget("계란", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("달걀", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("달걀", m.words, m.aliases, ["계란"]).reason).toBe("duplicate");
    expect(resolveImageWordTarget("여자애", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("여자아이", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("여자애", m.words, m.aliases, ["아이"]).reason).toBe("duplicate");
    expect(resolveImageWordTarget("여자아이", m.words, m.aliases, ["아이"]).reason).toBe("duplicate");
    expect(resolveImageWordTarget("엄마", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("아빠", m.words, m.aliases, []).reason).toBe("correct");
    // 남자/아빠 같은 concept → duplicate
    expect(resolveImageWordTarget("아빠", m.words, m.aliases, ["남자"]).reason).toBe("duplicate");
    // 여자/엄마 같은 concept → duplicate
    expect(resolveImageWordTarget("엄마", m.words, m.aliases, ["여자"]).reason).toBe("duplicate");
    // 기존 정답 유지
    expect(resolveImageWordTarget("남자", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("여자", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("밥", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("계란프라이", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("달걀말이", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("IMG_030 사무실: 볼펜/펜 duplicate, 전등 correct, 블라인드 correct, 기존 정답 유지", () => {
    const m = mergeV5BeginnerLexicon("IMG_030", [], {});
    expect(resolveImageWordTarget("볼펜", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("펜", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("볼펜", m.words, m.aliases, ["펜"]).reason).toBe("duplicate");
    expect(resolveImageWordTarget("전등", m.words, m.aliases, []).reason).toBe("correct");
    // 전등/스탠드 같은 concept → duplicate
    expect(resolveImageWordTarget("전등", m.words, m.aliases, ["스탠드"]).reason).toBe("duplicate");
    expect(resolveImageWordTarget("블라인드", m.words, m.aliases, []).reason).toBe("correct");
    // 기존 정답 유지
    expect(resolveImageWordTarget("사무실", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("모니터", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("키보드", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("서류", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("IMG_007 병원 진료실: 아이패드/패드 duplicate(태블릿), 기존 정답 유지", () => {
    const m = mergeV5BeginnerLexicon("IMG_007", [], {});
    expect(resolveImageWordTarget("아이패드", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("패드", m.words, m.aliases, []).reason).toBe("correct");
    // 태블릿/아이패드/패드 같은 concept → duplicate
    expect(resolveImageWordTarget("아이패드", m.words, m.aliases, ["태블릿"]).reason).toBe("duplicate");
    expect(resolveImageWordTarget("패드", m.words, m.aliases, ["태블릿"]).reason).toBe("duplicate");
    // 기존 정답 유지
    expect(resolveImageWordTarget("병원", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("의사", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("환자", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("청진기", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("태블릿", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("엄마/아빠/아이패드는 다른 IMG로 확장되지 않음 (전역 비확장 검증)", () => {
    // IMG_041(도서관)에는 엄마/아빠 없음
    const m41 = mergeV5BeginnerLexicon("IMG_041", [], {});
    expect(resolveImageWordTarget("엄마", m41.words, m41.aliases, []).reason).toBe("wrong");
    expect(resolveImageWordTarget("아빠", m41.words, m41.aliases, []).reason).toBe("wrong");
    // IMG_042(병원)에는 아이패드 없음
    const m42 = mergeV5BeginnerLexicon("IMG_042", [], {});
    expect(resolveImageWordTarget("아이패드", m42.words, m42.aliases, []).reason).toBe("wrong");
    expect(resolveImageWordTarget("패드", m42.words, m42.aliases, []).reason).toBe("wrong");
  });
});