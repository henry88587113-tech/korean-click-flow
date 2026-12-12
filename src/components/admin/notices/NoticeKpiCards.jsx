import {
  Megaphone,
  Eye,
  CalendarClock,
  CheckCircle2,
  EyeOff,
  Pin,
  BarChart3,
  CalendarDays,
} from "lucide-react";
import { deriveNoticeStatus } from "@/lib/noticeManagementUtils";

const CARDS = [
  { key: "total", label: "전체 공지", icon: Megaphone, color: "text-slate-700", bg: "bg-slate-100" },
  { key: "active", label: "공개 중", icon: Eye, color: "text-green-700", bg: "bg-green-100" },
  { key: "scheduled", label: "예약 공개", icon: CalendarClock, color: "text-amber-700", bg: "bg-amber-100" },
  { key: "ended", label: "종료", icon: CheckCircle2, color: "text-purple-700", bg: "bg-purple-100" },
  { key: "hidden", label: "비공개", icon: EyeOff, color: "text-slate-600", bg: "bg-slate-200" },
  { key: "pinned", label: "고정 공지", icon: Pin, color: "text-amber-700", bg: "bg-amber-100" },
  { key: "todayViews", label: "오늘 조회수", icon: BarChart3, color: "text-blue-700", bg: "bg-blue-100" },
  { key: "monthViews", label: "이번 달 조회수", icon: CalendarDays, color: "text-blue-700", bg: "bg-blue-100" },
];

export default function NoticeKpiCards({ items }) {
  const now = Date.now();
  const counts = {
    total: items.length,
    active: 0,
    scheduled: 0,
    ended: 0,
    hidden: 0,
    draft: 0,
    pinned: 0,
  };
  for (const n of items) {
    const s = deriveNoticeStatus(n, now);
    if (counts[s] !== undefined) counts[s] += 1;
    if (n.isPinned) counts.pinned += 1;
  }
  const values = {
    total: counts.total,
    active: counts.active,
    scheduled: counts.scheduled,
    ended: counts.ended,
    hidden: counts.hidden,
    pinned: counts.pinned,
    todayViews: "데이터 없음",
    monthViews: "데이터 없음",
  };
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {CARDS.map((c) => {
        const Icon = c.icon;
        return (
          <div
            key={c.key}
            className="flex h-full flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-4 text-center"
          >
            <div className={`mb-2 inline-flex rounded-lg ${c.bg} p-2`}>
              <Icon className={`h-4 w-4 ${c.color}`} />
            </div>
            <div className="whitespace-nowrap text-xl font-bold leading-tight text-slate-800">
              {values[c.key]}
            </div>
            <div className="mt-0.5 whitespace-nowrap text-xs text-slate-500">{c.label}</div>
          </div>
        );
      })}
    </div>
  );
}