import React from "react";
import { Crown } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import { getPremiumRemainingDays } from "@/lib/premiumUtils";

function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function PremiumPeriodCard({ accountStatus }) {
  const { t } = useI18n();
  const startedAt = accountStatus?.premium_started_at;
  const expiresAt = accountStatus?.premium_expires_at;
  const remaining = getPremiumRemainingDays(accountStatus);

  const isUnlimited = remaining === Infinity;
  const isExpired = !isUnlimited && remaining <= 0;
  const displayDays = isUnlimited ? null : Math.max(0, remaining);

  // 색상: 7일 이하 노란색, 3일 이하 빨간색, 그 외 기본(녹색)
  const tone = isExpired
    ? { wrap: "border-red-200 bg-red-50", days: "text-red-600", crown: "text-red-500" }
    : displayDays !== null && displayDays <= 3
      ? { wrap: "border-red-200 bg-red-50", days: "text-red-600", crown: "text-red-500" }
      : displayDays !== null && displayDays <= 7
        ? { wrap: "border-amber-200 bg-amber-50", days: "text-amber-600", crown: "text-amber-500" }
        : { wrap: "border-emerald-200 bg-emerald-50", days: "text-emerald-600", crown: "text-emerald-500" };

  const remainingText = isUnlimited
    ? t("premium.dashboard.periodCard.unlimited")
    : isExpired
      ? t("premium.dashboard.periodCard.expired")
      : t("premium.dashboard.periodCard.remainingDays", { days: displayDays });

  return (
    <div className={`rounded-2xl border p-5 ${tone.wrap}`}>
      <div className="flex items-center gap-2">
        <Crown className={`h-5 w-5 ${tone.crown}`} />
        <h3 className="text-sm font-bold text-slate-800">{t("premium.dashboard.periodCard.title")}</h3>
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        <div>
          <p className="text-xs text-slate-500">{t("premium.dashboard.periodCard.startDate")}</p>
          <p className="text-sm font-semibold text-slate-700">{formatDate(startedAt) || "—"}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">{t("premium.dashboard.periodCard.endDate")}</p>
          <p className="text-sm font-semibold text-slate-700">{formatDate(expiresAt) || "—"}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">{t("premium.dashboard.periodCard.remaining")}</p>
          <p className={`text-sm font-bold ${tone.days}`}>{remainingText}</p>
        </div>
      </div>
    </div>
  );
}