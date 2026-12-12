import { describe, it, expect, vi, beforeEach } from "vitest";
import { formatDateTime, openNotificationLink } from "@/lib/notificationUtils";

describe("formatDateTime", () => {
  it("포맷 형식(YYYY.MM.DD HH:mm)을 반환한다", () => {
    const out = formatDateTime("2026-07-31T12:50:00.000Z");
    expect(out).toMatch(/^\d{4}\.\d{2}\.\d{2} \d{2}:\d{2}$/);
  });

  it("빈/잘못된 입력은 빈 문자열을 반환한다", () => {
    expect(formatDateTime(null)).toBe("");
    expect(formatDateTime("")).toBe("");
    expect(formatDateTime("not-a-date")).toBe("");
  });
});

describe("openNotificationLink", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("내부 경로(/...)는 navigate로 이동한다", () => {
    const navigate = vi.fn();
    openNotificationLink(navigate, "/games");
    expect(navigate).toHaveBeenCalledWith("/games");
  });

  it("외부 https URL은 보안 속성으로 새 창을 연다", () => {
    const navigate = vi.fn();
    const spy = vi.spyOn(window, "open").mockImplementation(() => null);
    openNotificationLink(navigate, "https://example.com/page");
    expect(navigate).not.toHaveBeenCalled();
    expect(spy).toHaveBeenCalledWith(
      "https://example.com/page",
      "_blank",
      "noopener,noreferrer"
    );
  });

  it("빈 값은 무시한다", () => {
    const navigate = vi.fn();
    openNotificationLink(navigate, "");
    expect(navigate).not.toHaveBeenCalled();
  });
});