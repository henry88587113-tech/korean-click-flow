import React from "react";
import { ClipboardCopy, Megaphone, UserPlus, BadgeDollarSign } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

export default function PartnerHowTo() {
  const { t } = useI18n();
  const steps = [
    { icon: ClipboardCopy, text: t("partner.howto1") },
    { icon: Megaphone, text: t("partner.howto2") },
    { icon: UserPlus, text: t("partner.howto3") },
    { icon: BadgeDollarSign, text: t("partner.howto4") },
  ];
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="text-sm font-bold text-slate-900">{t("partner.dashHowToTitle")}</h3>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((s, i) => (
          <div key={i} className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-xs font-bold text-white">
                {i + 1}
              </span>
              <s.icon className="h-4 w-4 text-blue-600" />
            </div>
            <p className="mt-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">
              {t("partner.howtoStepLabel")} {i + 1}
            </p>
            <p className="mt-1 break-keep text-sm leading-5 text-slate-700">{s.text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}