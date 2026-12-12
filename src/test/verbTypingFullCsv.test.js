import { describe, it, expect } from "vitest";
import {
  validateVerbTypingRow,
  analyzeFile,
  dryRunVerbTypingUpload,
  VERB_TYPING_CSV_HEADERS,
} from "@/lib/verbTypingFullCsvUtils";
import {
  validateVerbTypingRows,
  buildVerbTypingQuestionRecords,
} from "../../base44/shared/verbTypingSampleImport.ts";

/**
 * 신규 한국어 Verb Typing 교재(7개 CSV, 800문항) Importer Dry-run 검증.
 * - difficulty(beginner/intermediate/advanced) 분리 저장
 * - intermediate/advanced를 intermediate_advanced로 합치지 않음
 * - accepted_answers = answer 단일 정답 정책 보존
 * - 실제 DB WRITE 없이 Dry-run만 검증
 */

function buildDiffCsv({ difficulty, tense, count, language = "korean" }) {
  const headers = VERB_TYPING_CSV_HEADERS.join(",");
  const rows = [];
  for (let i = 1; i <= count; i++) {
    const id = `MVT-${difficulty.toUpperCase().slice(0, 1)}-${tense.toUpperCase().slice(0, 4)}-${String(i).padStart(3, "0")}`;
    const prompt = `prompt ${i} (${tense})`;
    const ans = `answer ${i}`;
    rows.push([
      id, "verb_typing", language, difficulty, tense,
      prompt, `${prompt} tr`, ans, `${ans} tr`, `verb${i}`, ans, "true", "1",
    ].join(","));
  }
  return [headers, ...rows].join("\n");
}

describe("validateVerbTypingRow - difficulty 스키마", () => {
  it("difficulty=beginner → VALID", () => {
    const r = { game_type: "verb_typing", language: "korean", difficulty: "beginner", tense: "base", prompt: "가다", prompt_translation: "to go", answer: "가다", verb_base: "가다", is_active: "true", set_no: "1" };
    expect(validateVerbTypingRow(r).valid).toBe(true);
  });
  it("difficulty=intermediate → VALID", () => {
    const r = { game_type: "verb_typing", language: "korean", difficulty: "intermediate", tense: "present", prompt: "go (present)", prompt_translation: "가고 있어요", answer: "가고 있어요", verb_base: "가다", is_active: "true", set_no: "1" };
    expect(validateVerbTypingRow(r).valid).toBe(true);
  });
  it("difficulty=advanced → VALID", () => {
    const r = { game_type: "verb_typing", language: "korean", difficulty: "advanced", tense: "past", prompt: "go up (past)", prompt_translation: "올라갔어요", answer: "올라갔어요", verb_base: "올라가다", is_active: "true", set_no: "1" };
    expect(validateVerbTypingRow(r).valid).toBe(true);
  });
  it("difficulty=intermediate_advanced → INVALID (신규 구조 미사용)", () => {
    const r = { game_type: "verb_typing", language: "korean", difficulty: "intermediate_advanced", tense: "present", prompt: "go", prompt_translation: "가고 있어요", answer: "가고 있어요", verb_base: "가다", is_active: "true", set_no: "1" };
    const v = validateVerbTypingRow(r);
    expect(v.valid).toBe(false);
    expect(v.errors.some((e) => e.includes("difficulty"))).toBe(true);
  });
  it("level_group/difficulty 둘 다 없으면 INVALID", () => {
    const r = { game_type: "verb_typing", language: "korean", tense: "base", prompt: "가다", prompt_translation: "to go", answer: "가다", verb_base: "가다", is_active: "true", set_no: "1" };
    const v = validateVerbTypingRow(r);
    expect(v.valid).toBe(false);
    expect(v.errors.some((e) => e.includes("level_group 또는 difficulty"))).toBe(true);
  });
});

describe("analyzeFile - 난이도별 Dry-run", () => {
  it("beginner 200행 → 200 valid, difficulty=beginner", () => {
    const csv = buildDiffCsv({ difficulty: "beginner", tense: "base", count: 200 });
    const a = analyzeFile({ fileName: "beginner.csv", csvText: csv });
    expect(a.ok).toBe(true);
    expect(a.validRows).toBe(200);
    expect(a.errorRows).toBe(0);
    expect(a.entries).toHaveLength(1);
    expect(a.entries[0].difficulty).toBe("beginner");
    expect(a.entries[0].material_code).toBe("verb_typing_korean_beginner_base");
  });
  it("intermediate present 100 → 100 valid", () => {
    const a = analyzeFile({ fileName: "i_present.csv", csvText: buildDiffCsv({ difficulty: "intermediate", tense: "present", count: 100 }) });
    expect(a.validRows).toBe(100);
    expect(a.entries[0].difficulty).toBe("intermediate");
    expect(a.entries[0].material_code).toBe("verb_typing_korean_intermediate_present");
  });
  it("intermediate past 100 → 100 valid", () => {
    const a = analyzeFile({ fileName: "i_past.csv", csvText: buildDiffCsv({ difficulty: "intermediate", tense: "past", count: 100 }) });
    expect(a.validRows).toBe(100);
    expect(a.entries[0].material_code).toBe("verb_typing_korean_intermediate_past");
  });
  it("intermediate future 100 → 100 valid", () => {
    const a = analyzeFile({ fileName: "i_future.csv", csvText: buildDiffCsv({ difficulty: "intermediate", tense: "future", count: 100 }) });
    expect(a.validRows).toBe(100);
    expect(a.entries[0].material_code).toBe("verb_typing_korean_intermediate_future");
  });
  it("advanced present 100 → 100 valid", () => {
    const a = analyzeFile({ fileName: "a_present.csv", csvText: buildDiffCsv({ difficulty: "advanced", tense: "present", count: 100 }) });
    expect(a.validRows).toBe(100);
    expect(a.entries[0].difficulty).toBe("advanced");
    expect(a.entries[0].material_code).toBe("verb_typing_korean_advanced_present");
  });
  it("advanced past 100 → 100 valid", () => {
    const a = analyzeFile({ fileName: "a_past.csv", csvText: buildDiffCsv({ difficulty: "advanced", tense: "past", count: 100 }) });
    expect(a.validRows).toBe(100);
    expect(a.entries[0].material_code).toBe("verb_typing_korean_advanced_past");
  });
  it("advanced future 100 → 100 valid", () => {
    const a = analyzeFile({ fileName: "a_future.csv", csvText: buildDiffCsv({ difficulty: "advanced", tense: "future", count: 100 }) });
    expect(a.validRows).toBe(100);
    expect(a.entries[0].material_code).toBe("verb_typing_korean_advanced_future");
  });
});

