import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  isActiveNotification,
  isNotificationForLevel,
} from "../../base44/shared/notificationUtils";

/**
 * 개인 알림 읽음 처리(markNotificationRead) 회귀 테스트.
 *
 * 근본 원인: markNotificationRead/entry.ts 가 isNotificationForLevel(n, userLevel) 을
 * user.id 없이 호출 → 개인 알림(target_user_ids.includes(userId))이 항상 false →
 * 403 not_visible → 사용자 화면에 "읽음 처리에 실패했습니다" 표시.
 * 수정: target_user_ids projection 추가 + isNotificationForLevel(n, userLevel, user.id) 전달.
 *
 * mock 데이터만 사용(실제 알림/사용자 데이터 생성/삭제 없음).
 */

vi.mock("@/api/base44Client", () => ({
  base44: {
    functions: { invoke: vi.fn() },
    entities: {},
  },
}));

let markNotificationReadApi;
let invokeMock;

beforeEach(async () => {
  vi.resetModules();
  const client = await import("@/api/base44Client");
  invokeMock = client.base44.functions.invoke;
  invokeMock.mockReset();
  markNotificationReadApi = (await import("../services/notificationService"))
    .markNotificationReadApi;
});

const NOW = new Date("2026-08-02T10:00:00Z").getTime();

const individualNotif = {
  id: "n1",
  status: "sent",
  target_type: "individual",
  target_user_ids: ["u-target"],
  starts_at: null,
  expires_at: null,
};

describe("개인 알림 읽음 처리 — 가시성 판별(핵심 조건)", () => {
  it("A: 대상 사용자는 개인 알림 가시성 true(읽음 처리 허용)", () => {
    expect(isActiveNotification(individualNotif, NOW)).toBe(true);
    expect(isNotificationForLevel(individualNotif, null, "u-target")).toBe(true);
  });

  it("B: 대상이 아닌 사용자는 가시성 false(권한 없음 → 읽음 거절)", () => {
    expect(isNotificationForLevel(individualNotif, null, "u-other")).toBe(false);
  });

  it("B: userId 누락 시 개인 알림 가시성 false(기존 버그 재현 방지)", () => {
    // markNotificationRead가 user.id를 빼먹으면 개인 알림이 항상 거절됨
    expect(isNotificationForLevel(individualNotif, null, undefined)).toBe(false);
    expect(isNotificationForLevel(individualNotif, null, null)).toBe(false);
  });

  it("D: 전체 알림은 userId/level 무관 가시성 true 유지(기존 기능 미변경)", () => {
    expect(
      isNotificationForLevel({ target_type: "all", status: "sent" }, null, null)
    ).toBe(true);
  });

  it("D: 레벨 알림은 일치 레벨만 가시성 true 유지(기존 기능 미변경)", () => {
    expect(
      isNotificationForLevel(
        { target_type: "levels", target_levels: ["beginner"], status: "sent" },
        "beginner",
        "u1"
      )
    ).toBe(true);
    expect(
      isNotificationForLevel(
        { target_type: "levels", target_levels: ["beginner"], status: "sent" },
        "advanced",
        "u1"
      )
    ).toBe(false);
  });
});

describe("개인 알림 읽음 처리 — 서비스 한국어 오류 매핑", () => {
  it("B: not_visible 응답 -> '이 알림을 확인할 권한이 없습니다.'(영어 미노출)", async () => {
    invokeMock.mockRejectedValue({
      response: { data: { ok: false, error: "not_visible" } },
    });
    await expect(markNotificationReadApi("n1")).rejects.toThrow(
      "이 알림을 확인할 권한이 없습니다."
    );
  });

  it("not_found 응답 -> '알림 정보를 찾을 수 없습니다.'", async () => {
    invokeMock.mockRejectedValue({
      response: { data: { ok: false, error: "not_found" } },
    });
    await expect(markNotificationReadApi("n1")).rejects.toThrow(
      "알림 정보를 찾을 수 없습니다."
    );
  });

  it("알 수 없는 서버 오류 -> 한국어 기본 문구(영어/HTTP 코드 미노출)", async () => {
    invokeMock.mockRejectedValue(new Error("Request failed with status code 500"));
    await expect(markNotificationReadApi("n1")).rejects.toThrow(
      "읽음 처리에 실패했습니다. 잠시 후 다시 시도해 주세요."
    );
  });

  it("A: 성공 시 ok:true 반환(alreadyRead=false)", async () => {
    invokeMock.mockResolvedValue({ data: { ok: true, alreadyRead: false } });
    const r = await markNotificationReadApi("n1");
    expect(r.ok).toBe(true);
    expect(r.alreadyRead).toBe(false);
  });

  it("C: 이미 읽음(ok:true, alreadyRead:true)도 성공으로 처리(중복 읽음 오류 아님)", async () => {
    invokeMock.mockResolvedValue({ data: { ok: true, alreadyRead: true } });
    const r = await markNotificationReadApi("n1");
    expect(r.ok).toBe(true);
    expect(r.alreadyRead).toBe(true);
  });
});