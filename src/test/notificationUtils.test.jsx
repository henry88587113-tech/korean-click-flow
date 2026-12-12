import { describe, it, expect } from "vitest";
import {
  isActiveNotification,
  isNotificationForLevel,
  filterVisibleNotifications,
  isSafeLinkUrl,
  validateNotificationPayload,
} from "../../base44/shared/notificationUtils";

const NOW = new Date("2026-07-31T12:00:00Z").getTime();

describe("notificationUtils", () => {
  it("status가 sent가 아니면 비활성", () => {
    expect(isActiveNotification({ status: "draft" }, NOW)).toBe(false);
    expect(isActiveNotification({ status: "cancelled" }, NOW)).toBe(false);
    expect(isActiveNotification({ status: "sent" }, NOW)).toBe(true);
  });

  it("startsAt이 미래면 비활성", () => {
    expect(
      isActiveNotification(
        { status: "sent", starts_at: "2026-08-01T00:00:00Z" },
        NOW
      )
    ).toBe(false);
  });

  it("expiresAt이 과거면 비활성", () => {
    expect(
      isActiveNotification(
        { status: "sent", expires_at: "2026-07-01T00:00:00Z" },
        NOW
      )
    ).toBe(false);
  });

  it("startsAt/expiresAt이 없고 sent면 활성", () => {
    expect(isActiveNotification({ status: "sent" }, NOW)).toBe(true);
  });

  it("target_type=all이면 레벨 무관 수신", () => {
    expect(isNotificationForLevel({ target_type: "all" }, null)).toBe(true);
    expect(isNotificationForLevel({ target_type: "all" }, "beginner")).toBe(true);
  });

  it("target_type=levels이면 사용자 레벨이 포함될 때만 수신", () => {
    const n = { target_type: "levels", target_levels: ["intermediate", "advanced"] };
    expect(isNotificationForLevel(n, "intermediate")).toBe(true);
    expect(isNotificationForLevel(n, "beginner")).toBe(false);
  });

  it("레벨 정보가 없는 사용자는 특정 레벨 알림 제외", () => {
    const n = { target_type: "levels", target_levels: ["beginner"] };
    expect(isNotificationForLevel(n, null)).toBe(false);
  });

  it("filterVisibleNotifications은 가시성 + 레벨 조건을 함께 적용", () => {
    const list = [
      { id: "1", status: "sent", target_type: "all" },
      { id: "2", status: "draft", target_type: "all" },
      { id: "3", status: "sent", target_type: "levels", target_levels: ["advanced"] },
      { id: "4", status: "sent", target_type: "levels", target_levels: ["beginner"], expires_at: "2026-07-01T00:00:00Z" },
    ];
    const visible = filterVisibleNotifications(list, NOW, "advanced");
    expect(visible.map((n) => n.id)).toEqual(["1", "3"]);
  });
});

describe("isSafeLinkUrl", () => {
  it("내부 경로는 허용", () => {
    expect(isSafeLinkUrl("/games")).toBe(true);
    expect(isSafeLinkUrl("/notifications")).toBe(true);
  });
  it("https URL은 허용", () => {
    expect(isSafeLinkUrl("https://example.com")).toBe(true);
  });
  it("javascript: 차단(대소문자/공백 무관)", () => {
    expect(isSafeLinkUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeLinkUrl("JavaScript:alert(1)")).toBe(false);
    expect(isSafeLinkUrl("  javascript:alert(1)  ")).toBe(false);
  });
  it("data:/vbscript:/blob: 차단", () => {
    expect(isSafeLinkUrl("data:text/html,<script>")).toBe(false);
    expect(isSafeLinkUrl("vbscript:msgbox")).toBe(false);
    expect(isSafeLinkUrl("blob:https://x/y")).toBe(false);
  });
  it("http:// 외부 URL 차단(https만 허용)", () => {
    expect(isSafeLinkUrl("http://example.com")).toBe(false);
  });
  it("빈 값은 허용(선택 입력)", () => {
    expect(isSafeLinkUrl("")).toBe(true);
    expect(isSafeLinkUrl("   ")).toBe(true);
  });
});

