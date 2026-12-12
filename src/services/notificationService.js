import { base44 } from "@/api/base44Client";

/**
 * 학습자 알림 조회/읽음 처리 서비스 + 관리자 알림 CRUD.
 * 학습자용 API는 Backend Function(getMyNotifications / markNotificationRead / markAllNotificationsRead) 호출.
 * 관리자용 CRUD는 Notification 엔티티를 직접 사용(RLS가 관리자 권한을 서버에서 검증).
 */

function unwrap(response) {
  const data = response?.data ?? response;
  return data;
}

export async function fetchMyNotifications(filter = "all") {
  const res = await base44.functions.invoke("getMyNotifications", { filter });
  const data = unwrap(res);
  if (!data || data.ok !== true) {
    throw new Error(data?.error || "알림 조회에 실패했습니다.");
  }
  return data;
}

// 읽음 처리 백엔드 오류 코드 -> 사용자용 한국어 메시지(영어/HTTP 코드 미노출)
const READ_ERROR_MESSAGES = {
  unauthenticated: "로그인이 필요합니다.",
  admin_excluded: "이 알림을 확인할 권한이 없습니다.",
  not_found: "알림 정보를 찾을 수 없습니다.",
  not_visible: "이 알림을 확인할 권한이 없습니다.",
  notification_id_required: "알림 정보를 찾을 수 없습니다.",
};

function mapReadError(e) {
  const body = e?.response?.data || e?.data;
  const code = body && typeof body === "object" ? body.error : null;
  return (
    READ_ERROR_MESSAGES[code] || "읽음 처리에 실패했습니다. 잠시 후 다시 시도해 주세요."
  );
}

export async function markNotificationReadApi(notificationId) {
  let res;
  try {
    res = await base44.functions.invoke("markNotificationRead", { notificationId });
  } catch (e) {
    // non-2xx: axios 에러에서 함수 본문의 error 코드를 꺼내 한국어로 변환
    throw new Error(mapReadError(e));
  }
  const data = unwrap(res);
  if (!data || data.ok !== true) {
    throw new Error(
      READ_ERROR_MESSAGES[data?.error] ||
        "읽음 처리에 실패했습니다. 잠시 후 다시 시도해 주세요."
    );
  }
  return data;
}

export async function markAllNotificationsReadApi() {
  const res = await base44.functions.invoke("markAllNotificationsRead", {});
  const data = unwrap(res);
  if (!data || data.ok !== true) {
    throw new Error(data?.error || "읽음 처리에 실패했습니다.");
  }
  return data;
}

/**
 * 공지사항 메뉴 '새 소식' 배지 확인 처리.
 * - 현재 사용자에게 보이는 자동 '새 소식' 알림(notice/promotion_video)만 읽음 처리.
 * - 기존 일반 알림 읽음 상태는 변경하지 않는다.
 * - 단건 읽음(markNotificationRead)/모두 읽음(markAllNotificationsRead)과 별개.
 */
export async function markNewsNotificationsReadApi() {
  const res = await base44.functions.invoke("markNewsNotificationsRead", {});
  const data = unwrap(res);
  if (!data || data.ok !== true) {
    throw new Error(data?.error || "읽음 처리에 실패했습니다.");
  }
  return data;
}

// 관리자용 (RLS admin-only)
// admin_archived === true 인 항목은 관리자 발송 목록에서만 숨김(실제 삭제 아님).
// 사용자 알림함(getMyNotifications)에는 이 조건이 적용되지 않는다.
export async function listAdminNotifications() {
  const list = await base44.entities.Notification.list("-created_date", 200);
  const arr = Array.isArray(list) ? list : [];
  // 반복 발송 부모 템플릿(send_method=recurring)은 1회성 발송 목록에서 제외.
  // 회차별 자식 발송 알림(parent_recurring_id)은 실제 발송 기록이므로 그대로 표시.
  return arr.filter((n) => n && n.admin_archived !== true && n.send_method !== "recurring");
}

/**
 * 발송 완료 알림을 관리자 발송 목록에서만 숨김(soft archive).
 * - Notification 엔티티를 실제 삭제하지 않음(사용자 알림함·읽음·배지 영향 없음).
 * - admin_archived를 true로 설정. 사용자 알림 조회 로직에는 영향 없음.
 */
export async function archiveNotification(id) {
  return await base44.entities.Notification.update(id, { admin_archived: true });
}