describe("dryRunVerbTypingUpload - 7개 파일 800/800", () => {
  it("총 800 valid, 0 invalid, expectedQuestionBank 800, intermediate/advanced 분리", () => {
    const files = [
      { fileName: "b.csv", csvText: buildDiffCsv({ difficulty: "beginner", tense: "base", count: 200 }) },
      { fileName: "ip.csv", csvText: buildDiffCsv({ difficulty: "intermediate", tense: "present", count: 100 }) },
      { fileName: "ipa.csv", csvText: buildDiffCsv({ difficulty: "intermediate", tense: "past", count: 100 }) },
      { fileName: "if.csv", csvText: buildDiffCsv({ difficulty: "intermediate", tense: "future", count: 100 }) },
      { fileName: "ap.csv", csvText: buildDiffCsv({ difficulty: "advanced", tense: "present", count: 100 }) },
      { fileName: "apa.csv", csvText: buildDiffCsv({ difficulty: "advanced", tense: "past", count: 100 }) },
      { fileName: "af.csv", csvText: buildDiffCsv({ difficulty: "advanced", tense: "future", count: 100 }) },
    ];
    const r = dryRunVerbTypingUpload(files, []);
    expect(r.totalRows).toBe(800);
    expect(r.validRows).toBe(800);
    expect(r.errorRows).toBe(0);
    expect(r.expectedQuestionBank).toBe(800);
    expect(r.expectedBatch).toBe(7);
    expect(r.duplicates).toBe(0);
    expect(r.existingConflicts).toBe(0);
    const codes = r.analyses.flatMap((a) => a.entries.map((e) => e.material_code));
    expect(codes).toContain("verb_typing_korean_beginner_base");
    expect(codes).toContain("verb_typing_korean_intermediate_present");
    expect(codes).toContain("verb_typing_korean_intermediate_past");
    expect(codes).toContain("verb_typing_korean_intermediate_future");
    expect(codes).toContain("verb_typing_korean_advanced_present");
    expect(codes).toContain("verb_typing_korean_advanced_past");
    expect(codes).toContain("verb_typing_korean_advanced_future");
    expect(codes.some((c) => c.includes("intermediate_advanced"))).toBe(false);
  });
});

describe("difficulty 보존 매핑 (QuestionBank record + accepted_answers)", () => {
  it("buildVerbTypingQuestionRecords 가 difficulty를 그대로 보존하고 accepted_answers=answer를 유지한다", () => {
    const rows = [
      { game_type: "verb_typing", language: "korean", difficulty: "intermediate", tense: "present", prompt: "go (present)", prompt_translation: "가고 있어요", answer: "가고 있어요", answer_translation: "go (present)", verb_base: "가다", accepted_answers: "가고 있어요", is_active: "true", set_no: "1", id: "1" },
      { game_type: "verb_typing", language: "korean", difficulty: "intermediate", tense: "present", prompt: "eat (present)", prompt_translation: "먹고 있어요", answer: "먹고 있어요", answer_translation: "eat (present)", verb_base: "먹다", accepted_answers: "먹고 있어요", is_active: "true", set_no: "1", id: "2" },
    ];
    const v = validateVerbTypingRows(rows, { language: "korean", difficulty: "intermediate" });
    expect(v.valid).toBe(true);
    const recs = buildVerbTypingQuestionRecords(v.normalized, { materialCode: "verb_typing_korean_intermediate_present", version: 1 });
    expect(recs).toHaveLength(2);
    expect(recs.every((r) => r.difficulty === "intermediate")).toBe(true);
    expect(recs[0].secret_answer_payload.correct_answer).toBe("가고 있어요");
    expect(recs[0].secret_answer_payload.accepted_answers).toEqual(["가고 있어요"]);
    expect(recs[0].public_payload.verb_prompt).toBe("go (present)");
    expect(recs[0].public_payload.requested_form).toBe("present");
    expect(recs[0].public_payload.verb_base).toBe("가다");
  });
});