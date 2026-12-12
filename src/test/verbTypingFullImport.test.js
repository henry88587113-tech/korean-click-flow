import { describe, it, expect } from "vitest";
import {
  validateVerbTypingRows,
  buildVerbTypingQuestionRecords,
  computeBatchChecksum,
} from "../../base44/shared/verbTypingSampleImport.ts";

/**
 * Verb Typing 한국어 신규 800문항 Full Import 백엔드가 사용하는
 * 공유 매핑/검증 로직(verbTypingSampleImport.ts)의 회귀 테스트.
 *
 * 주의: 백엔드 HTTP 핸들러 자체(base44 SDK 의존)는 vitest에서 실행하지 않는다.
 * dry_run=true에서 DB write 0 / 중복 파일 차단 등은 test_backend_function로 검증한다.
 * 이 파일은 순수 매핑/검증 로직만 검증한다.
 */

function makeRow(i, { difficulty, tense }) {
  return {
    game_type: "verb_typing",
    language: "korean",
    difficulty,
    tense,
    prompt: `prompt ${i}`,
    prompt_translation: `pt ${i}`,
    answer: `answer ${i}`,
    answer_translation: `at ${i}`,
    verb_base: `verb${i}`,
    accepted_answers: `answer ${i}`,
    is_active: "true",
    set_no: "1",
    id: String(i),
  };
}
function makeRows(n, meta) {
  return Array.from({ length: n }, (_, i) => makeRow(i + 1, meta));
}

describe("validateVerbTypingRows - Full Import (maxRows 1000)", () => {
  it("beginner 200행 → valid", () => {
    const v = validateVerbTypingRows(
      makeRows(200, { difficulty: "beginner", tense: "base" }),
      { language: "korean", difficulty: "beginner" },
      { maxRows: 1000 }
    );
    expect(v.valid).toBe(true);
    expect(v.normalized).toHaveLength(200);
  });
  it("intermediate 100행 → valid", () => {
    const v = validateVerbTypingRows(
      makeRows(100, { difficulty: "intermediate", tense: "present" }),
      { language: "korean", difficulty: "intermediate" },
      { maxRows: 1000 }
    );
    expect(v.valid).toBe(true);
  });
  it("advanced 100행 → valid", () => {
    const v = validateVerbTypingRows(
      makeRows(100, { difficulty: "advanced", tense: "past" }),
      { language: "korean", difficulty: "advanced" },
      { maxRows: 1000 }
    );
    expect(v.valid).toBe(true);
  });
  it("intermediate_advanced는 신규 경로에서 거부(expected=intermediate)", () => {
    const rows = [
      makeRow(1, { difficulty: "intermediate", tense: "present" }),
      { ...makeRow(2, { difficulty: "intermediate", tense: "present" }), difficulty: "intermediate_advanced" },
    ];
    const v = validateVerbTypingRows(rows, { language: "korean", difficulty: "intermediate" }, { maxRows: 1000 });
    expect(v.valid).toBe(false);
    expect(v.errors.some((e) => e.message.includes("difficulty가 intermediate가 아닙니다"))).toBe(true);
  });
  it("기존 100행 캡 유지(기본값) — sample importer 회귀 보호", () => {
    const v = validateVerbTypingRows(
      makeRows(101, { difficulty: "beginner", tense: "base" }),
      { language: "korean", difficulty: "beginner" }
    );
    expect(v.valid).toBe(false);
    expect(v.errors[0].message).toBe("행 수는 1~100개여야 합니다.");
  });
  it("빈 행 → invalid", () => {
    const v = validateVerbTypingRows([], { language: "korean", difficulty: "beginner" }, { maxRows: 1000 });
    expect(v.valid).toBe(false);
  });
});

describe("buildVerbTypingQuestionRecords - 매핑 보존", () => {
  it("difficulty/tense/verb_base/prompt_translation/answer_translation/accepted_answers 보존", () => {
    const rows = makeRows(3, { difficulty: "intermediate", tense: "present" });
    const v = validateVerbTypingRows(rows, { language: "korean", difficulty: "intermediate" }, { maxRows: 1000 });
    const recs = buildVerbTypingQuestionRecords(v.normalized, {
      materialCode: "verb_typing_korean_intermediate_present",
      version: 1,
    });
    expect(recs).toHaveLength(3);
    expect(recs.every((r) => r.difficulty === "intermediate")).toBe(true);
    expect(recs[0].public_payload.requested_form).toBe("present");
    expect(recs[0].public_payload.verb_base).toBe("verb1");
    expect(recs[0].public_payload.verb_prompt).toBe("prompt 1");
    expect(recs[0].public_payload.prompt_translation).toBe("pt 1");
    expect(recs[0].public_payload.answer_translation).toBe("at 1");
    expect(recs[0].secret_answer_payload.correct_answer).toBe("answer 1");
    expect(recs[0].secret_answer_payload.accepted_answers).toEqual(["answer 1"]);
  });
  it("beginner 200행 매핑 → 200 records, difficulty beginner 보존", () => {
    const rows = makeRows(200, { difficulty: "beginner", tense: "base" });
    const v = validateVerbTypingRows(rows, { language: "korean", difficulty: "beginner" }, { maxRows: 1000 });
    const recs = buildVerbTypingQuestionRecords(v.normalized, {
      materialCode: "verb_typing_korean_beginner_base",
      version: 1,
    });
    expect(recs).toHaveLength(200);
    expect(recs.every((r) => r.difficulty === "beginner")).toBe(true);
  });
  it("advanced future 매핑 → difficulty advanced, requested_form future", () => {
    const rows = makeRows(100, { difficulty: "advanced", tense: "future" });
    const v = validateVerbTypingRows(rows, { language: "korean", difficulty: "advanced" }, { maxRows: 1000 });
    const recs = buildVerbTypingQuestionRecords(v.normalized, {
      materialCode: "verb_typing_korean_advanced_future",
      version: 1,
    });
    expect(recs).toHaveLength(100);
    expect(recs.every((r) => r.difficulty === "advanced")).toBe(true);
    expect(recs[0].public_payload.requested_form).toBe("future");
  });
});

describe("computeBatchChecksum - 중복 파일 감지 기반", () => {
  it("동일 입력 → 동일 checksum (같은 파일 재업로드 감지)", async () => {
    const rows = makeRows(5, { difficulty: "advanced", tense: "future" });
    const a = await computeBatchChecksum(rows);
    const b = await computeBatchChecksum(rows);
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });
  it("다른 입력 → 다른 checksum", async () => {
    const a = await computeBatchChecksum(makeRows(5, { difficulty: "advanced", tense: "future" }));
    const b = await computeBatchChecksum(makeRows(5, { difficulty: "beginner", tense: "base" }));
    expect(a).not.toBe(b);
  });
});