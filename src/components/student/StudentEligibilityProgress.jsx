import React from "react";
import { CheckCircle2, Circle, AlertTriangle } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

function formatValue(item, t) {
  if (item.current === null || item.current === undefined) {
    return t("p4.eligibility.dataInsufficient");
  }
  if (typeof item.target === "boolean") {
    return item.met ? t("p4.eligibility.completed") : t("p4.eligibility.incomplete");
  }
  const cur = Number(item.current);
  const tgt = Number(item.target);
  const unit = item.unit || "";
  if (!Number.isFinite(cur)) return t("p4.eligibility.dataInsufficient");
  if (item.met) {
    return `${cur}${unit} / ${tgt}${unit}`;
  }
  const remaining = Math.max(0, tgt - cur);
  return t("p4.eligibility.remainingAmount", { current: cur, unit, target: tgt, rem: remaining });
}

/**
 * 학생증 자격 진행률 표시.
 * 각 항목: 충족=초록 체크, 미충족=현재값/목표/남은량, 계산 불가=데이터 부족.
 */
export default function StudentEligibilityProgress({ eligibility }) {
  const { t } = useI18n();
  if (!eligibility) return null;
  const remaining = (eligibility.missingRequirements || []).length;

  return (
    <div className="space-y-3">
      <ul className="space-y-2">
        {eligibility.requirements.map((r) => {
          const incalculable = r.current === null || r.current === undefined;
          return (
            <li
              key={r.key}
              className="flex items-center justify-between rounded-lg border border-slate-100 bg-white px-3 py-2.5"
            >
              <span className="flex items-center gap-2 text-sm text-slate-600">
                {r.met ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                ) : incalculable ? (
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                ) : (
                  <Circle className="h-4 w-4 shrink-0 text-slate-300" />
                )}
                {r.label}
              </span>
              <span
                className={`shrink-0 text-sm font-medium ${
                  r.met
                    ? "text-emerald-600"
                    : incalculable
                    ? "text-amber-500"
                    : "text-slate-500"
                }`}
              >
                {formatValue(r, t)}
              </span>
            </li>
          );
        })}
      </ul>
      {!eligibility.allRequirementsMet && eligibility.gatePassed && remaining > 0 && (
        <p className="text-center text-sm font-medium text-slate-500">
          {t("p4.eligibility.remaining", { count: remaining })}
        </p>
      )}
    </div>
  );
}