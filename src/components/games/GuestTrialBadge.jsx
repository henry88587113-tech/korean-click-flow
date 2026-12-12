import React from "react";
import { useI18n } from "@/i18n/I18nContext";

export default function GuestTrialBadge({ completedPlayCount = 0, remainingPlayCount = 5 }) {
  const { t } = useI18n();
  return (
    <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
      {t("p2.guest.trialBadge", { remaining: remainingPlayCount, completed: completedPlayCount })}
    </span>
  );
}