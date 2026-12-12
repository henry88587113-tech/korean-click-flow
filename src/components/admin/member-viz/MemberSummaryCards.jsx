import React from "react";
import { Users, Crown, User, BadgeCheck } from "lucide-react";
import { ratioPct } from "@/lib/memberVisualizationStats";

/**
 * 회원 관리 상단 요약 카드 4종.
 * - 전체 회원 / 유료회원 / 무료회원 / 프로필 작성 완료
 * - 관리자는 집계에서 제외된 stats를 받아 그대로 표시한다.
 * - 만료회원은 별도 카드 없이 회원 구분 차트에서 표시.
 */
export default function MemberSummaryCards({ stats }) {
  const { total = 0, premium = 0, free = 0, profileComplete = 0 } = stats || {};
  const cards = [
    {
      key: "total",
      label: "전체 회원",
      count: total,
      icon: Users,
      iconColor: "text-blue-600",
      iconBg: "bg-blue-50",
      showRatio: false,
    },
    {
      key: "premium",
      label: "유료회원",
      count: premium,
      icon: Crown,
      iconColor: "text-emerald-600",
      iconBg: "bg-emerald-50",
      showRatio: true,
    },
    {
      key: "free",
      label: "무료회원",
      count: free,
      icon: User,
      iconColor: "text-slate-600",
      iconBg: "bg-slate-100",
      showRatio: true,
    },
    {
      key: "profile",
      label: "프로필 작성 완료",
      count: profileComplete,
      icon: BadgeCheck,
      iconColor: "text-indigo-600",
      iconBg: "bg-indigo-50",
      showRatio: true,
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {cards.map((c) => {
        const Icon = c.icon;
        const ratio = total > 0 ? c.count / total : 0;
        return (
          <div
            key={c.key}
            className="rounded-xl border border-slate-200 bg-white p-4"
          >
            <div className="flex items-center gap-2">
              <span className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${c.iconBg}`}>
                <Icon className={`h-4 w-4 ${c.iconColor}`} />
              </span>
              <span className="text-xs font-medium text-slate-500">{c.label}</span>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-800">{c.count}명</p>
            {c.showRatio && (
              <p className="mt-0.5 text-[11px] text-slate-400">
                전체의 {ratioPct(ratio)}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}