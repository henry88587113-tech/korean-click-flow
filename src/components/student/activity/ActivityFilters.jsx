import React from "react";
import { RANGE_OPTIONS, MODE_OPTIONS } from "@/lib/learningActivityStats";
import { useI18n } from "@/i18n/I18nContext";

const SELECT_CLASS =
  "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 focus:border-blue-400 focus:outline-none sm:w-auto";

/** 학생 학습 활동 섹션 필터 바 (기간/진행방식/게임). */
export default function ActivityFilters({ filters, onChange, gameOptions }) {
  const { t } = useI18n();
  const update = (key) => (e) => onChange({ ...filters, [key]: e.target.value });
  return (
    <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
      <select
        value={filters.range}
        onChange={update("range")}
        className={SELECT_CLASS}
        aria-label={t("p4.activity.rangeAll")}
      >
        {RANGE_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <select
        value={filters.mode}
        onChange={update("mode")}
        className={SELECT_CLASS}
        aria-label={t("p4.activity.mode")}
      >
        {MODE_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <select
        value={filters.gameType}
        onChange={update("gameType")}
        className={SELECT_CLASS}
        aria-label={t("p4.activity.gameType")}
      >
        <option value="all">{t("p4.history.allGames")}</option>
        {gameOptions.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}