describe("validateNotificationPayload", () => {
  const validAll = {
    type: "general",
    title: "알림 기능 테스트",
    message: "알림 기능이 정상적으로 작동하는지 확인하는 테스트입니다.",
    targetType: "all",
    targetLevels: [],
    linkUrl: "",
    startsAt: "",
    expiresAt: "",
    status: "sent",
  };

  it("유효한 전체 대상 알림 통과", () => {
    const r = validateNotificationPayload(validAll);
    expect(r.ok).toBe(true);
    expect(r.normalized.type).toBe("general");
    expect(r.normalized.targetType).toBe("all");
    expect(r.normalized.targetLevels).toEqual([]);
  });

  it("유효한 레벨 대상 알림 통과 + 레벨 정렬/중복제거", () => {
    const r = validateNotificationPayload({
      ...validAll,
      targetType: "levels",
      targetLevels: ["advanced", "beginner", "advanced"],
    });
    expect(r.ok).toBe(true);
    expect(r.normalized.targetLevels).toEqual(["beginner", "advanced"]);
  });

  it("레벨 값 외의 값은 필터링(유효값만 남음)", () => {
    const r = validateNotificationPayload({
      ...validAll,
      targetType: "levels",
      targetLevels: ["beginner", "hacker"],
    });
    expect(r.ok).toBe(true);
    expect(r.normalized.targetLevels).toEqual(["beginner"]);
  });

  it("잘못된 type 차단", () => {
    const r = validateNotificationPayload({ ...validAll, type: "urgent" });
    expect(r.ok).toBe(false);
    expect(r.errors.type).toBeDefined();
  });

  it("빈 제목 차단", () => {
    const r = validateNotificationPayload({ ...validAll, title: "   " });
    expect(r.ok).toBe(false);
    expect(r.errors.title).toBeDefined();
  });

  it("제목 60자 초과 차단", () => {
    const r = validateNotificationPayload({ ...validAll, title: "a".repeat(61) });
    expect(r.ok).toBe(false);
    expect(r.errors.title).toBeDefined();
  });

  it("빈 내용 차단", () => {
    const r = validateNotificationPayload({ ...validAll, message: "" });
    expect(r.ok).toBe(false);
    expect(r.errors.message).toBeDefined();
  });

  it("내용 500자 초과 차단", () => {
    const r = validateNotificationPayload({ ...validAll, message: "a".repeat(501) });
    expect(r.ok).toBe(false);
    expect(r.errors.message).toBeDefined();
  });

  it("잘못된 targetType 차단", () => {
    const r = validateNotificationPayload({ ...validAll, targetType: "everyone" });
    expect(r.ok).toBe(false);
    expect(r.errors.targetType).toBeDefined();
  });

  it("levels 대상인데 레벨 없으면 차단", () => {
    const r = validateNotificationPayload({
      ...validAll,
      targetType: "levels",
      targetLevels: [],
    });
    expect(r.ok).toBe(false);
    expect(r.errors.targetLevels).toBeDefined();
  });

  it("javascript: linkUrl 차단", () => {
    const r = validateNotificationPayload({ ...validAll, linkUrl: "javascript:alert(1)" });
    expect(r.ok).toBe(false);
    expect(r.errors.linkUrl).toBeDefined();
  });

  it("http:// linkUrl 차단", () => {
    const r = validateNotificationPayload({ ...validAll, linkUrl: "http://example.com" });
    expect(r.ok).toBe(false);
    expect(r.errors.linkUrl).toBeDefined();
  });

  it("expiresAt이 startsAt 이전이면 차단", () => {
    const r = validateNotificationPayload({
      ...validAll,
      startsAt: "2026-08-01T00:00:00Z",
      expiresAt: "2026-07-01T00:00:00Z",
    });
    expect(r.ok).toBe(false);
    expect(r.errors.expiresAt).toBeDefined();
  });

  it("status가 없으면 sent로 정규화", () => {
    const r = validateNotificationPayload({ ...validAll, status: undefined });
    expect(r.normalized.status).toBe("sent");
  });

  it("status draft는 draft로 유지", () => {
    const r = validateNotificationPayload({ ...validAll, status: "draft" });
    expect(r.normalized.status).toBe("draft");
  });
});