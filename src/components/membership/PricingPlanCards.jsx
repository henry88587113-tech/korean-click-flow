import React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n/I18nContext";

const BENEFIT_KEYS = [
  "premium.benefits.studentCard",
  "premium.benefits.certificate",
  "premium.benefits.analysis",
  "premium.benefits.battleTicket",
  "premium.benefits.mission",
  "premium.benefits.history",
];

// plan.code → 번역 키 매핑. 가격 숫자는 Backend 응답 사용, 기간 라벨만 i18n.
const PLAN_LABEL_KEYS = {
  "1m": "premium.plan.oneMonth",
  "6m": "premium.plan.sixMonths",
  "12m": "premium.plan.twelveMonths",
};

function formatPrice(price, symbol) {
  return `${symbol}${Number(price).toLocaleString()}`;
}

export default function PricingPlanCards({ plans, currencySymbol, selectedCode, onSelect }) {
  const { t } = useI18n();

  if (!Array.isArray(plans) || plans.length === 0) {
    return (
      <p className="text-sm text-slate-500">{t("premium.priceLoading")}</p>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {plans.map((plan) => {
        const isSelected = selectedCode === plan.code;
        const popular = plan.code === "12m";
        const labelKey = PLAN_LABEL_KEYS[plan.code];
        const planLabel = labelKey ? t(labelKey) : plan.label;
        const perMonthPrice = (plan.price / plan.duration_months).toFixed(2);
        const perMonthText = t("premium.plan.monthlyEquivalent", { price: `${currencySymbol}${perMonthPrice}` });

        return (
          <button
            key={plan.code}
            type="button"
            onClick={() => onSelect(plan.code)}
            className={cn(
              "relative flex flex-col rounded-2xl border-2 p-5 text-start transition",
              isSelected
                ? "border-blue-500 bg-blue-50 shadow-md"
                : "border-slate-200 bg-white hover:border-blue-300"
            )}
          >
            {popular && (
              <span className="absolute -top-3 start-1/2 -translate-x-1/2 rounded-full bg-blue-600 px-3 py-0.5 text-xs font-bold text-white">
                {t("premium.plan.popular")}
              </span>
            )}
            <h3 className="text-base font-bold text-slate-800">{planLabel}</h3>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {formatPrice(plan.price, currencySymbol)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {perMonthText}
            </p>
            <ul className="mt-4 space-y-1.5">
              {BENEFIT_KEYS.map((key) => (
                <li key={key} className="flex items-center gap-1.5 text-xs text-slate-600">
                  <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  {t(key)}
                </li>
              ))}
            </ul>
            <div
              className={cn(
                "mt-4 rounded-lg py-2 text-center text-sm font-semibold",
                isSelected ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-500"
              )}
            >
              {isSelected ? t("premium.plan.selected") : t("premium.plan.select")}
            </div>
          </button>
        );
      })}
    </div>
  );
}