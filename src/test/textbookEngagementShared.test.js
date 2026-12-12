/**
 * 교재 Engagement 공통 순수 로직 테스트.
 * - 관련 교재 선택(같은 시리즈, 현재 교재 제외, unpublished 제외, sort_order 정렬, sanitize)
 * - 댓글 내용 검증(빈 값/공백/500자)
 * (base44/shared/textbookCatalog.ts · textbookComments.ts 의 순수 함수를 검증한다)
 */
import { describe, it, expect } from "vitest";

const { selectRelatedTextbooks } = await import(/* @vite-ignore */ "../../base44/shared/textbookCatalog.ts");
const { validateTextbookCommentContent, TEXTBOOK_COMMENT_MAX_LENGTH } = await import(
  /* @vite-ignore */ "../../base44/shared/textbookComments.ts"
);

function makeBook(overrides = {}) {
  return {
    id: "tb_1",
    slug: "korean-beginner-a1-1",
    title: "한국어 초보 A1-1",
    series_name: "한국어 초보",
    level: "beginner",
    level_label: "A1-1",
    sort_order: 1,
    is_published: true,
    external_embed_url: "https://heyzine.com/flip-book/SECRET",
    ...overrides,
  };
}

describe("selectRelatedTextbooks", () => {
  it("현재 교재를 제외하고 같은 시리즈의 published 교재만 sort_order 순으로 반환한다", () => {
    const records = [
      makeBook({ id: "a1-1", sort_order: 1 }),
      makeBook({ id: "a1-2", slug: "korean-beginner-a1-2", title: "한국어 초보 A1-2", sort_order: 2 }),
      makeBook({ id: "a1-3", slug: "korean-beginner-a1-3", title: "한국어 초보 A1-3", sort_order: 3 }),
    ];
    const related = selectRelatedTextbooks(records, "a1-1", 5);
    expect(related.map((r) => r.id)).toEqual(["a1-2", "a1-3"]);
  });

  it("unpublished 교재는 제외한다", () => {
    const records = [
      makeBook({ id: "a1-1" }),
      makeBook({ id: "a1-2", is_published: false }),
      makeBook({ id: "a1-3", slug: "korean-beginner-a1-3", sort_order: 3 }),
    ];
    const related = selectRelatedTextbooks(records, "a1-1", 5);
    expect(related.map((r) => r.id)).toEqual(["a1-3"]);
  });

  it("sort_order 기준으로 정렬하고 최대 limit개만 반환한다", () => {
    const records = [
      makeBook({ id: "a1-1" }),
      makeBook({ id: "a1-5", slug: "s5", sort_order: 5 }),
      makeBook({ id: "a1-3", slug: "s3", sort_order: 3 }),
      makeBook({ id: "a1-4", slug: "s4", sort_order: 4 }),
      makeBook({ id: "a1-2", slug: "s2", sort_order: 2 }),
      makeBook({ id: "a1-6", slug: "s6", sort_order: 6 }),
    ];
    const related = selectRelatedTextbooks(records, "a1-1", 4);
    expect(related.map((r) => r.id)).toEqual(["a1-2", "a1-3", "a1-4", "a1-5"]);
  });

  it("sanitize를 통과해 external_embed_url은 절대 포함되지 않는다", () => {
    const records = [makeBook({ id: "a1-1" }), makeBook({ id: "a1-2", slug: "s2" })];
    const related = selectRelatedTextbooks(records, "a1-1", 5);
    expect(related).toHaveLength(1);
    expect(related[0]).not.toHaveProperty("external_embed_url");
    expect(related[0].slug).toBe("s2");
  });

  it("records가 비어 있으면 빈 배열을 반환한다", () => {
    expect(selectRelatedTextbooks([], "a1-1", 5)).toEqual([]);
    expect(selectRelatedTextbooks(null, "a1-1", 5)).toEqual([]);
  });
});

describe("validateTextbookCommentContent", () => {
  it("빈 값·공백만 입력은 empty_content", () => {
    expect(validateTextbookCommentContent("")).toBe("empty_content");
    expect(validateTextbookCommentContent("   \n\t  ")).toBe("empty_content");
  });

  it("500자는 허용이고 501자는 content_too_long", () => {
    const max = "가".repeat(TEXTBOOK_COMMENT_MAX_LENGTH);
    expect(TEXTBOOK_COMMENT_MAX_LENGTH).toBe(500);
    expect(validateTextbookCommentContent(max)).toBe("");
    expect(validateTextbookCommentContent(max + "가")).toBe("content_too_long");
  });

  it("정상 내용은 빈 문자열(오류 없음)", () => {
    expect(validateTextbookCommentContent("  이 교재로 문장 연습하기 좋아요.  ")).toBe("");
  });
});