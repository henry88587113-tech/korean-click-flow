import { describe, expect, it } from "vitest";
import { mergeV5BeginnerLexicon } from "../../base44/shared/imageWordV5BeginnerLexicon";
import { normalizeImageWordTypingQuestion, resolveImageWordTarget } from "../lib/imageWordTypingUtils";

describe("V5 beginner fast dictionary", () => {
  it("supplements post-office image with 우체국/소포 without Vision", () => {
    const merged = mergeV5BeginnerLexicon("IMG_045", ["상자", "직원"], {});
    expect(merged.words).toContain("우체국");
    expect(resolveImageWordTarget("우체국", merged.words, merged.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("소포", merged.words, merged.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("택배", merged.words, merged.aliases, []).reason).toBe("correct");
  });

  it("supplements hospital scene with 병원/병실", () => {
    const merged = mergeV5BeginnerLexicon("IMG_034", ["휠체어"], {});
    expect(resolveImageWordTarget("병원", merged.words, merged.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("병실", merged.words, merged.aliases, []).reason).toBe("correct");
  });

  it("applies supplemental lexicon only to V5 batches", () => {
    const v5 = normalizeImageWordTypingQuestion({
      question_code: "iwt_v5_img_045_beginner",
      source_batch_code: "IMAGE_WORD_TYPING_V5_BEGINNER",
      common_image_key: "IMG_045",
      image_url: "https://example.com/45.png",
      target_word_count: 4,
      words: ["상자", "직원", "모니터", "봉투"],
      aliases: {},
    });
    expect(v5.words).toContain("우체국");
    expect(v5.words).toContain("소포");

    const legacy = normalizeImageWordTypingQuestion({
      question_code: "legacy-1",
      source_batch_code: "LEGACY_IMAGE_BATCH",
      common_image_key: "IMG_045",
      image_url: "https://example.com/legacy.png",
      target_word_count: 4,
      words: ["상자", "직원", "모니터", "봉투"],
      aliases: {},
    });
    expect(legacy.words).not.toContain("우체국");
    expect(legacy.words).not.toContain("소포");
  });

  it("collapses supplemental synonyms into one concept when base pool already has an alias form", () => {
    const merged = mergeV5BeginnerLexicon("IMG_012", ["여행가방"], {});
    expect(merged.words).toContain("여행가방");
    expect(merged.words).not.toContain("캐리어");
    expect(merged.aliases["여행가방"]).toContain("캐리어");
    const first = resolveImageWordTarget("여행가방", merged.words, merged.aliases, []);
    expect(first.reason).toBe("correct");
    const duplicate = resolveImageWordTarget("캐리어", merged.words, merged.aliases, [first.target]);
    expect(duplicate.reason).toBe("duplicate");
  });

  it("keeps four-success completion semantics independent from pool size", () => {
    const q = normalizeImageWordTypingQuestion({
      question_code: "iwt_v5_img_045_beginner",
      source_batch_code: "IMAGE_WORD_TYPING_V5_BEGINNER",
      common_image_key: "IMG_045",
      image_url: "https://example.com/45.png",
      target_word_count: 4,
      words: ["상자", "직원", "모니터", "봉투"],
      aliases: {},
    });
    expect(q.words.length).toBeGreaterThan(4);
    expect(q.target_word_count).toBe(4);
  });
  it("applies V5 lexicon when question_code is V5 even if source_batch_code uses a runtime code", () => {
    const q = normalizeImageWordTypingQuestion({
      question_code: "iwt_v5_img_013_beginner",
      source_batch_code: "runtime-material-batch-013",
      common_image_key: "IMG_013",
      image_url: "https://example.com/13.png",
      target_word_count: 4,
      words: ["빨래", "수건", "세제", "바구니"],
      aliases: {},
    });
    expect(resolveImageWordTarget("세탁기", q.words, q.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("드럼세탁기", q.words, q.aliases, []).reason).toBe("correct");
  });

  it("accepts beach water vocabulary as a separate visible concept", () => {
    const merged = mergeV5BeginnerLexicon("IMG_032", ["바다", "파라솔", "선글라스", "모래"], {});
    expect(resolveImageWordTarget("바닷물", merged.words, merged.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("해수", merged.words, merged.aliases, []).reason).toBe("correct");
    const sea = resolveImageWordTarget("바다", merged.words, merged.aliases, []);
    expect(sea.reason).toBe("correct");
    const seawater = resolveImageWordTarget("바닷물", merged.words, merged.aliases, [sea.target]);
    expect(seawater.reason).toBe("correct");
  });

  it("accepts natural beginner variants such as 사람들/과일들 without extra concept points", () => {
    const crossing = mergeV5BeginnerLexicon("IMG_015", ["횡단보도", "여자", "사람", "신호등"], {});
    expect(resolveImageWordTarget("횡단보도", crossing.words, crossing.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("여자", crossing.words, crossing.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("사람들", crossing.words, crossing.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("신호등", crossing.words, crossing.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("횡당보도", crossing.words, crossing.aliases, []).reason).toBe("wrong");

    const market = mergeV5BeginnerLexicon("IMG_019", ["과일", "사람"], {});
    const fruit = resolveImageWordTarget("과일", market.words, market.aliases, []);
    expect(fruit.reason).toBe("correct");
    const fruitPlural = resolveImageWordTarget("과일들", market.words, market.aliases, [fruit.target]);
    expect(fruitPlural.reason).toBe("duplicate");
  });

  it("keeps plural/person variants deterministic and Vision-free through the merged pool", () => {
    const merged = mergeV5BeginnerLexicon("IMG_038", ["사람", "과일", "채소", "상자"], {});
    for (const word of ["사람들", "과일들", "채소들", "상자들"]) {
      expect(resolveImageWordTarget(word, merged.words, merged.aliases, []).reason).toBe("correct");
    }
  });

});
