import React from "react";
import { Check, X } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 수료증 진행률 카드.
 * 기존 useMyCertificates 훅의 templates 배열(서버 계산 conditionResult 포함)을
 * READ ONLY로 받아 진행률만 표시. 발급 로직은 전혀 수정하지 않는다.
 *
 * @param {Array} templates - useMyCertificates().data.templates
 * @param {number} premiumRemainingDays - Premium 남은 일수 (선택)
 */
export default function CertificateProgressCard({ templates, premiumRemainingDays }) {
  const { t } = useI18n();

  // 가장 진행률이 높은 템플릿(또는 첫 번째)을 대표로 표시
  const issued = templates?.some((tp) => tp.eligibilityStatus === "issued");
  const active = templates?.find((tp) => tp.eligibilityStatus !== "issued") || templates?.[0] || null;

  const details = Array.isArray(active?.conditionResult?.details) ? active.conditionResult.details : [];
  const total = details.length || 1;
  const met = details.filter((d) => d.met).length;
  const progress = issued ? 100 : Math.round((met / total) * 100);

  const remainingDaysText = premiumRemainingDays != null && premiumRemainingDays !== Infinity
    ? t("premium.dashboard.certificateProgress.days", { days: premiumRemainingDays })
    : t("premium.dashboard.periodCard.unlimited");

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <span>🏅</span> {t("premium.dashboard.certificateProgress.title")}
        </h3>
        <span className="text-lg font-bold text-emerald-600">{progress}%</span>
      </div>

      {/* 진행률 바 */}
      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${progress}%` }} />
      </div>

      {/* 남은 기간 */}
      <div className="mt-3 flex items-center justify-between text-xs">
        <span className="text-slate-500">{t("premium.dashboard.certificateProgress.remainingDays")}</span>
        <span className="font-semibold text-slate-700">{remainingDaysText}</span>
      </div>

      {/* 조건 요약 */}
      <div className="mt-4 space-y-1.5">
        <p className="text-xs font-medium text-slate-500">{t("premium.dashboard.certificateProgress.conditions")}</p>
        {details.slice(0, 4).map((d, i) => (
          <div key={i} className="flex items-center justify-between text-xs">
            <span className="text-slate-600">{d.label}</span>
            {d.met ? (
              <span className="flex items-center gap-1 text-emerald-600">
                <Check className="h-3.5 w-3.5" />
              </span>
            ) : (
              <span className="flex items-center gap-1 text-slate-400">
                <X className="h-3.5 w-3.5" />
              </span>
            )}
          </div>
        ))}
      </div>

      {issued && (
        <div className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-center">
          <p className="text-xs font-semibold text-emerald-600">{t("premium.dashboard.certificateProgress.issued")}</p>
        </div>
      )}
    </div>
  );
}