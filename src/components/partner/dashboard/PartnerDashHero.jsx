import React, { useState } from "react";
import { Handshake, Copy, Check } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import { toast } from "sonner";

function StatusBadge({ status }) {
  const { t } = useI18n();
  const map = {
    active: "bg-emerald-50 text-emerald-700 border-emerald-200",
    suspended: "bg-rose-50 text-rose-700 border-rose-200",
    inactive: "bg-slate-100 text-slate-500 border-slate-200",
  };
  const label =
    status === "active" ? t("partner.statusActive")
    : status === "suspended" ? t("partner.statusSuspended")
    : status === "inactive" ? t("partner.statusInactive")
    : "—";
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${map[status] || map.inactive}`}>
      {label}
    </span>
  );
}

export default function PartnerDashHero({ partner }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const name = (partner?.applicant_name || "").trim();
  const code = partner?.partner_code || "";
  const partnerLabel = name ? t("partner.dashPartnerNameFmt", { name }) : t("partner.title");

  const handleCopyCode = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast.success(t("partner.dashCopyDone"));
    } catch {}
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50 via-white to-violet-50 p-5 shadow-sm md:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white">
            <Handshake className="h-6 w-6" />
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-blue-600">{t("partner.title")}</p>
            <h1 className="text-xl font-extrabold text-slate-900">{partnerLabel}</h1>
            <p className="mt-1 text-sm text-slate-500">{t("partner.dashSubtitle")}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={partner?.partner_status} />
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-sm font-semibold text-blue-600">
            {code || "—"}
            {code && (
              <button onClick={handleCopyCode} className="text-slate-400 hover:text-blue-600" aria-label="copy code">
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            )}
          </span>
        </div>
      </div>
      <div className="mt-3 text-xs text-slate-500">
        <span className="font-medium">{t("partner.dashPartnerCodeLabel")}</span>
        <span className="ml-2 text-slate-400">· {t("partner.dashCodeHint")}</span>
      </div>
    </div>
  );
}