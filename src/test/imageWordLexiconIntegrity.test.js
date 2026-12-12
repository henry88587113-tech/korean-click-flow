import { describe, expect, it } from "vitest";
import { mergeV5BeginnerLexicon, getV5BeginnerLexicon } from "../../base44/shared/imageWordV5BeginnerLexicon";
import { resolveImageWordTarget } from "../lib/imageWordTypingUtils";

// IMG_001~IMG_048 전체 lexicon 무결성 + 기존 정답 회귀 검사.
// lexicon 보강으로 인해 기존에 정답이던 단어가 오답으로 바뀌면 안 된다.
// duplicate canonical key, invalid alias, 빈 canonical, 동일 이미지 내 normalized alias 충돌 점검.

const ALL_KEYS = Array.from({ length: 48 }, (_, i) => `IMG_${String(i + 1).padStart(3, "0")}`);

function norm(s) {
  return String(s || "").normalize("NFKC").trim().toLowerCase();
}

describe("V5 beginner lexicon 전체 48개 무결성", () => {
  it("IMG_001~IMG_048 모두 lexicon entry 존재", () => {
    for (const key of ALL_KEYS) {
      const entries = getV5BeginnerLexicon(key);
      expect(entries.length, `${key} entry 없음`).toBeGreaterThan(0);
    }
  });

  it("각 이미지 내 canonical/alias 정규화 충돌 없음", () => {
    for (const key of ALL_KEYS) {
      const entries = getV5BeginnerLexicon(key);
      const seen = new Set();
      for (const e of entries) {
        expect(e.word, `${key} 빈 canonical`).toBeTruthy();
        const nw = norm(e.word);
        expect(seen.has(nw), `${key} 중복 canonical/alias token: ${e.word}`).toBe(false);
        seen.add(nw);
        for (const a of e.aliases) {
          const na = norm(a);
          expect(seen.has(na), `${key} 중복 alias token: ${a}`).toBe(false);
          seen.add(na);
        }
      }
    }
  });

  it("merge 후에도 각 이미지 pool이 비어있지 않음", () => {
    for (const key of ALL_KEYS) {
      const m = mergeV5BeginnerLexicon(key, [], {});
      expect(m.words.length, `${key} merge pool empty`).toBeGreaterThan(0);
    }
  });
});

describe("V5 beginner lexicon 기존 정답 회귀 (샘플)", () => {
  // 보강 전후 무관하게 여전히 정답이어야 하는 대표 단어들
  const cases = [
    ["IMG_001", "은행"],
    ["IMG_002", "우체국"],
    ["IMG_003", "선생님"],
    ["IMG_004", "편의점"],
    ["IMG_007", "의사"],
    ["IMG_008", "버스"],
    ["IMG_012", "비행기"],
    ["IMG_016", "공원"],
    ["IMG_021", "버스"],
    ["IMG_032", "바다"],
    ["IMG_045", "우체국"],
    ["IMG_048", "경찰관"],
  ];
  it.each(cases)("%s → %s 여전히 correct", (key, word) => {
    const m = mergeV5BeginnerLexicon(key, [], {});
    expect(resolveImageWordTarget(word, m.words, m.aliases, []).reason).toBe("correct");
  });

  it("이미지에 없는 단어는 여전히 wrong (IMG_021 호랑이)", () => {
    const m = mergeV5BeginnerLexicon("IMG_021", [], {});
    expect(resolveImageWordTarget("호랑이", m.words, m.aliases, []).reason).toBe("wrong");
  });
});