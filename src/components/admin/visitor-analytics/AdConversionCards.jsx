import React from "react";
import { Megaphone, MousePointerClick, Percent, UserPlus } from "lucide-react";

/**
 * 광고 유입 → 회원가입 전환 카드 (기간 필터 적용).
 * 모든 수치는 VisitorSession(UTM 유입 방문자)과 UserSignupAttribution(가입 기록)만으로 집계.
 */
export default function AdConversionCards({ stats }) {
  if (!stats) return null;
  const cards = [
    {
      label: "광고 유입 신규가입자",
      value: `${stats.adSignups}명`,
      sub: `기간 내 전체 신규가입 ${stats.totalSignups}명 중 · UTM 유입 가입`,
      icon: UserPlus,
      color: "text-emerald-600",
    },
    {
      label: "Meta 광고 신규가입자",
      value: `${stats.metaSignups}명`,
      sub: `Meta(meta/facebook/instagram) UTM 유입 가입`,
      icon: Megaphone,
      color: "text-blue-600",
    },
    {
      label: "광고 → 가입 전환율",
      value: stats.adConversionRate === null ? "-" : `${stats.adConversionRate}%`,
      sub: `광고 방문자 ${stats.adVisitors}명 · 가입 ${stats.adSignups}명`,
      icon: Percent,
      color: "text-violet-600",
    },
    {
      label: "Meta 광고 → 가입 전환율",
      value: stats.metaConversionRate === null ? "-" : `${stats.metaConversionRate}%`,
      sub: `Meta 방문자 ${stats.metaVisitors}명 · 가입 ${stats.metaSignups}명`,
      icon: MousePointerClick,
      color: "text-indigo-600",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {cards.map((c) => {
        const Icon = c.icon;
        return (
          <div key={c.label} className="rounded-xl border bg-card p-3 sm:p-4">
            <Icon className={`h-4 w-4 ${c.color}`} />
            <p className="mt-2 text-xs text-slate-500">{c.label}</p>
            <p className="mt-1 text-lg font-bold tabular-nums">{c.value}</p>
            <p className="mt-0.5 text-[11px] text-slate-400">{c.sub}</p>
          </div>
        );
      })}
    </div>
  );
}