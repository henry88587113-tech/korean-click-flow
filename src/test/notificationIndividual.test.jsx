import { describe, it, expect } from "vitest";
import {
  isActiveNotification,
  isNotificationForLevel,
  filterVisibleNotifications,
  validateNotificationPayload,
  filterIndividualTargetUserIds,
} from "../../base44/shared/notificationUtils";

const NOW = new Date("2026-08-02T00:00:00Z").getTime();

describe("알림 개인 발송 — 가시성", () => {
  it("target_type=individual은 대상 사용자에게만 보인다", () => {
    const n = {
      status: "sent",
      target_type: "individual",
      target_user_ids: ["u2", "u5"],
    };
    expect(isNotificationForLevel(n, null, "u2")).toBe(true);
    expect(isNotificationForLevel(n, null, "u5")).toBe(true);
    expect(isNotificationForLevel(n, null, "u1")).toBe(false);
  });

  it("userId가 없으면 individual 알림은 보이지 않는다", () => {
    const n = { status: "sent", target_type: "individual", target_user_ids: ["u2"] };
    expect(isNotificationForLevel(n, null, null)).toBe(false);
    expect(isNotificationForLevel(n, "beginner")).toBe(false);
  });

  it("all/levels 판별은 userId 없이도 기존대로 동작(하위 호환)", () => {
    expect(isNotificationForLevel({ target_type: "all" }, null)).toBe(true);
    expect(
      isNotificationForLevel({ target_type: "all" }, "beginner", "uX")
    ).toBe(true);
    expect(
      isNotificationForLevel(
        { target_type: "levels", target_levels: ["beginner"] },
        "beginner"
      )
    ).toBe(true);
  });

  it("filterVisibleNotifications이 individual 대상을 올바르게 판별", () => {
    const list = [
      { id: "1", status: "sent", target_type: "all" },
      { id: "2", status: "sent", target_type: "individual", target_user_ids: ["u9"] },
      { id: "3", status: "sent", target_type: "individual", target_user_ids: ["u1"] },
    ];
    const visible = filterVisibleNotifications(list, NOW, null, "u9");
    expect(visible.map((n) => n.id)).toEqual(["1", "2"]);
  });
});

describe("알림 임시저장 검증 완화", () => {
  it("draft는 제목만 있어도 통과(내용/대상 비어도 OK)", () => {
    const r = validateNotificationPayload({
      type: "",
      title: "초안 제목",
      message: "",
      targetType: "",
      status: "draft",
    });
    expect(r.ok).toBe(true);
    expect(r.normalized.title).toBe("초안 제목");
    // 빈 type/targetType은 기본값으로 정규화
    expect(r.normalized.type).toBe("event");
    expect(r.normalized.targetType).toBe("all");
    expect(r.normalized.message).toBe("");
  });

  it("draft에서 individual 대상이어도 targetUserIds 없이 통과", () => {
    const r = validateNotificationPayload({
      type: "event",
      title: "개인 초안",
      message: "",
      targetType: "individual",
      targetUserIds: [],
      status: "draft",
    });
    expect(r.ok).toBe(true);
    expect(r.normalized.targetType).toBe("individual");
    expect(r.normalized.targetUserIds).toEqual([]);
  });

  it("draft도 제목이 없으면 실패", () => {
    const r = validateNotificationPayload({ title: "", status: "draft" });
    expect(r.ok).toBe(false);
    expect(r.errors.title).toBeDefined();
  });
});

describe("알림 개인 발송 검증(sent)", () => {
  const base = {
    type: "general",
    title: "개인 알림",
    message: "선택한 학습자에게만 발송됩니다.",
    targetType: "individual",
    targetUserIds: ["u1", "u2"],
    status: "sent",
  };

  it("유효한 개인 발송 통과 + 중복 제거", () => {
    const r = validateNotificationPayload({
      ...base,
      targetUserIds: ["u2", "u1", "u2"],
    });
    expect(r.ok).toBe(true);
    expect(r.normalized.targetUserIds.sort()).toEqual(["u1", "u2"]);
  });

  it("individual 대상인데 targetUserIds 없으면 실패", () => {
    const r = validateNotificationPayload({ ...base, targetUserIds: [] });
    expect(r.ok).toBe(false);
    expect(r.errors.targetUserIds).toBeDefined();
  });

  it("individual이 아닌 대상에서 targetUserIds는 무시되고 빈 배열로 정규화", () => {
    const r = validateNotificationPayload({
      ...base,
      targetType: "all",
      targetUserIds: ["u1"],
    });
    expect(r.ok).toBe(true);
    expect(r.normalized.targetUserIds).toEqual([]);
  });
});

