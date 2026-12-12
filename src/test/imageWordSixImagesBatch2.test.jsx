import { describe, expect, it } from "vitest";
import { mergeV5BeginnerLexicon } from "../../base44/shared/imageWordV5BeginnerLexicon";
import { resolveImageWordTarget } from "../lib/imageWordTypingUtils";

// 사용자가 지정한 6개 이미지(IMG_048/047/001/036/024/009) 추가 어휘 검증.
// 기존 정답 유지 + 신규 단어 correct/duplicate + 동일 concept 중복 점수 방지.

describe("사용자 지정 6개 이미지 추가 어휘 검증 (batch2)", () => {
  it("IMG_048 경찰서: 방탄조끼/방탄복 duplicate, 기존 정답 유지", () => {
    const m = mergeV5BeginnerLexicon("IMG_048", [], {});
    expect(resolveImageWordTarget("방탄조끼", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("방탄복", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("방탄복", m.words, m.aliases, ["전술조끼"]).reason).toBe("duplicate");
    expect(resolveImageWordTarget("방탄조끼", m.words, m.aliases, ["전술조끼"]).reason).toBe("duplicate");
    // 기존 정답 유지
    expect(resolveImageWordTarget("경찰서", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("경찰관", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("전술조끼", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("CCTV", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("헬멧", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("IMG_047 공항: 신발 correct, 기존 정답 유지", () => {
    const m = mergeV5BeginnerLexicon("IMG_047", [], {});
    expect(resolveImageWordTarget("신발", m.words, m.aliases, []).reason).toBe("correct");
    // 기존 정답 유지
    expect(resolveImageWordTarget("공항", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("직원", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("비행기", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("캐리어", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("IMG_001 은행: 할아버지 correct, 펜/볼펜 duplicate(필기구), 기존 정답 유지", () => {
    const m = mergeV5BeginnerLexicon("IMG_001", [], {});
    expect(resolveImageWordTarget("할아버지", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("펜", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("볼펜", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("볼펜", m.words, m.aliases, ["필기구"]).reason).toBe("duplicate");
    expect(resolveImageWordTarget("펜", m.words, m.aliases, ["필기구"]).reason).toBe("duplicate");
    // 기존 정답 유지
    expect(resolveImageWordTarget("은행", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("직원", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("필기구", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("서류", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("ATM", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("IMG_036 선물가게: 디퓨저/방향제 duplicate, 편지 correct, 기존 정답 유지", () => {
    const m = mergeV5BeginnerLexicon("IMG_036", [], {});
    expect(resolveImageWordTarget("디퓨저", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("방향제", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("방향제", m.words, m.aliases, ["디퓨저"]).reason).toBe("duplicate");
    expect(resolveImageWordTarget("편지", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("편지", m.words, m.aliases, ["카드"]).reason).toBe("duplicate");
    // 기존 정답 유지
    expect(resolveImageWordTarget("선물가게", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("선물상자", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("인형", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("카드", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("향초", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("IMG_024 마트: 양배추 correct, 기존 정답 유지", () => {
    const m = mergeV5BeginnerLexicon("IMG_024", [], {});
    expect(resolveImageWordTarget("양배추", m.words, m.aliases, []).reason).toBe("correct");
    // 기존 정답 유지
    expect(resolveImageWordTarget("마트", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("계산대", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("쇼핑카트", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("과일", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("채소", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("IMG_009 식당: 남자애 correct, 김치 correct, 직원 correct, 된장찌개 미추가, 기존 정답 유지", () => {
    const m = mergeV5BeginnerLexicon("IMG_009", [], {});
    expect(resolveImageWordTarget("남자애", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("남자애", m.words, m.aliases, ["아이"]).reason).toBe("duplicate");
    expect(resolveImageWordTarget("김치", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("직원", m.words, m.aliases, []).reason).toBe("correct");
    // 된장찌개는 scene facts 근거 부족으로 미추가
    expect(resolveImageWordTarget("된장찌개", m.words, m.aliases, []).reason).toBe("wrong");
    // 기존 정답 유지
    expect(resolveImageWordTarget("식당", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("아이", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("음식", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("반찬", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("불판", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("absent noun 회귀: 호랑이는 모든 IMG에서 wrong", () => {
    for (const img of ["IMG_048", "IMG_047", "IMG_001", "IMG_036", "IMG_024", "IMG_009"]) {
      const m = mergeV5BeginnerLexicon(img, [], {});
      expect(resolveImageWordTarget("호랑이", m.words, m.aliases, []).reason).toBe("wrong");
    }
  });

  it("전역 비확장 검증: 할아버지/편지/된장찌개/신발/양배추/방탄조끼는 다른 IMG로 확장되지 않음", () => {
    // 할아버지는 IMG_001(은행) 전용 → 다른 곳에서 wrong
    const m9 = mergeV5BeginnerLexicon("IMG_009", [], {});
    expect(resolveImageWordTarget("할아버지", m9.words, m9.aliases, []).reason).toBe("wrong");
    // 편지는 IMG_036(선물가게) 전용 → IMG_045(우체국)에는 편지가 기존에 있으므로 correct여야 함
    const m45 = mergeV5BeginnerLexicon("IMG_045", [], {});
    expect(resolveImageWordTarget("편지", m45.words, m45.aliases, []).reason).toBe("correct");
    // 편지가 IMG_024(마트)로 확장되지 않음
    const m24 = mergeV5BeginnerLexicon("IMG_024", [], {});
    expect(resolveImageWordTarget("편지", m24.words, m24.aliases, []).reason).toBe("wrong");
    // 신발은 IMG_047(공항)과 IMG_033(신발가게)에서만 → IMG_001에서 wrong
    const m1 = mergeV5BeginnerLexicon("IMG_001", [], {});
    expect(resolveImageWordTarget("신발", m1.words, m1.aliases, []).reason).toBe("wrong");
    // 양배추는 IMG_024 전용 → IMG_019에서 wrong
    const m19 = mergeV5BeginnerLexicon("IMG_019", [], {});
    expect(resolveImageWordTarget("양배추", m19.words, m19.aliases, []).reason).toBe("wrong");
    // 방탄조끼는 IMG_048 전용 → IMG_009에서 wrong
    expect(resolveImageWordTarget("방탄조끼", m9.words, m9.aliases, []).reason).toBe("wrong");
  });
});