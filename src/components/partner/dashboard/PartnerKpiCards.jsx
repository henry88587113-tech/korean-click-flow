import React from "react";
import { Users, UserPlus, Crown, Sparkles, MousePointerClick, CalendarDays, Layers } from "lucide-react";

function Card({ icon: Icon, label, value, color }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <Icon className={`h-5 w-5 ${color}`} />
      <p className="mt-2 text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-bold text-slate-800">{Number(value).toLocaleString()}</p>
    </div>
  );
}

/**
 * 상단 KPI 7종. 모든 값은 getPartnerDashboard 응답 기반 클라이언트 산출.
 */
export default function PartnerKpiCards({ values }) {
  const { totalReferrals, monthSignups, premiumMembers, monthPremium, clicksToday, clicksMonth, clicksTotal } = values;
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
      <Card icon={Users} label="누적 추천회원" value={totalReferrals} color="text-indigo-600" />
      <Card icon={UserPlus} label="이번달 신규회원" value={monthSignups} color="text-blue-600" />
      <Card icon={Crown} label="Premium 회원" value={premiumMembers} color="text-amber-600" />
      <Card icon={Sparkles} label="이번달 Premium 전환" value={monthPremium} color="text-purple-500" />
      <Card icon={MousePointerClick} label="오늘 클릭" value={clicksToday} color="text-blue-600" />
      <Card icon={CalendarDays} label="이번달 클릭" value={clicksMonth} color="text-blue-500" />
      <Card icon={Layers} label="누적 클릭" value={clicksTotal} color="text-indigo-600" />
      <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4 hidden md:block" />
    </div>
  );
}