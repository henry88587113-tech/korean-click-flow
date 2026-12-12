import { Bell, User, Megaphone, Clock, CheckCircle2, XCircle, BarChart3, Send } from "lucide-react";

const CARDS = [
  { key: "total", label: "전체 알림", Icon: Bell, color: "text-slate-600", bg: "bg-slate-100" },
  { key: "personal", label: "개인 알림", Icon: User, color: "text-blue-600", bg: "bg-blue-50" },
  { key: "broadcast", label: "전체 공지", Icon: Megaphone, color: "text-emerald-600", bg: "bg-emerald-50" },
  { key: "scheduled", label: "예약 발송", Icon: Clock, color: "text-amber-600", bg: "bg-amber-50" },
  { key: "sent", label: "발송 완료", Icon: CheckCircle2, color: "text-emerald-600", bg: "bg-emerald-50" },
  { key: "failed", label: "발송 실패", Icon: XCircle, color: "text-red-600", bg: "bg-red-50" },
  { key: "avgReadRate", label: "평균 읽음률", Icon: BarChart3, color: "text-purple-600", bg: "bg-purple-50" },
  { key: "todaySent", label: "오늘 발송", Icon: Send, color: "text-blue-600", bg: "bg-blue-50" },
];

/**
 * 상단 KPI 카드 8종(실제 데이터 기반).
 * avgReadRate가 null이면 "집계 불가" 표시(추정치 금지).
 */
export default function NotificationKpiCards({ kpis }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
      {CARDS.map((c) => {
        const v = kpis?.[c.key];
        const display =
          c.key === "avgReadRate"
            ? v == null
              ? "집계 불가"
              : `${Math.round(v * 100)}%`
            : `${v ?? 0}건`;
        const Icon = c.Icon;
        return (
          <div key={c.key} className="rounded-2xl border border-slate-200 bg-white p-3">
            <span className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${c.bg}`}>
              <Icon className={`h-4 w-4 ${c.color}`} aria-hidden="true" />
            </span>
            <p className="mt-2 text-xs text-slate-500">{c.label}</p>
            <p className="mt-0.5 text-lg font-bold text-slate-800">{display}</p>
          </div>
        );
      })}
    </div>
  );
}