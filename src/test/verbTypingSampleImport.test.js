import { describe, it, expect } from "vitest";
import {
  VERB_TYPING_SAMPLE_MATERIAL_CODE,
  validateVerbTypingRows,
  buildVerbTypingQuestionRecords,
  buildVerbTypingQuestionSetRecord,
  computeBatchChecksum,
} from "../../base44/shared/verbTypingSampleImport.ts";
import { VERB_TYPING_SAMPLE_ROWS } from "@/lib/verbTypingSampleData";

const hasCrypto =
  typeof globalThis !== "undefined" &&
  globalThis.crypto &&
  typeof globalThis.crypto.subtle?.digest === "function";

describe("validateVerbTypingRows - 한국어 초급 샘플 10문항", () => {
  it("10행 모두 정상이고 korean/beginner/base 로 검증한다", () => {
    const result = validateVerbTypingRows(VERB_TYPING_SAMPLE_ROWS, {
      language: "korean",
      difficulty: "beginner",
    });
    expect(result.valid).toBe(true);
    expect(result.errorRows).toBe(0);
    expect(result.normalized).toHaveLength(10);
    expect(result.normalized.every((r) => r.game_type === "verb_typing")).toBe(true);
    expect(result.normalized.every((r) => r.language === "korean")).toBe(true);
    expect(result.normalized.every((r) => r.difficulty === "beginner")).toBe(true);
    expect(result.normalized.every((r) => r.tense === "base")).toBe(true);
  });

  it("잘못된 game_type / language / tense / 빈 필드를 오류로 처리한다", () => {
    const bad = [
      { game_type: "typing", language: "korean", level_group: "beginner", tense: "base", prompt: "가다", answer: "가다", verb_base: "가다", is_active: "true" },
      { game_type: "verb_typing", language: "english", level_group: "beginner", tense: "base", prompt: "먹다", answer: "먹다", verb_base: "먹다", is_active: "true" },
      { game_type: "verb_typing", language: "korean", level_group: "beginner", tense: "conditional", prompt: "보다", answer: "보다", verb_base: "보다", is_active: "true" },
      { game_type: "verb_typing", language: "korean", level_group: "beginner", tense: "base", prompt: "", answer: "읽다", verb_base: "읽다", is_active: "true" },
      { game_type: "verb_typing", language: "korean", level_group: "beginner", tense: "base", prompt: "쓰다", answer: "", verb_base: "쓰다", is_active: "true" },
      { game_type: "verb_typing", language: "korean", level_group: "beginner", tense: "base", prompt: "듣다", answer: "듣다", verb_base: "", is_active: "true" },
      { game_type: "verb_typing", language: "korean", level_group: "beginner", tense: "base", prompt: "살다", answer: "살다", verb_base: "살다", is_active: "false" },
    ];
    const result = validateVerbTypingRows(bad, { language: "korean", difficulty: "beginner" });
    expect(result.valid).toBe(false);
    expect(result.errorRows).toBe(7);
    expect(result.errors.some((e) => e.message.includes("verb_typing이 아닙니다"))).toBe(true);
    expect(result.errors.some((e) => e.message.includes("language가 korean이 아닙니다"))).toBe(true);
    expect(result.errors.some((e) => e.message.includes("tense가 올바르지 않습니다"))).toBe(true);
    expect(result.errors.some((e) => e.message.includes("prompt가 비어 있습니다"))).toBe(true);
    expect(result.errors.some((e) => e.message.includes("answer가 비어 있습니다"))).toBe(true);
    expect(result.errors.some((e) => e.message.includes("verb_base가 비어 있습니다"))).toBe(true);
    expect(result.errors.some((e) => e.message.includes("is_active가 true가 아닙니다"))).toBe(true);
  });
});

describe("buildVerbTypingQuestionRecords", () => {
  it("10개 QuestionBank 레코드를 생성하고 필드 매핑을 적용한다", () => {
    const validation = validateVerbTypingRows(VERB_TYPING_SAMPLE_ROWS, {
      language: "korean",
      difficulty: "beginner",
    });
    const records = buildVerbTypingQuestionRecords(validation.normalized, {
      materialCode: VERB_TYPING_SAMPLE_MATERIAL_CODE,
      version: 1,
    });
    expect(records).toHaveLength(10);
    expect(records[0].question_code).toBe("verb_typing_korean_beginner_0001");
    expect(records[0].question_revision_key).toBe("verb_typing_korean_beginner_0001|1");
    expect(records[0].public_payload.verb_prompt).toBe("가다");
    expect(records[0].public_payload.requested_form).toBe("base");
    expect(records[0].public_payload.verb_base).toBe("가다");
    expect(records[0].public_payload.prompt_translation).toBe("to go");
    expect(records[0].public_payload.answer_translation).toBe("to go");
    expect(records[0].secret_answer_payload.correct_answer).toBe("가다");
    expect(records[0].secret_answer_payload.accepted_answers).toContain("가다");
    expect(records[0].secret_answer_payload.normalization_policy).toBe("text_nfkc_ignore_spaces");
    expect(records[0].scoring_policy).toBe("text_normalize");
    expect(records[0].hashRecord).toBeDefined();
  });
});

describe("buildVerbTypingQuestionSetRecord", () => {
  it("10문제 세트, max_score 1000, max_points 100씩 생성", () => {
    const validation = validateVerbTypingRows(VERB_TYPING_SAMPLE_ROWS, {
      language: "korean",
      difficulty: "beginner",
    });
    const records = buildVerbTypingQuestionRecords(validation.normalized, {
      materialCode: VERB_TYPING_SAMPLE_MATERIAL_CODE,
      version: 1,
    });
    const set = buildVerbTypingQuestionSetRecord(records, {
      materialCode: VERB_TYPING_SAMPLE_MATERIAL_CODE,
      version: 1,
      language: "korean",
      difficulty: "beginner",
    });
    expect(set.question_set_code).toBe("verb_typing_korean_beginner_set_001");
    expect(set.total_questions).toBe(10);
    expect(set.max_score).toBe(1000);
    expect(set.ordered_question_refs).toHaveLength(10);
    expect(set.ordered_question_refs[0].position).toBe(1);
    expect(set.ordered_question_refs[0].max_points).toBe(100);
    expect(set.ordered_question_refs[9].position).toBe(10);
  });
});

const checksumSuite = hasCrypto ? describe : describe.skip;
checksumSuite("computeBatchChecksum", () => {
  it("동일 입력에 대해 동일 64자리 hex 해시를 반환한다", async () => {
    const validation = validateVerbTypingRows(VERB_TYPING_SAMPLE_ROWS, {
      language: "korean",
      difficulty: "beginner",
    });
    const a = await computeBatchChecksum(validation.normalized);
    const b = await computeBatchChecksum(validation.normalized);
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });
});