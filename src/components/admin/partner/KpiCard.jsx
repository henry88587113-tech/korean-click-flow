import React from "react";

const TONES = {
  blue: "bg-blue-50 text-blue-600",
  amber: "bg-amber-50 text-amber-600",
  emerald: "bg-emerald-50 text-emerald-600",
  violet: "bg-violet-50 text-violet-600",
  slate: "bg-slate-100 text-slate-600",
};

export default function KpiCard({ icon: Icon, title, value, sub, tone = "blue" }) {
  const iconCls = TONES[tone] || TONES.blue;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconCls}`}>
          {Icon ? <Icon className="h-5 w-5" /> : null}
        </span>
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-slate-500">{title}</p>
          <p className="mt-0.5 text-2xl font-bold leading-none text-slate-900">{value}</p>
        </div>
      </div>
      {sub ? <p className="mt-3 truncate text-[11px] text-slate-500">{sub}</p> : null}
    </div>
  );
}