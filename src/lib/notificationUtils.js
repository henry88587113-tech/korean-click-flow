import { getLevelLabel } from "@/lib/levelLabels";
import { getSegmentLabel } from "@/lib/notificationSegments";

export const NOTIFICATION_TYPE_LABELS = {
  event: "이벤트",
  general: "일반 공지",
  homework: "숙제",
};

export function getNotificationTypeLabel(type) {
  return NOTIFICATION_TYPE_LABELS[type] || "알림";
}

export function formatTimeAgo(iso) {
  if (!iso) return "";
  const ms = new Date(iso).getTime();
  if (!Number.isFinite(ms)) return "";
  const diff = Date.now() - ms;
  if (diff < 0) return "방금 전";
  const min = Math.floor(diff / 60000);
  if (min < 1) return "방금 전";
  if (min < 60) return `${min}분 전`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}시간 전`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}일 전`;
  const d = new Date(iso);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

export function formatTargetLabel(notification, nameById) {
  if (!notification) return "";
  if (notification.target_segment) return getSegmentLabel(notification.target_segment);
  if (notification.target_type === "all") return "전체 학습자";
  if (notification.target_type === "levels") {
    const levels = Array.isArray(notification.target_levels)
      ? notification.target_levels
      : [];
    if (levels.length === 0) return "특정 레벨";
    return levels.map((l) => getLevelLabel(l)).join(", ");
  }
  if (notification.target_type === "individual") {
    const ids = Array.isArray(notification.target_user_ids)
      ? notification.target_user_ids
      : [];
    if (ids.length === 0) return "개인 학습자";
    if (nameById) {
      const names = ids.map((id) => nameById[id] || id);
      return `개인: ${names.join(", ")}`;
    }
    return `개인 학습자 (${ids.length}명)`;
  }
  return "";
}

export function formatDateTime(iso) {
  if (!iso) return "";
  // 플랫폼 DB created_date/updated_date는 Z/offset 없이 UTC로 저장됨.
  // new Date()는 timezone 표기가 없으면 로컬로 해석하므로 9시간 어긋남.
  // Z 또는 ±offset이 없으면 UTC로 간주해 Z를 붙인다(소수초는 안전하게 제거).
  const s = String(iso);
  const hasTz = /[zZ]$|[+-]\d{2}:?\d{2}$/.test(s);
  const normalized = hasTz ? s : s.replace(/\.\d+$/, "") + "Z";
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(
    d.getHours()
  )}:${p(d.getMinutes())}`;
}

/**
 * 알림 linkUrl 이동 헬퍼.
 * - "/..." 내부 경로는 SPA navigate.
 * - "http(s)://..." 외부 URL은 보안 속성으로 새 창.
 * - 그 외(빈 값 등)는 무시.
 * 외부 URL 허용 여부는 서버(sendNotification) 보안 검증 규칙을 따른다.
 */
export function openNotificationLink(navigate, linkUrl) {
  if (!linkUrl) return;
  if (/^https?:\/\//i.test(linkUrl)) {
    window.open(linkUrl, "_blank", "noopener,noreferrer");
    return;
  }
  if (linkUrl.startsWith("/")) navigate(linkUrl);
}

/**
 * 공지사항 자동 '새 소식' 알림의 출처 종류.
 */
export const NEWS_SOURCE_TYPES = ["notice", "promotion_video"];

/**
 * 공지사항 메뉴 빨간 배지 계산(순수).
 * - 자동 '새 소식' 알림(sourceType이 notice/promotion_video) 중 읽지 않은 것이 하나라도 있으면 true.
 * - 기존 알림 종 배지(unreadCount) 계산과 무관하며, 일반 알림은 배지에 영향을 주지 않는다.
 * @param {Array<{sourceType?:string, isRead?:boolean}>} notifications
 */
export function hasUnreadNews(notifications) {
  if (!Array.isArray(notifications)) return false;
  return notifications.some(
    (n) => NEWS_SOURCE_TYPES.includes(n?.sourceType) && !n?.isRead
  );
}