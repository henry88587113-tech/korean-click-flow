/**
 * 교재 라이브러리 공통 순수 로직 테스트.
 * - 카탈로그 sanitize/published 필터/필터/정렬
 * - 접근 판정(public/member/premium/만료/admin)
 * - 열람 중복 방지
 * (base44/shared/textbookCatalog.ts 의 순수 함수를 검증한다)
 */
import { describe, it, expect } from "vitest";

const {
  sanitizeTextbookForCatalog,
  selectCatalogTextbooks,
  judgeTextbookAccess,
  shouldRecordView,
  isValidTextbookSlug,
} = await import(/* @vite-ignore */ "../../base44/shared/textbookCatalog.ts");

function makeTextbook(overrides = {}) {
  return {
    id: "tb_1",
    slug: "korean-a1-1",
    title: "한국어 초보 A1-1",
    subject: "korean",
    level: "beginner",
    level_label: "A1-1",
    book_type: "main",
    access_type: "public",
    viewer_type: "heyzine",
    external_embed_url: "https://heyzine.com/flip-book/SECRET-URL",
    is_published: true,
    published_at: "2026-10-09T00:00:00.000Z",
    sort_order: 0,
    view_count: 30,
    ...overrides,
  };
}

describe("sanitizeTextbookForCatalog", () => {
  it("external_embed_url을 카탈로그 DTO에서 절대 제거한다", () => {
    const dto = sanitizeTextbookForCatalog(makeTextbook());
    expect(dto).not.toHaveProperty("external_embed_url");
    expect(JSON.stringify(dto)).not.toContain("SECRET-URL");
  });

  it("공개 필드(id/slug/title/view_count 등)만 반환한다", () => {
    const dto = sanitizeTextbookForCatalog(makeTextbook());
    expect(dto.slug).toBe("korean-a1-1");
    expect(dto.title).toBe("한국어 초보 A1-1");
    expect(dto.view_count).toBe(30);
    expect(Object.keys(dto)).not.toContain("viewer_type");
    expect(Object.keys(dto)).not.toContain("is_published");
  });

  it("null 레코드는 null을 반환한다", () => {
    expect(sanitizeTextbookForCatalog(null)).toBeNull();
  });
});

describe("selectCatalogTextbooks", () => {
  it("published가 아닌 교재는 사용자에게 노출하지 않는다", () => {
    const items = selectCatalogTextbooks(
      [makeTextbook({ id: "a" }), makeTextbook({ id: "b", is_published: false })],
      {}
    );
    expect(items.map((i) => i.id)).toEqual(["a"]);
  });

  it("subject/level/book_type 필터가 정상 동작한다", () => {
    const records = [
      makeTextbook({ id: "kr", subject: "korean", level: "beginner", book_type: "main" }),
      makeTextbook({ id: "en", subject: "english", level: "beginner", book_type: "main" }),
      makeTextbook({ id: "gb", subject: "english", level: "beginner", book_type: "gamebook" }),
      makeTextbook({ id: "adv", subject: "english", level: "advanced", book_type: "main" }),
    ];
    expect(selectCatalogTextbooks(records, { subject: "english" }).map((i) => i.id)).toEqual(["en", "gb", "adv"]);
    expect(selectCatalogTextbooks(records, { level: "advanced" }).map((i) => i.id)).toEqual(["adv"]);
    expect(selectCatalogTextbooks(records, { book_type: "gamebook" }).map((i) => i.id)).toEqual(["gb"]);
    expect(selectCatalogTextbooks(records, { subject: "english", book_type: "gamebook" }).map((i) => i.id)).toEqual(["gb"]);
  });

  it("검색어(title/series)가 정상 동작한다", () => {
    const records = [
      makeTextbook({ id: "a", title: "한국어 초보 A1-1" }),
      makeTextbook({ id: "b", title: "English Game Book" }),
      makeTextbook({ id: "c", title: "부록 1", series_name: "English Basics" }),
    ];
    expect(selectCatalogTextbooks(records, { search: "game" }).map((i) => i.id)).toEqual(["b"]);
    expect(selectCatalogTextbooks(records, { search: "한국어" }).map((i) => i.id)).toEqual(["a"]);
    expect(selectCatalogTextbooks(records, { search: "basics" }).map((i) => i.id)).toEqual(["c"]);
  });

  it("정렬(latest/popular/views/name)이 정상 동작한다", () => {
    const records = [
      makeTextbook({ id: "old", published_at: "2026-01-01T00:00:00.000Z", view_count: 5 }),
      makeTextbook({ id: "new", published_at: "2026-10-01T00:00:00.000Z", view_count: 3 }),
      makeTextbook({ id: "top", published_at: "2026-05-01T00:00:00.000Z", view_count: 100 }),
    ];
    expect(selectCatalogTextbooks(records, { sort: "latest" }).map((i) => i.id)).toEqual(["new", "top", "old"]);
    expect(selectCatalogTextbooks(records, { sort: "popular" }).map((i) => i.id)).toEqual(["top", "old", "new"]);
    expect(selectCatalogTextbooks(records, { sort: "views" }).map((i) => i.id)).toEqual(["top", "old", "new"]);
    expect(selectCatalogTextbooks(records, { sort: "name" }).length).toBe(3);
  });

  it("sort_order를 tiebreaker로 사용한다", () => {
    const records = [
      makeTextbook({ id: "b", published_at: "2026-01-01T00:00:00.000Z", sort_order: 2 }),
      makeTextbook({ id: "a", published_at: "2026-01-01T00:00:00.000Z", sort_order: 1 }),
    ];
    expect(selectCatalogTextbooks(records, { sort: "latest" }).map((i) => i.id)).toEqual(["a", "b"]);
  });
});

