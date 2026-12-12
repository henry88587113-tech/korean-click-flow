/**
 * Heyzine 표지 자동 추출 helper 테스트.
 * (base44/shared/heyzineCover.ts 의 순수 함수를 검증한다)
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const {
  isHeyzineFlipbookUrl,
  buildHeyzineOembedUrl,
  fetchHeyzineCoverImage,
} = await import(/* @vite-ignore */ "../../base44/shared/heyzineCover.ts");

const TEST_URL = "https://heyzine.com/flip-book/099f65b6ea.html";

describe("isHeyzineFlipbookUrl", () => {
  it("heyzine flip-book URL은 true", () => {
    expect(isHeyzineFlipbookUrl(TEST_URL)).toBe(true);
  });

  it("www 호스트도 true", () => {
    expect(isHeyzineFlipbookUrl("https://www.heyzine.com/flip-book/abc12345.html")).toBe(true);
  });

  it("다른 호스트는 false", () => {
    expect(isHeyzineFlipbookUrl("https://example.com/flip-book/abc.html")).toBe(false);
  });

  it("flip-book 경로가 아니면 false", () => {
    expect(isHeyzineFlipbookUrl("https://heyzine.com/other/abc.html")).toBe(false);
  });

  it("http가 아닌 프로토콜은 false", () => {
    expect(isHeyzineFlipbookUrl("ftp://heyzine.com/flip-book/abc.html")).toBe(false);
  });

  it("URL 형식이 아니면 false", () => {
    expect(isHeyzineFlipbookUrl("not-a-url")).toBe(false);
    expect(isHeyzineFlipbookUrl("")).toBe(false);
  });
});

describe("buildHeyzineOembedUrl", () => {
  it("공식 oEmbed endpoint에 url 파라미터가 인코딩되어 포함된다", () => {
    const built = buildHeyzineOembedUrl(TEST_URL);
    expect(built.startsWith("https://heyzine.com/api1/oembed?url=")).toBe(true);
    expect(built).toContain(encodeURIComponent(TEST_URL));
    expect(built).toContain("format=json");
  });
});

describe("fetchHeyzineCoverImage", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("oEmbed 응답의 thumbnail_url을 반환한다", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ type: "rich", thumbnail_url: "https://cdnm.heyzine.com/files/uploaded/v3/x.pdf-thumb.jpg" }),
    });
    const cover = await fetchHeyzineCoverImage(TEST_URL);
    expect(cover).toBe("https://cdnm.heyzine.com/files/uploaded/v3/x.pdf-thumb.jpg");
    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringContaining("heyzine.com/api1/oembed"),
      expect.anything()
    );
  });

  it("thumbnail_url이 비어 있으면 빈 문자열", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ type: "rich" }) });
    expect(await fetchHeyzineCoverImage(TEST_URL)).toBe("");
  });

  it("응답 실패(ok=false)면 빈 문자열", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: false, json: async () => ({}) });
    expect(await fetchHeyzineCoverImage(TEST_URL)).toBe("");
  });

  it("네트워크 오류 시에도 빈 문자열(예외 전파 없음)", async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error("network"));
    expect(await fetchHeyzineCoverImage(TEST_URL)).toBe("");
  });

  it("heyzine URL이 아니면 fetch를 호출하지 않는다", async () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock;
    expect(await fetchHeyzineCoverImage("https://example.com/flip-book/abc.html")).toBe("");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("http로 시작하지 않는 thumbnail은 거부", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ thumbnail_url: "javascript:alert(1)" }),
    });
    expect(await fetchHeyzineCoverImage(TEST_URL)).toBe("");
  });
});