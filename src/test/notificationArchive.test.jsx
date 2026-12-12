import { describe, it, expect, vi, beforeEach } from "vitest";

// base44Client 모킹 — 서비스 함수가 호출하는 엔티티 메서드만 스텁
vi.mock("@/api/base44Client", () => ({
  base44: {
    entities: {
      Notification: {
        list: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      User: { list: vi.fn().mockResolvedValue([]) },
    },
  },
}));

import { base44 } from "@/api/base44Client";
import {
  listAdminNotifications,
  archiveNotification,
  deleteNotification,
  cancelNotification,
} from "@/services/notificationService";
import fs from "fs";
import path from "path";

beforeEach(() => {
  base44.entities.Notification.list.mockReset();
  base44.entities.Notification.update.mockReset();
  base44.entities.Notification.delete.mockReset();
});

describe("Notification 엔티티 — admin_archived 필드", () => {
  it("선택 boolean 필드로 존재한다", () => {
    const raw = fs.readFileSync(
      path.resolve("base44/entities/Notification.jsonc"),
      "utf8"
    );
    // jsonc에 문자열 내 https:// 가 있어 주석 제거 정규식이 깨지므로
    // 안전하게 문자열 매칭으로 필드 정의와 required 제외 여부를 확인한다.
    expect(raw).toContain('"admin_archived"');
    expect(raw).toMatch(/"admin_archived"\s*:\s*\{[\s\S]*?"type"\s*:\s*"boolean"/);
    // required 배열에 admin_archived가 없어야 기존 데이터 정상 표시
    const reqMatch = raw.match(/"required"\s*:\s*\[([\s\S]*?)\]/);
    expect(reqMatch).not.toBeNull();
    expect(reqMatch[1]).not.toContain('"admin_archived"');
  });
});

describe("listAdminNotifications — 관리자 목록 숨김 필터", () => {
  it("admin_archived === true 인 항목은 제외한다", async () => {
    base44.entities.Notification.list.mockResolvedValue([
      { id: "a", status: "sent", title: "보이는 알림" },
      { id: "b", status: "sent", title: "숨김 알림", admin_archived: true },
      { id: "c", status: "draft", title: "초안", admin_archived: false },
    ]);
    const list = await listAdminNotifications();
    expect(list.map((x) => x.id)).toEqual(["a", "c"]);
  });

  it("필드가 없는 기존 데이터는 정상 표시한다", async () => {
    base44.entities.Notification.list.mockResolvedValue([
      { id: "a", status: "sent", title: "필드없음" },
    ]);
    const list = await listAdminNotifications();
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe("a");
  });

  it("빈 응답도 안전하게 처리한다", async () => {
    base44.entities.Notification.list.mockResolvedValue(null);
    const list = await listAdminNotifications();
    expect(list).toEqual([]);
  });
});

describe("archiveNotification — 발송 완료 목록에서만 숨김(soft archive)", () => {
  it("admin_archived를 true로 update 호출한다", async () => {
    base44.entities.Notification.update.mockResolvedValue({
      id: "a",
      admin_archived: true,
    });
    await archiveNotification("a");
    expect(base44.entities.Notification.update).toHaveBeenCalledTimes(1);
    expect(base44.entities.Notification.update).toHaveBeenCalledWith("a", {
      admin_archived: true,
    });
  });

  it("실제 delete는 호출하지 않는다", async () => {
    base44.entities.Notification.update.mockResolvedValue({ id: "a" });
    await archiveNotification("a");
    expect(base44.entities.Notification.delete).not.toHaveBeenCalled();
  });
});

describe("deleteNotification — 임시저장(draft) 실제 삭제 유지", () => {
  it("엔티티 delete를 호출한다(기존 동작 유지)", async () => {
    base44.entities.Notification.delete.mockResolvedValue({ ok: true });
    await deleteNotification("d");
    expect(base44.entities.Notification.delete).toHaveBeenCalledTimes(1);
    expect(base44.entities.Notification.delete).toHaveBeenCalledWith("d");
  });

  it("archive와 delete는 서로 다른 엔티티 메서드를 사용한다", async () => {
    base44.entities.Notification.update.mockResolvedValue({ id: "a" });
    base44.entities.Notification.delete.mockResolvedValue({ ok: true });
    await archiveNotification("a");
    await deleteNotification("d");
    expect(base44.entities.Notification.update).toHaveBeenCalledWith("a", {
      admin_archived: true,
    });
    expect(base44.entities.Notification.delete).toHaveBeenCalledWith("d");
  });
});

describe("cancelNotification — 기존 노출 중지 유지", () => {
  it("status를 cancelled로 update한다(기존 동작 유지)", async () => {
    base44.entities.Notification.update.mockResolvedValue({
      id: "x",
      status: "cancelled",
    });
    await cancelNotification("x");
    expect(base44.entities.Notification.update).toHaveBeenCalledWith("x", {
      status: "cancelled",
    });
    expect(base44.entities.Notification.delete).not.toHaveBeenCalled();
  });
});