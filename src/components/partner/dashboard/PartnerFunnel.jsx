import React from "react";
import { MousePointerClick, UserPlus, Crown, ArrowDown } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

function Bar({ value, max, color }) {
  const pct = max > 0 ? Math.max(value > 0 ? 4 : 0, Math.round((value / max) * 100)) : 0;
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export default function PartnerFunnel({ clicks, signups, premium }) {
  const { t } = useI18n();
  const max = Math.max(1, Number(clicks || 0), Number(signups || 0), Number(premium || 0));
  const steps = [
    { icon: MousePointerClick, label: t("partner.funnelClicks"), value: clicks, color: "bg-blue-500", tone: "bg-blue-50 text-blue-600" },
    { icon: UserPlus, label: t("partner.funnelSignups"), value: signups, color: "bg-violet-500", tone: "bg-violet-50 text-violet-600" },
    { icon: Crown, label: t("partner.kpiPremium"), value: premium, color: "bg-amber-500", tone: "bg-amber-50 text-amber-600" },
  ];
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="text-sm font-bold text-slate-900">{t("partner.dashFunnelTitle")}</h3>
      <div className="mt-4 space-y-1">
        {steps.map((s, i) => (
          <div key={i}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${s.tone}`}>
                  <s.icon className="h-4 w-4" />
                </span>
                <span className="text-sm font-medium text-slate-700">{s.label}</span>
              </div>
              <span className="text-lg font-bold tabular-nums text-slate-900">
                {Number(s.value || 0).toLocaleString()}
              </span>
            </div>
            <div className="mt-1.5">
              <Bar value={Number(s.value || 0)} max={max} color={s.color} />
            </div>
            {i < steps.length - 1 && (
              <div className="flex justify-center py-1.5 text-slate-300">
                <ArrowDown className="h-4 w-4" />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}