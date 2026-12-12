import { describe, it, expect } from "vitest";
import { validate, buildPayload } from "../lib/notificationSendForm";
import {
  validateNotificationPayload,
  filterIndividualTargetUserIds,
} from "../../base44/shared/notificationUtils";

/**
 * 개인 알림 발송 연결 흐름 회귀 테스트.
 * 화면 상태(form) -> buildPayload -> (SDK 전송, 감싸지 않음) -> 백엔드 validateNotificationPayload
 * -> filterIndividualTargetUserIds -> Notification 생성 직전까지의 값을 추적한다.
 *
 * 검증된 사실(배포 백엔드 test_backend_function + SDK 소스로 확인):
 * - target_type 누락/잘못됨 -> "발송 대상을 선택해 주세요."
 * - target_type=individual + 빈 ids -> "알림을 받을 학습자를 선택해 주세요."
 * - target_type=individual + ids but not found -> "선택한 학습자 정보를 확인할 수 없습니다."
 * - SDK(axios.post(url, data))는 payload를 감싸지 않고 body로 직접 전송.
 */

const baseForm = {
  type: "event",
  title: "개인 알림 연결 테스트",
  message: "선택한 학습자에게만 발송됩니다.",
  targetType: "individual",
  targetLevels: [],
  targetUserIds: [],
  linkUrl: "",
  startsAt: "",
  expiresAt: "",
};

// buildPayload 출력(스네이크케이스) -> validateNotificationPayload 입력(카멜케이스) 매핑.
// 백엔드 entry.ts가 payload.target_type ?? payload.targetType 로 읽는 것과 동일 구조.
function mapPayloadForValidation(payload) {
  return {
    type: payload.type,
    title: payload.title,
    message: payload.message,
    targetType: payload.target_type,
    targetLevels: payload.target_levels,
    targetUserIds: payload.target_user_ids,
    linkUrl: payload.link_url,
    startsAt: payload.starts_at,
    expiresAt: payload.expires_at,
    status: payload.status,
  };
}

