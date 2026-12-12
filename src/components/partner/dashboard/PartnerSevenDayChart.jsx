import React from "react";
import { last7DaySignupCounts } from "./dashboardUtils";
import { useI18n } from "@/i18n/I18nContext";

function MiniBarChart({ days, color }) {
  const max = Math.max(1, ...days.map((d) => d.count));
  const W = 320, H = 120, pad = 10, gap = 6;
  const barW = (W - pad * 2 - gap * (days.length - 1)) / days.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
      {days.map((d, i) => {
        const h = (d.count / max) * (H - pad * 2 - 16);
        const x = pad + i * (barW + gap);
        const y = H - pad - h;
        return (
          <g key={i}>
            <rect x={x} y={y} width={barW} height={h} rx={3} fill={color} />
            <text x={x + barW / 2} y={H - 2} textAnchor="middle" fontSize="9" fill="#94a3b8">{d.label}</text>
            {d.count > 0 && <text x={x + barW / 2} y={y - 3} textAnchor="middle" fontSize="9" fill="#475569">{d.count}</text>}
          </g>
        );
      })}
    </svg>
  );
}

export default function PartnerSevenDayChart({ referrals }) {
  const { t } = useI18n();
  const days = last7DaySignupCounts(referrals);
  const hasData = days.some((d) => d.count > 0);
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="text-sm font-bold text-slate-900">{t("partner.dash7dayTitle")}</h3>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div>
          <p className="text-xs font-medium text-slate-500">{t("partner.dash7daySignup")}</p>
          {hasData ? (
            <div className="mt-2"><MiniBarChart days={days} color="#3b82f6" /></div>
          ) : (
            <p className="mt-8 text-center text-xs text-slate-400">{t("partner.dash7daySignupEmpty")}</p>
          )}
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500">{t("partner.dash7dayClicks")}</p>
          <p className="mt-8 text-center text-xs text-slate-400">{t("partner.dash7dayClicksEmpty")}</p>
        </div>
      </div>
    </div>
  );
}