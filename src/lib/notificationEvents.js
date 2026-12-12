/**
 * 알림 상태 변경을 여러 useNotifications 인스턴스(알림 종·공지사항 메뉴 배지 등)에
 * 전파하는 가벼운 이벤트 유틸.
 *
 * - 한 인스턴스가 markRead/markAllRead/markNewsRead로 상태를 바꾸면 broadcast 하고,
 *   다른 인스턴스는 이벤트를 듣어 refetch 한다.
 * - 기존 알림 종 배지/읽음 처리 로직은 변경하지 않으며, 단지 인스턴스 간 동기화만 추가한다.
 */
export const NOTIFICATIONS_CHANGED_EVENT = "malmonclick:notifications-changed";

export function broadcastNotificationsChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_CHANGED_EVENT));
  }
}