/**
 * 관리자 알림 발송/초안 저장 (서버 권한 검증).
 * sendNotification Backend Function을 호출하며, 서버에서 user.role === "admin" 검증 후
 * Notification 엔티티를 생성/수정한다. 클라이언트가 임의로 Notification을 직접 생성하지 않는다.
 * @param {object} payload 스네이크케이스 통일: {type,title,message,target_type,target_levels,target_user_ids,link_url,starts_at,expires_at,status,id?}
 *
 * 에러 표시: Base44 SDK가 non-2xx 응답에서 axios 에러를 throw하므로,
 * 함수가 반환한 JSON 본문(ok/errors)을 axios error.response.data에서 꺼내 한국어 메시지로 변환한다.
 * "Request failed with status code 400" 같은 개발자용 영어 문구가 사용자 화면에 노출되지 않는다.
 */
/**
 * Base44 SDK가 non-2xx 응답에서 axios 에러로 throw할 때,
 * 함수가 반환한 JSON 본문(ok/errors)에서 사용자용 한국어 메시지를 추출한다.
 * "Request failed with status code 400" 같은 개발자용 영어 문구가 화면에 노출되지 않도록 한다.
 * @param {any} e axios 에러 또는 일반 에러
 * @returns {string} 사용자 표시용 한국어 메시지
 */
export function extractNotificationErrorMessage(e) {
  const body = e?.response?.data || e?.data;
  if (body && typeof body === "object") {
    const msg = body.errors
      ? Object.values(body.errors).join(" ")
      : body.error || body.message || "";
    if (msg) return String(msg);
  }
  return "알림 발송에 실패했습니다. 다시 시도해 주세요.";
}

export async function sendNotificationApi(payload) {
  let res;
  try {
    res = await base44.functions.invoke("sendNotification", payload);
  } catch (e) {
    // non-2xx 응답: axios error.response.data에서 함수의 JSON 본문 추출
    throw new Error(extractNotificationErrorMessage(e));
  }
  const data = unwrap(res);
  if (!data || data.ok !== true) {
    const msg =
      data && data.errors
        ? Object.values(data.errors).join(" ")
        : data?.error || "알림 발송에 실패했습니다. 다시 시도해 주세요.";
    throw new Error(msg);
  }
  return data;
}

/**
 * 회원 자격별 알림 수신자 미리보기(관리자 전용).
 * 서버에서 User + UserAccountStatus를 기반으로 대상을 계산해 수치만 반환한다.
 * 클라이언트가 사용자 목록을 추측하지 않도록 서버 권위 모델을 유지한다.
 */
export async function previewSegmentApi(segment, includeAdmins = false) {
  let res;
  try {
    res = await base44.functions.invoke("previewNotificationSegment", { segment, include_admins: includeAdmins });
  } catch (e) {
    const body = e?.response?.data || e?.data;
    const msg = body && typeof body === "object" ? (body.error || body.message || "") : "";
    throw new Error(msg || "수신자 미리보기를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
  }
  const data = unwrap(res);
  if (!data || data.ok !== true) {
    throw new Error(data?.error || "수신자 미리보기를 불러오지 못했습니다.");
  }
  return data;
}

/**
 * 예약 알림 즉시 발송(관리자 전용).
 * sendNotificationNow Backend Function이 서버에서 관리자 권한을 검증한 후
 * status=scheduled → sent로 전환한다(이미 발송/취소/실패면 전환되지 않음).
 */
export async function sendNotificationNowApi(id) {
  let res;
  try {
    res = await base44.functions.invoke("sendNotificationNow", { id });
  } catch (e) {
    const body = e?.response?.data || e?.data;
    const msg = body && typeof body === "object" ? (body.message || body.error || "") : "";
    throw new Error(msg || "즉시 발송에 실패했습니다. 잠시 후 다시 시도해 주세요.");
  }
  const data = unwrap(res);
  if (!data || data.ok !== true) {
    throw new Error(data?.message || data?.error || "즉시 발송에 실패했습니다. 다시 시도해 주세요.");
  }
  return data;
}

export async function cancelNotification(id) {
  return await base44.entities.Notification.update(id, { status: "cancelled" });
}

// 임시저장(draft) 알림 실제 삭제 — 아직 사용자에게 발송되지 않은 초안 전용.
// 발송 완료(sent) 알림은 archiveNotification(목록에서만 숨김)을 사용해야 함.
export async function deleteNotification(id) {
  return await base44.entities.Notification.delete(id);
}