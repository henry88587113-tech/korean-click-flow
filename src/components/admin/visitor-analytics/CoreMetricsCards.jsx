import React from "react";
import { Globe, Users, User, UserX, UserPlus, Repeat, Eye, MousePointerClick, Clock, Timer, AlertCircle, Percent } from "lucide-react";
import { formatDuration } from "@/lib/visitorAnalyticsStats";

export default function CoreMetricsCards({ m }) {
  const cards = [
    { label: "총 방문 세션", value: m.totalSessions, icon: Globe },
    { label: "고유 방문자", value: m.uniqueVisitors, icon: Users },
    { label: "로그인 방문자", value: m.loginVisitors, icon: User },
    { label: "비로그인 방문자", value: m.guestVisitors, icon: UserX },
    { label: "신규 방문자", value: m.newVisitors, icon: UserPlus },
    { label: "재방문자", value: m.returningVisitors, icon: Repeat },
    { label: "총 페이지뷰", value: m.totalPageViews, icon: Eye },
    { label: "방문당 평균 PV", value: m.avgPageViews, icon: MousePointerClick },
    { label: "평균 체류시간", value: formatDuration(m.avgDuration), icon: Clock },
    { label: "평균 세션시간", value: formatDuration(m.avgSessionTime), icon: Timer },
    { label: "이탈 세션", value: m.bounceCount, icon: AlertCircle },
    { label: "이탈률", value: `${m.bounceRate}%`, icon: Percent },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
      {cards.map((c) => (
        <div key={c.label} className="rounded-xl border bg-card p-3 sm:p-4">
          <c.icon className="h-4 w-4 text-blue-600" />
          <p className="mt-2 text-xs text-slate-500">{c.label}</p>
          <p className="mt-1 text-lg font-bold tabular-nums">{c.value}</p>
        </div>
      ))}
    </div>
  );
}