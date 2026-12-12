import { normalizeStatus, STATUS_META } from "@/lib/adminNotificationStats";

/**
 * 알림 상태 배지. 기존 status(draft/sent/cancelled)를 정책 라벨로 정규화.
 * sent + 미래 starts_at → 예약, sent + 과거 expires_at → 만료.
 */
export default function NotificationStatusBadge({ notification }) {
  const st = normalizeStatus(notification);
  const meta = STATUS_META[st] || STATUS_META.scheduled;
  return (
    <span className={`inline-flex rounded-md px-2 py-0.5 text-xs font-semibold ${meta.className}`}>
      {meta.label}
    </span>
  );
}