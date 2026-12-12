import { Bug, MessageCircle, Info, Gift, User, Users, Megaphone } from "lucide-react";
import { KIND_META } from "@/lib/adminNotificationStats";

const ICONS = { Bug, MessageCircle, Info, Gift, User, Users, Megaphone };

/**
 * 알림 종류 배지(아이콘 + 연한 배경색).
 * 색상 토큰은 KIND_META에 리터럴로 정의되어 Tailwind purge 대상에 포함됨.
 */
export default function NotificationTypeBadge({ kind }) {
  const meta = KIND_META[kind] || KIND_META.broadcast;
  const Icon = ICONS[meta.icon] || Megaphone;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full ${meta.bg} ${meta.text} px-2 py-0.5 text-xs font-medium`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {meta.label}
    </span>
  );
}