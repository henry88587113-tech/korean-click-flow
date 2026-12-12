import { describe, it, expect } from "vitest";
import { inspectVerbTypingCsvText } from "@/lib/verbTypingCsvPreview";

const NORMAL_CSV = [
  "game_type,language,level_group,tense,prompt,prompt_translation,answer,answer_translation,verb_base,accepted_answers,is_active,set_no,id",
  "verb_typing,korean,beginner,base,가다,to go,가다,to go,가다,,true,1,1",
  "verb_typing,korean,beginner,base,먹다,to eat,먹다,to eat,먹다,,true,1,2",
  "verb_typing,korean,beginner,base,보다,to see,보다,to see,보다,,true,1,3",
  "verb_typing,korean,beginner,base,읽다,to read,읽다,to read,읽다,,true,1,4",
  "verb_typing,korean,intermediate_advanced,present,가다,he goes,간다,he goes,가다,간다||가요,true,2,5",
  "verb_typing,korean,intermediate_advanced,present,먹다,she eats,먹는다,she eats,먹다,먹는다||먹어요,true,2,6",
  "verb_typing,korean,intermediate_advanced,past,가다,he went,갔다,he went,가다,갔다,true,3,7",
  "verb_typing,korean,intermediate_advanced,past,먹다,she ate,먹었다,she ate,먹다,먹었다,true,3,8",
  "verb_typing,korean,intermediate_advanced,future,가다,he will go,갈 것이다,he will go,가다,갈 것이다||갈 거다,true,4,9",
  "verb_typing,korean,intermediate_advanced,future,먹다,she will eat,먹을 것이다,she will eat,먹다,먹을 것이다||먹을 거다,true,4,10",
].join("\n");

const ERROR_CSV = [
  "game_type,language,level_group,tense,prompt,answer,verb_base,is_active",
  "typing,korean,beginner,base,가다,가다,가다,true",
  "verb_typing,spanish,beginner,base,가다,가다,가다,true",
  "verb_typing,korean,beginner,conditional,가다,가다,가다,true",
  "verb_typing,korean,beginner,base,,가다,가다,true",
  "verb_typing,korean,beginner,base,가다,,가다,true",
  "verb_typing,korean,beginner,base,가다,가다,,true",
  "verb_typing,korean,beginner,base,가다,가다,가다,false",
].join("\n");

const MISSING_LEVEL_CSV = [
  "game_type,language,tense,prompt,answer,verb_base,is_active",
  "verb_typing,korean,base,가다,가다,가다,true",
].join("\n");

describe("inspectVerbTypingCsvText - 정상 CSV", () => {
  it("10행 모두 정상으로 검사한다", () => {
    const result = inspectVerbTypingCsvText(NORMAL_CSV);
    expect(result.ok).toBe(true);
    expect(result.totalRows).toBe(10);
    expect(result.validRows).toBe(10);
    expect(result.errorRows).toBe(0);
    expect(result.errors).toHaveLength(0);
  });

  it("intermediate_advanced 경고를 표시한다", () => {
    const result = inspectVerbTypingCsvText(NORMAL_CSV);
    expect(result.hasIntermediateAdvancedWarning).toBe(true);
  });

  it("허용 시제(base/present/past/future)를 인정한다", () => {
    const result = inspectVerbTypingCsvText(NORMAL_CSV);
    const tenses = result.rows.map((r) => r.tense).sort();
    expect(tenses).toEqual(["base", "base", "base", "base", "future", "future", "past", "past", "present", "present"]);
  });
});

describe("inspectVerbTypingCsvText - 오류 CSV", () => {
  it("오류 행 수를 집계한다", () => {
    const result = inspectVerbTypingCsvText(ERROR_CSV);
    expect(result.ok).toBe(false);
    expect(result.totalRows).toBe(7);
    expect(result.errorRows).toBe(7);
    expect(result.validRows).toBe(0);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it("game_type이 verb_typing이 아니면 오류", () => {
    const result = inspectVerbTypingCsvText(ERROR_CSV);
    expect(result.errors.some((e) => e.message.includes("verb_typing이 아닙니다"))).toBe(true);
  });

  it("허용되지 않은 language/tense를 오류로 처리한다", () => {
    const result = inspectVerbTypingCsvText(ERROR_CSV);
    expect(result.errors.some((e) => e.message.includes("language가 올바르지 않습니다"))).toBe(true);
    expect(result.errors.some((e) => e.message.includes("tense가 올바르지 않습니다"))).toBe(true);
  });

  it("빈 prompt/answer/verb_base를 오류로 처리한다", () => {
    const result = inspectVerbTypingCsvText(ERROR_CSV);
    expect(result.errors.some((e) => e.message.includes("prompt가 비어 있습니다"))).toBe(true);
    expect(result.errors.some((e) => e.message.includes("answer가 비어 있습니다"))).toBe(true);
    expect(result.errors.some((e) => e.message.includes("verb_base가 비어 있습니다"))).toBe(true);
  });

  it("is_active가 true가 아니면 오류", () => {
    const result = inspectVerbTypingCsvText(ERROR_CSV);
    expect(result.errors.some((e) => e.message.includes("is_active가 true가 아닙니다"))).toBe(true);
  });
});

describe("inspectVerbTypingCsvText - 헤더 검사", () => {
  it("level_group/difficulty 둘 다 없으면 헤더 오류", () => {
    const result = inspectVerbTypingCsvText(MISSING_LEVEL_CSV);
    expect(result.errors.some((e) => e.message.includes("level_group 또는 difficulty 헤더 중 하나가 필요합니다"))).toBe(true);
  });
});