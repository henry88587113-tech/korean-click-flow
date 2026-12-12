import { describe, expect, it } from "vitest";
import { mergeV5BeginnerLexicon } from "../../base44/shared/imageWordV5BeginnerLexicon";
import { resolveImageWordTarget } from "../lib/imageWordTypingUtils";

// IMG_021 scene facts: 노년 여성(할머니)이 좌석에 앉아 있으나 기존 lexicon에 할머니 누락.
// 본 테스트는 누락 보완 후 정답 인정 + alias duplicate + out-of-pool 오답을 검증한다.
// target_word_count, 진행 정책, 점수 로직은 건드리지 않는다.

const IMG = "IMG_021";
// 기존 DB pool에 없던 단어도 merge 후 정답으로 인정되어야 한다.
const basePool = ["버스", "승객", "좌석", "손잡이", "카드단말기"];

function merged() {
  return mergeV5BeginnerLexicon(IMG, basePool, {});
}

describe("IMG_021 beginner lexicon audit (할머니 누락 보완)", () => {
  it("버스 → correct", () => {
    const m = merged();
    expect(resolveImageWordTarget("버스", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("남성 → correct (남자 common alias)", () => {
    const m = merged();
    expect(resolveImageWordTarget("남성", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("할머니 → correct (핵심 보완 어휘)", () => {
    const m = merged();
    expect(m.words).toContain("할머니");
    expect(resolveImageWordTarget("할머니", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("책 → correct", () => {
    const m = merged();
    expect(resolveImageWordTarget("책", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("호랑이 → wrong (out-of-pool, 이미지에 없음)", () => {
    const m = merged();
    expect(resolveImageWordTarget("호랑이", m.words, m.aliases, []).reason).toBe("wrong");
  });

  it("어르신/노인 → 할머니와 같은 concept → duplicate (중복 점수 방지)", () => {
    const m = merged();
    const first = resolveImageWordTarget("할머니", m.words, m.aliases, []);
    expect(first.reason).toBe("correct");
    const alias1 = resolveImageWordTarget("어르신", m.words, m.aliases, [first.target]);
    expect(alias1.reason).toBe("duplicate");
    const alias2 = resolveImageWordTarget("노인", m.words, m.aliases, [first.target]);
    expect(alias2.reason).toBe("duplicate");
  });

  it("스마트폰/휴대폰/핸드폰 → 같은 concept (duplicate)", () => {
    const m = merged();
    const a = resolveImageWordTarget("스마트폰", m.words, m.aliases, []);
    expect(a.reason).toBe("correct");
    const b = resolveImageWordTarget("휴대폰", m.words, m.aliases, [a.target]);
    expect(b.reason).toBe("duplicate");
    const c = resolveImageWordTarget("핸드폰", m.words, m.aliases, [a.target]);
    expect(c.reason).toBe("duplicate");
  });

  it("운동화/거울/기둥 → 각각 별도 concept correct", () => {
    const m = merged();
    expect(resolveImageWordTarget("운동화", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("거울", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("기둥", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("안전봉", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("target_word_count는 lexicon 보강과 무관 (게임 규칙 불변)", () => {
    const m = merged();
    // lexicon 크기가 커져도 본 테스트는 pool 크기만 확인; target_word_count는 런너 설정값.
    expect(m.words.length).toBeGreaterThan(basePool.length);
  });
});