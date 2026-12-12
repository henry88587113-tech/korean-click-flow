import { describe, expect, it } from "vitest";
import { mergeV5BeginnerLexicon } from "../../base44/shared/imageWordV5BeginnerLexicon";
import { resolveImageWordTarget } from "../lib/imageWordTypingUtils";

// 마스터 감사 5개 IMG + 추가 발견(IMG_022 김치) 검증.
// 같은 concept 내 alias는 correct 1회 + duplicate, 별개 concept은 각각 correct.

describe("마스터 감사 5개 IMG 추가 어휘 검증", () => {
  it("IMG_005 미용실: 드라이기 → correct, 드라이어/헤어드라이어 → 같은 concept duplicate", () => {
    const m = mergeV5BeginnerLexicon("IMG_005", [], {});
    expect(resolveImageWordTarget("드라이기", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("드라이어", m.words, m.aliases, ["헤어드라이어"]).reason).toBe("duplicate");
    expect(resolveImageWordTarget("헤어드라이어", m.words, m.aliases, ["헤어드라이어"]).reason).toBe("duplicate");
    // 기존 정답 유지
    expect(resolveImageWordTarget("미용실", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("가위", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("거울", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("IMG_015 버스정류장: 할머니 → correct, 어르신/여자 → 같은 concept duplicate", () => {
    const m = mergeV5BeginnerLexicon("IMG_015", [], {});
    expect(resolveImageWordTarget("할머니", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("어르신", m.words, m.aliases, ["여자"]).reason).toBe("duplicate");
    expect(resolveImageWordTarget("여자", m.words, m.aliases, ["여자"]).reason).toBe("duplicate");
    // 기존 정답 유지
    expect(resolveImageWordTarget("버스정류장", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("버스", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("신호등", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("구름", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("IMG_046 소방서: 방화복 → correct, 소방복/보호복 → 같은 concept duplicate, 구름 → correct(별개)", () => {
    const m = mergeV5BeginnerLexicon("IMG_046", [], {});
    expect(resolveImageWordTarget("방화복", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("소방복", m.words, m.aliases, ["보호복"]).reason).toBe("duplicate");
    expect(resolveImageWordTarget("보호복", m.words, m.aliases, ["보호복"]).reason).toBe("duplicate");
    expect(resolveImageWordTarget("구름", m.words, m.aliases, []).reason).toBe("correct");
    // 구름과 보호복은 별개 concept → 서로 duplicate 아님
    expect(resolveImageWordTarget("구름", m.words, m.aliases, ["보호복"]).reason).toBe("correct");
    // 기존 정답 유지
    expect(resolveImageWordTarget("소방서", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("소방차", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("소방관", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("헬멧", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("IMG_038 전통시장: 아줌마 → correct, 여자 → duplicate / 아저씨 → correct, 남자 → duplicate", () => {
    const m = mergeV5BeginnerLexicon("IMG_038", [], {});
    expect(resolveImageWordTarget("아줌마", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("여자", m.words, m.aliases, ["여자"]).reason).toBe("duplicate");
    expect(resolveImageWordTarget("아저씨", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("남자", m.words, m.aliases, ["남자"]).reason).toBe("duplicate");
    // 아줌마/여자 같은 concept, 아저씨/남자 같은 concept, 둘은 서로 별개
    expect(resolveImageWordTarget("여자", m.words, m.aliases, ["남자"]).reason).toBe("correct");
    expect(resolveImageWordTarget("남자", m.words, m.aliases, ["여자"]).reason).toBe("correct");
    // 기존 정답 유지
    expect(resolveImageWordTarget("시장", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("상인", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("과일", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("생선", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("IMG_043 축구장: 남자 → correct (별개 concept)", () => {
    const m = mergeV5BeginnerLexicon("IMG_043", [], {});
    expect(resolveImageWordTarget("남자", m.words, m.aliases, []).reason).toBe("correct");
    // 남자와 선수는 별개 concept
    expect(resolveImageWordTarget("남자", m.words, m.aliases, ["선수"]).reason).toBe("correct");
    expect(resolveImageWordTarget("선수", m.words, m.aliases, ["남자"]).reason).toBe("correct");
    // 기존 정답 유지
    expect(resolveImageWordTarget("축구장", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("축구공", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("골대", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("관중", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("IMG_022 식당: 김치 → correct (반찬과 별개 concept)", () => {
    const m = mergeV5BeginnerLexicon("IMG_022", [], {});
    expect(resolveImageWordTarget("김치", m.words, m.aliases, []).reason).toBe("correct");
    // 김치와 반찬은 별개 concept → 서로 duplicate 아님
    expect(resolveImageWordTarget("김치", m.words, m.aliases, ["반찬"]).reason).toBe("correct");
    expect(resolveImageWordTarget("반찬", m.words, m.aliases, ["김치"]).reason).toBe("correct");
    // 기존 정답 유지
    expect(resolveImageWordTarget("식당", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("메뉴판", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("젓가락", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("반찬", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("전역 비확장: 신규 alias/단어는 다른 IMG로 확장되지 않음", () => {
    // 드라이기는 IMG_005 전용 → IMG_017(카페)에서 wrong
    const m17 = mergeV5BeginnerLexicon("IMG_017", [], {});
    expect(resolveImageWordTarget("드라이기", m17.words, m17.aliases, []).reason).toBe("wrong");
    expect(resolveImageWordTarget("헤어드라이어", m17.words, m17.aliases, []).reason).toBe("wrong");
    // 할머니는 IMG_015/IMG_021에만 → IMG_005에서 wrong
    const m5 = mergeV5BeginnerLexicon("IMG_005", [], {});
    expect(resolveImageWordTarget("할머니", m5.words, m5.aliases, []).reason).toBe("wrong");
    // 방화복은 IMG_046 전용 → IMG_048(경찰서)에서 wrong
    const m48 = mergeV5BeginnerLexicon("IMG_048", [], {});
    expect(resolveImageWordTarget("방화복", m48.words, m48.aliases, []).reason).toBe("wrong");
    // 아줌마는 IMG_008/IMG_038에만 → IMG_015에서 wrong
    const m15 = mergeV5BeginnerLexicon("IMG_015", [], {});
    expect(resolveImageWordTarget("아줌마", m15.words, m15.aliases, []).reason).toBe("wrong");
    // 아저씨는 IMG_038 전용 → IMG_015에서 wrong
    expect(resolveImageWordTarget("아저씨", m15.words, m15.aliases, []).reason).toBe("wrong");
    // 구름은 IMG_046 등 일부에만 → IMG_005에서 wrong
    expect(resolveImageWordTarget("구름", m5.words, m5.aliases, []).reason).toBe("wrong");
    // 김치는 IMG_009/IMG_022에만 → IMG_020(가족식사)에서 wrong
    const m20 = mergeV5BeginnerLexicon("IMG_020", [], {});
    expect(resolveImageWordTarget("김치", m20.words, m20.aliases, []).reason).toBe("wrong");
  });

  it("absent noun 회귀: 호랑이는 모든 검사 IMG에서 wrong", () => {
    for (const img of ["IMG_005", "IMG_015", "IMG_046", "IMG_038", "IMG_043", "IMG_022"]) {
      const m = mergeV5BeginnerLexicon(img, [], {});
      expect(resolveImageWordTarget("호랑이", m.words, m.aliases, []).reason).toBe("wrong");
    }
  });
});