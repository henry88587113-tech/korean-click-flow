import { describe, expect, it } from "vitest";
import { mergeV5BeginnerLexicon } from "../../base44/shared/imageWordV5BeginnerLexicon";
import { resolveImageWordTarget } from "../lib/imageWordTypingUtils";

// IMG_037/042/025 추가 어휘 검증 (batch3).
// 기존 정답 유지 + 신규 단어 correct/duplicate + 별개 concept 유지.

describe("사용자 지정 3개 이미지 추가 어휘 검증 (batch3)", () => {
  it("IMG_037 지하철: 코트/외투 duplicate, 기존 정답 유지", () => {
    const m = mergeV5BeginnerLexicon("IMG_037", [], {});
    expect(resolveImageWordTarget("코트", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("외투", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("외투", m.words, m.aliases, ["코트"]).reason).toBe("duplicate");
    // 실제 게임은 첫 답의 canonical(코트)을 found에 저장 → 코트 재입력 시 duplicate
    expect(resolveImageWordTarget("코트", m.words, m.aliases, ["코트"]).reason).toBe("duplicate");
    // 기존 정답 유지
    expect(resolveImageWordTarget("지하철", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("승객", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("스마트폰", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("손잡이", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("창문", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("IMG_042 병원: 환자복/수술복/가운 각각 correct, 서로 별개 concept 유지, 기존 정답 유지", () => {
    const m = mergeV5BeginnerLexicon("IMG_042", [], {});
    expect(resolveImageWordTarget("환자복", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("수술복", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("가운", m.words, m.aliases, []).reason).toBe("correct");
    // 세 단어는 서로 별개 concept → 서로 duplicate 아님
    expect(resolveImageWordTarget("수술복", m.words, m.aliases, ["환자복"]).reason).toBe("correct");
    expect(resolveImageWordTarget("가운", m.words, m.aliases, ["환자복"]).reason).toBe("correct");
    expect(resolveImageWordTarget("가운", m.words, m.aliases, ["수술복"]).reason).toBe("correct");
    expect(resolveImageWordTarget("환자복", m.words, m.aliases, ["수술복"]).reason).toBe("correct");
    expect(resolveImageWordTarget("환자복", m.words, m.aliases, ["가운"]).reason).toBe("correct");
    expect(resolveImageWordTarget("수술복", m.words, m.aliases, ["가운"]).reason).toBe("correct");
    // 기존 정답 유지
    expect(resolveImageWordTarget("병원", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("의사", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("간호사", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("환자", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("휠체어", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("침대", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("태블릿", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("IMG_025 화장실: 샤워기/샤워볼 각각 correct, 서로 별개 concept 유지, 기존 정답 유지", () => {
    const m = mergeV5BeginnerLexicon("IMG_025", [], {});
    expect(resolveImageWordTarget("샤워기", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("샤워볼", m.words, m.aliases, []).reason).toBe("correct");
    // 두 단어는 서로 별개 concept → 서로 duplicate 아님
    expect(resolveImageWordTarget("샤워볼", m.words, m.aliases, ["샤워기"]).reason).toBe("correct");
    expect(resolveImageWordTarget("샤워기", m.words, m.aliases, ["샤워볼"]).reason).toBe("correct");
    // 기존 정답 유지
    expect(resolveImageWordTarget("화장실", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("칫솔", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("치약", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("세면대", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("샤워부스", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("변기", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("수건", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("absent noun 회귀: 호랑이는 세 IMG에서 모두 wrong", () => {
    for (const img of ["IMG_037", "IMG_042", "IMG_025"]) {
      const m = mergeV5BeginnerLexicon(img, [], {});
      expect(resolveImageWordTarget("호랑이", m.words, m.aliases, []).reason).toBe("wrong");
    }
  });

  it("전역 비확장 검증: 코트/가운/샤워기는 다른 IMG로 확장되지 않음", () => {
    // 코트는 IMG_037과 IMG_035(옷가게, 트렌치코트 alias)에서만 → IMG_001에서 wrong
    const m1 = mergeV5BeginnerLexicon("IMG_001", [], {});
    expect(resolveImageWordTarget("코트", m1.words, m1.aliases, []).reason).toBe("wrong");
    // 가운은 IMG_042와 IMG_007(병원, 가운)에서만 → IMG_009에서 wrong
    const m9 = mergeV5BeginnerLexicon("IMG_009", [], {});
    expect(resolveImageWordTarget("가운", m9.words, m9.aliases, []).reason).toBe("wrong");
    // 샤워기는 IMG_025 전용 → IMG_013에서 wrong
    const m13 = mergeV5BeginnerLexicon("IMG_013", [], {});
    expect(resolveImageWordTarget("샤워기", m13.words, m13.aliases, []).reason).toBe("wrong");
    // 환자복은 IMG_042 전용 → IMG_007에서 wrong
    const m7 = mergeV5BeginnerLexicon("IMG_007", [], {});
    expect(resolveImageWordTarget("환자복", m7.words, m7.aliases, []).reason).toBe("wrong");
    // 수술복은 IMG_042 전용 → IMG_034에서 wrong
    const m34 = mergeV5BeginnerLexicon("IMG_034", [], {});
    expect(resolveImageWordTarget("수술복", m34.words, m34.aliases, []).reason).toBe("wrong");
    // 샤워볼은 IMG_025 전용 → IMG_007에서 wrong
    expect(resolveImageWordTarget("샤워볼", m7.words, m7.aliases, []).reason).toBe("wrong");
  });
});