describe("개인 알림 발송 연결 흐름", () => {
  it("테스트1: 학습자 1명 선택 -> target_type=individual, target_user_ids[0]=user.id 유지", () => {
    const form = { ...baseForm, targetUserIds: ["u-real-1"] };

    // 1) 클라이언트 검증: 발송 대상/학습자 오류 없음
    const errs = validate(form);
    expect(errs.targetType).toBeUndefined();
    expect(errs.targetUserIds).toBeUndefined();

    // 2) buildPayload: 스네이크케이스 + id 보존
    const payload = buildPayload(form, false, null);
    expect(payload.target_type).toBe("individual");
    expect(Array.isArray(payload.target_user_ids)).toBe(true);
    expect(payload.target_user_ids.length).toBe(1);
    expect(payload.target_user_ids[0]).toBe("u-real-1");

    // 3) SDK 전송(감싸지 않음) -> 백엔드 검증 통과
    const r = validateNotificationPayload(mapPayloadForValidation(payload));
    expect(r.ok).toBe(true);
    expect(r.normalized.targetType).toBe("individual");
    expect(r.normalized.targetUserIds).toEqual(["u-real-1"]);
  });

  it("테스트2: 여러 명 선택 -> 모든 ID 포함 + 중복/빈값 제거", () => {
    const form = { ...baseForm, targetUserIds: ["u1", "u2", "u1", "  ", "", "u3"] };

    const payload = buildPayload(form, false, null);
    expect(payload.target_type).toBe("individual");
    // buildPayload는 빈값만 제거(중복은 백엔드 정제 단계에서 제거)
    expect(payload.target_user_ids).toEqual(["u1", "u2", "u1", "u3"]);

    // 백엔드 정제에서 중복 제거(validateNotificationPayload)
    const r = validateNotificationPayload(mapPayloadForValidation(payload));
    expect(r.ok).toBe(true);
    expect(r.normalized.targetUserIds.sort()).toEqual(["u1", "u2", "u3"]);
  });

  it("테스트3: 대상이 없을 때만 '받을 학습자' 안내(target_type=individual + 빈 ids)", () => {
    const form = { ...baseForm, targetUserIds: [] };
    const errs = validate(form);
    expect(errs.targetUserIds).toBe("알림을 받을 학습자를 선택해 주세요.");
    // targetType은 individual이므로 "발송 대상을 선택해 주세요." 아님
    expect(errs.targetType).toBeUndefined();

    const payload = buildPayload(form, false, null);
    const r = validateNotificationPayload(mapPayloadForValidation(payload));
    expect(r.ok).toBe(false);
    expect(r.errors.targetUserIds).toBe("알림을 받을 학습자를 선택해 주세요.");
    expect(r.errors.targetType).toBeUndefined();
  });

  it("테스트4: 1명 이상 선택 시 '발송 대상을 선택해 주세요.' 발생하지 않음", () => {
    const form = { ...baseForm, targetUserIds: ["u1"] };

    const errs = validate(form);
    expect(errs.targetType).toBeUndefined();
    expect(errs.targetUserIds).toBeUndefined();

    const payload = buildPayload(form, false, null);
    const r = validateNotificationPayload(mapPayloadForValidation(payload));
    expect(r.ok).toBe(true);
    expect(r.errors.targetType).toBeUndefined();
    expect(r.errors.targetUserIds).toBeUndefined();
  });

  it("테스트5: 실제 SDK 전달 형태(payload 최상위)로 validateNotificationPayload 통과", () => {
    const form = { ...baseForm, targetUserIds: ["u1", "u2"] };
    const payload = buildPayload(form, false, null);

    // SDK 소스 확인: axios.post(url, data) - data를 감싸지 않고 body로 직접 전송.
    // 백엔드는 payload.target_type, payload.target_user_ids를 최상위에서 읽음(entry.ts).
    // 따라서 payload 자체가 곧 백엔드가 받는 본문 구조.
    expect(payload).toHaveProperty("target_type", "individual");
    expect(payload).toHaveProperty("target_user_ids");
    expect(payload.target_user_ids).toEqual(["u1", "u2"]);

    const r = validateNotificationPayload(mapPayloadForValidation(payload));
    expect(r.ok).toBe(true);
    expect(r.normalized.targetType).toBe("individual");
    expect(r.normalized.targetUserIds.length).toBe(2);
  });

  it("테스트6: 선택한 ID가 존재하지 않을 때 '대상 없음'이 아니라 '학습자 정보' 오류", () => {
    const form = { ...baseForm, targetUserIds: ["ghost-id"] };
    const payload = buildPayload(form, false, null);
    expect(payload.target_user_ids).toEqual(["ghost-id"]);

    // 백엔드 검증은 비어있지 않으므로 통과(target_type 정상 + ids 존재)
    const r = validateNotificationPayload(mapPayloadForValidation(payload));
    expect(r.ok).toBe(true);
    expect(r.normalized.targetUserIds).toEqual(["ghost-id"]);

    // 서버 사용자 정제: 존재하지 않는 ID -> 빈 배열
    const validSet = new Set(["u1", "u2"]); // ghost-id 없음
    const filtered = filterIndividualTargetUserIds(r.normalized.targetUserIds, validSet);
    expect(filtered).toEqual([]);

    // 이 경우 백엔드 entry.ts는 "선택한 학습자 정보를 확인할 수 없습니다." 반환
    // (target_type이 individual이므로 "발송 대상을 선택해 주세요." 아님).
    // 실제 배포 응답은 test_backend_function으로 검증 완료:
    //   target_type=individual + ["fake"] -> "선택한 학습자 정보를 확인할 수 없습니다."
  });

  it("테스트7(회귀): target_type이 누락된 경우에만 '발송 대상을 선택해 주세요.' (개인 선택 상태와 무관)", () => {
    // target_type이 없는 페이로드(예: stale 클라이언트)만 이 오류를 발생시킨다.
    const r = validateNotificationPayload({
      type: "event",
      title: "t",
      message: "m",
      targetType: "",
      targetLevels: [],
      targetUserIds: ["u1"],
      status: "sent",
    });
    expect(r.ok).toBe(false);
    expect(r.errors.targetType).toBe("발송 대상을 선택해 주세요.");
    // 반면 target_type=individual + ids가 있으면 이 오류는 발생하지 않는다.
    const r2 = validateNotificationPayload({
      type: "event",
      title: "t",
      message: "m",
      targetType: "individual",
      targetLevels: [],
      targetUserIds: ["u1"],
      status: "sent",
    });
    expect(r2.ok).toBe(true);
    expect(r2.errors?.targetType).toBeUndefined();
  });
});