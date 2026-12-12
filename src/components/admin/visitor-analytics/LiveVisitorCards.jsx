import React from "react";
import { Globe, User, UserX, Smartphone, Tablet, Monitor, Shield, GraduationCap, Eye } from "lucide-react";

export default function LiveVisitorCards({ liveStats }) {
  const { total, authenticated, guest, devices, roles } = liveStats;
  const cards = [
    { label: "현재 방문자", value: total, icon: Globe, color: "text-blue-600" },
    { label: "로그인 방문자", value: authenticated, icon: User, color: "text-emerald-600" },
    { label: "비로그인 방문자", value: guest, icon: UserX, color: "text-slate-500" },
    { label: "모바일", value: devices.mobile || 0, icon: Smartphone, color: "text-purple-500" },
    { label: "태블릿", value: devices.tablet || 0, icon: Tablet, color: "text-orange-500" },
    { label: "PC", value: devices.desktop || 0, icon: Monitor, color: "text-indigo-500" },
    { label: "관리자 접속자", value: roles.admin, icon: Shield, color: "text-red-500" },
    { label: "학생 접속자", value: roles.user, icon: GraduationCap, color: "text-teal-500" },
    { label: "게스트 접속자", value: roles.guest, icon: Eye, color: "text-slate-400" },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-3">
      {cards.map((c) => (
        <div key={c.label} className="rounded-xl border bg-card p-3 sm:p-4">
          <c.icon className={`h-5 w-5 ${c.color}`} />
          <p className="mt-2 text-xs text-slate-500">{c.label}</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{c.value}명</p>
        </div>
      ))}
    </div>
  );
}