describe("judgeTextbookAccess", () => {
  const premiumActive = { premium_status: "premium", premium_expires_at: "2099-01-01T00:00:00.000Z" };
  const premiumExpired = { premium_status: "premium", premium_expires_at: "2020-01-01T00:00:00.000Z" };
  const free = { premium_status: "free" };
  const adminUser = { id: "u_admin", role: "admin" };
  const normalUser = { id: "u_1", role: "user" };
  const futureNow = "2026-10-10T00:00:00.000Z";

  it("public → guest 허용", () => {
    expect(judgeTextbookAccess(makeTextbook({ access_type: "public" }), { user: null, now: futureNow })).toEqual({
      allowed: true,
      reason: null,
    });
  });

  it("member → guest 거절 (LOGIN_REQUIRED)", () => {
    expect(judgeTextbookAccess(makeTextbook({ access_type: "member" }), { user: null, now: futureNow })).toEqual({
      allowed: false,
      reason: "LOGIN_REQUIRED",
    });
  });

  it("member → 로그인 회원 허용", () => {
    expect(judgeTextbookAccess(makeTextbook({ access_type: "member" }), { user: normalUser, now: futureNow }).allowed).toBe(true);
  });

  it("premium → free 회원 거절", () => {
    expect(judgeTextbookAccess(makeTextbook({ access_type: "premium" }), { user: normalUser, accountStatus: free, now: futureNow })).toEqual({
      allowed: false,
      reason: "PREMIUM_REQUIRED",
    });
  });

  it("premium → premium 회원 허용", () => {
    expect(judgeTextbookAccess(makeTextbook({ access_type: "premium" }), { user: normalUser, accountStatus: premiumActive, now: futureNow }).allowed).toBe(true);
  });

  it("premium 만료 → 거절", () => {
    expect(judgeTextbookAccess(makeTextbook({ access_type: "premium" }), { user: normalUser, accountStatus: premiumExpired, now: futureNow })).toEqual({
      allowed: false,
      reason: "PREMIUM_REQUIRED",
    });
  });

  it("premium 만료 시각 없음 → 허용(무제한)", () => {
    expect(
      judgeTextbookAccess(makeTextbook({ access_type: "premium" }), {
        user: normalUser,
        accountStatus: { premium_status: "premium" },
        now: futureNow,
      }).allowed
    ).toBe(true);
  });

  it("admin → premium 교재 항상 허용", () => {
    expect(judgeTextbookAccess(makeTextbook({ access_type: "premium" }), { user: adminUser, accountStatus: free, now: futureNow }).allowed).toBe(true);
  });

  it("클라이언트가 보낸 premium 값은 신뢰하지 않는다(판정은 accountStatus 기반)", () => {
    const spoofed = { id: "u_1", role: "user", premium: true, is_premium: true };
    expect(judgeTextbookAccess(makeTextbook({ access_type: "premium" }), { user: spoofed, now: futureNow }).allowed).toBe(false);
  });
});

describe("shouldRecordView", () => {
  const now = "2026-10-10T12:00:00.000Z";
  const inWindow = { viewed_at: "2026-10-10T11:50:00.000Z", owner_user_id: "u_1" };
  const outsideWindow = { viewed_at: "2026-10-10T10:00:00.000Z", owner_user_id: "u_1" };

  it("30분 내 동일 사용자 반복 열람은 기록하지 않는다", () => {
    expect(shouldRecordView([inWindow], { ownerUserId: "u_1", now })).toBe(false);
  });

  it("30분 경과 후 열람은 기록한다", () => {
    expect(shouldRecordView([outsideWindow], { ownerUserId: "u_1", now })).toBe(true);
  });

  it("다른 사용자 기록은 중복으로 보지 않는다", () => {
    expect(shouldRecordView([inWindow], { ownerUserId: "u_2", now })).toBe(true);
  });

  it("게스트는 동일 세션 키 내 중복을 차단한다", () => {
    const guestView = { viewed_at: "2026-10-10T11:50:00.000Z", owner_user_id: "", viewer_session_key: "vk_1" };
    expect(shouldRecordView([guestView], { ownerUserId: "", sessionKey: "vk_1", now })).toBe(false);
    expect(shouldRecordView([guestView], { ownerUserId: "", sessionKey: "vk_2", now })).toBe(true);
  });

  it("기록이 없으면 기록한다", () => {
    expect(shouldRecordView([], { ownerUserId: "u_1", now })).toBe(true);
  });
});

describe("isValidTextbookSlug", () => {
  it("소문자 영숫자+하이픈 slug만 허용한다", () => {
    expect(isValidTextbookSlug("korean-a1-1")).toBe(true);
    expect(isValidTextbookSlug("english-game-book")).toBe(true);
    expect(isValidTextbookSlug("한국어-초보")).toBe(false);
    expect(isValidTextbookSlug("Korean A1")).toBe(false);
    expect(isValidTextbookSlug("")).toBe(false);
  });
});