import { describe, expect, it } from "vitest";
import {
  computeReplaceDeletes,
  buildListenRepeatBackupCsv,
  parseListenRepeatCsv,
} from "@/lib/listenRepeatCsv";

// 전체 PAGE 교체 모드 안전성 — 삭제 대상 계산과 백업 CSV 복원 검증.
const step = (id, stepNumber, sentences, extra = {}) => ({
  id,
  book_id: "book-1",
  step_number: stepNumber,
  title: extra.title || "",
  set_number: extra.set_number || 0,
  set_title: extra.set_title || "",
  sentences,
  active: true,
  schema_version: 1,
});

describe("computeReplaceDeletes", () => {
  it("CSV에 없는 기존 PAGE만 삭제 대상으로 계산한다", () => {
    const existing = [
      step("s1", 3, ["a", "b"], { title: "인사" }),
      step("s2", 4, ["c"]),
      step("s3", 5, ["d", "e", "f"]),
    ];
    const csvPages = [
      { page: 3, sentences: [{ no: 1, text: "x" }] },
      { page: 5, sentences: [{ no: 1, text: "y" }] },
    ];
    expect(computeReplaceDeletes(existing, csvPages)).toEqual([
      { id: "s2", step_number: 4, title: "", sentence_count: 1 },
    ]);
  });

  it("CSV가 PAGE 번호를 모두 포함하면 삭제 대상이 없다", () => {
    const existing = [step("s1", 3, ["a"]), step("s2", 4, ["b"])];
    const csvPages = [
      { page: 3, sentences: [] },
      { page: 4, sentences: [] },
      { page: 5, sentences: [] },
    ];
    expect(computeReplaceDeletes(existing, csvPages)).toEqual([]);
  });

  it("step_number 0과 잘못된 값은 삭제 대상에서 제외한다", () => {
    const existing = [step("s0", 0, ["a"]), step("sx", NaN, ["b"]), step("s1", 3, ["c"])];
    const csvPages = [{ page: 5, sentences: [] }];
    expect(computeReplaceDeletes(existing, csvPages)).toEqual([
      { id: "s1", step_number: 3, title: "", sentence_count: 1 },
    ]);
  });

  it("빈 입력은 안전하게 빈 배열을 반환한다", () => {
    expect(computeReplaceDeletes([], [])).toEqual([]);
    expect(computeReplaceDeletes(null, null)).toEqual([]);
  });
});

describe("buildListenRepeatBackupCsv 복원", () => {
  it("백업 CSV를 parseListenRepeatCsv로 다시 읽으면 원문이 복원된다", () => {
    const existing = [
      step("s1", 3, ["안녕하세요.", "반갑습니다, 여러분"], { title: "인사", set_number: 1, set_title: "SET 1" }),
      step("s2", 4, ['따옴표 "포함" 문장']),
    ];
    const csv = buildListenRepeatBackupCsv(existing);
    const result = parseListenRepeatCsv(csv);
    expect(result.ok).toBe(true);
    expect(result.pages.map((p) => ({ page: p.page, title: p.pageTitle, count: p.sentences.length }))).toEqual([
      { page: 3, title: "인사", count: 2 },
      { page: 4, title: "", count: 1 },
    ]);
    expect(result.pages[0].sentences.map((s) => s.text)).toEqual(["안녕하세요.", "반갑습니다, 여러분"]);
    expect(result.pages[1].sentences.map((s) => s.text)).toEqual(['따옴표 "포함" 문장']);
  });

  it("빈 STEP 목록은 헤더만 있는 CSV를 만든다", () => {
    const csv = buildListenRepeatBackupCsv([]);
    expect(csv).toBe("페이지번호,페이지제목,SET번호,SET제목,문장번호,한국어문장");
  });
});