describe("기존 발송 검증 회귀", () => {
  const validAll = {
    type: "general",
    title: "알림 기능 테스트",
    message: "알림 기능이 정상적으로 작동하는지 확인하는 테스트입니다.",
    targetType: "all",
    targetLevels: [],
    status: "sent",
  };

  it("sent에서 빈 내용은 여전히 차단", () => {
    const r = validateNotificationPayload({ ...validAll, message: "" });
    expect(r.ok).toBe(false);
    expect(r.errors.message).toBeDefined();
  });

  it("sent에서 잘못된 targetType 차단(individual은 유효)", () => {
    const r = validateNotificationPayload({ ...validAll, targetType: "everyone" });
    expect(r.ok).toBe(false);
    expect(r.errors.targetType).toBeDefined();
  });
});

describe("개인 발송 대상 정제(filterIndividualTargetUserIds)", () => {
  const valid = new Set(["u1", "u2", "u3"]);

  it("존재하는 사용자 ID만 남긴다", () => {
    expect(filterIndividualTargetUserIds(["u1", "uX", "u2", "uY"], valid).sort()).toEqual(["u1", "u2"]);
  });

  it("관리자 계정(유효 집합에 없음)은 제외된다", () => {
    // 관리자 id는 validNonAdminUserIds 집합에 포함되지 않으므로 거부
    expect(filterIndividualTargetUserIds(["admin1", "u1"], valid)).toEqual(["u1"]);
  });

  it("빈 값/공백은 제거된다", () => {
    expect(filterIndividualTargetUserIds(["", "  ", "u1", null, undefined], valid)).toEqual(["u1"]);
  });

  it("중복 ID는 한 번만 남는다(순서 유지)", () => {
    expect(filterIndividualTargetUserIds(["u2", "u1", "u2", "u1", "u3"], valid)).toEqual(["u2", "u1", "u3"]);
  });

  it("모두 무효면 빈 배열 반환(서버에서 sent 발송 시 거부)", () => {
    expect(filterIndividualTargetUserIds(["admin1", "ghost"], valid)).toEqual([]);
  });

  it("입력이 배열이 아니면 빈 배열", () => {
    expect(filterIndividualTargetUserIds(null, valid)).toEqual([]);
    expect(filterIndividualTargetUserIds(undefined, valid)).toEqual([]);
  });
});

describe("sendNotificationApi 한국어 오류 변환(extractNotificationErrorMessage)", () => {
  it("non-2xx 응답에서 함수 본문의 한국어 검증 메시지를 추출한다", async () => {
    const { extractNotificationErrorMessage } = await import("../services/notificationService");
    const axiosErr = {
      response: {
        data: {
          ok: false,
          error: "validation_error",
          errors: {
            targetUserIds: "선택한 학습자 정보를 확인할 수 없습니다. 다시 선택해 주세요.",
          },
        },
      },
    };
    expect(extractNotificationErrorMessage(axiosErr)).toBe(
      "선택한 학습자 정보를 확인할 수 없습니다. 다시 선택해 주세요."
    );
  });

  it("errors가 여러 필드면 공백으로 이어붙인다", async () => {
    const { extractNotificationErrorMessage } = await import("../services/notificationService");
    const msg = extractNotificationErrorMessage({
      response: { data: { errors: { title: "제목을 입력해 주세요.", message: "내용을 입력해 주세요." } } },
    });
    expect(msg).toContain("제목을 입력해 주세요.");
    expect(msg).toContain("내용을 입력해 주세요.");
  });

  it("본문이 없는 에러는 한국어 기본 문구로 변환한다(영어 노출 금지)", async () => {
    const { extractNotificationErrorMessage } = await import("../services/notificationService");
    expect(extractNotificationErrorMessage(new Error("Network Error"))).toBe(
      "알림 발송에 실패했습니다. 다시 시도해 주세요."
    );
    expect(extractNotificationErrorMessage(null)).toBe(
      "알림 발송에 실패했습니다. 다시 시도해 주세요."
    );
  });

  it("error 필드만 있는 경우 해당 메시지를 사용한다", async () => {
    const { extractNotificationErrorMessage } = await import("../services/notificationService");
    expect(extractNotificationErrorMessage({ response: { data: { error: "forbidden" } } })).toBe("forbidden");
  });
});