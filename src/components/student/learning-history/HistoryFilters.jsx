import React from "react";
import { useI18n } from "@/i18n/I18nContext";
import { HISTORY_SOURCE_OPTIONS } from "@/lib/learningHistorySources";

const DEFAULTS = {
  source: "all",
  mode: "all",
  gameType: "all",
  difficulty: "all",
  sort: "latest",
};

// 기존(게임+듣기) 이력용 소스 목록. 통합 이력(compact)에서는 5종을 사용한다.
const SOURCE_OPTIONS_LEGACY = [
  { value: "all", label: "전체 학습" },
  { value: "game", label: "게임 학습" },
  { value: "listen", label: "듣고 따라 말하기" },
];

const SELECT_CLASS =
  "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 focus:border-blue-400 focus:outline-none sm:w-auto";

/**
 * 학습 이력 필터 바.
 * - compact: 통합 이력(전체/게임/교재/듣기/시험)용. 학습 종류 필터만 노출하고
 *   게임 전용 필터는 숨긴다(서버 페이지네이션과 함께 정확한 결과를 위해).
 * - 기본: 기존 게임 전용 필터(진행방식/게임/난이도/정렬) 포함. 관리자 화면에서 사용.
 */
export default function HistoryFilters({ filters, onChange, gameTypeOptions, compact = false }) {
  const { t } = useI18n();
  const MODE_OPTIONS = [
    { value: "all", label: t("p4.history.modeAll") },
    { value: "single", label: t("p4.history.modeSingle") },
    { value: "relay", label: t("p4.history.modeRelay") },
  ];
  const DIFFICULTY_OPTIONS = [
    { value: "all", label: t("p4.history.diffAll") },
    { value: "beginner", label: t("p4.history.diffBeginner") },
    { value: "intermediate", label: t("p4.history.diffIntermediate") },
    { value: "advanced", label: t("p4.history.diffAdvanced") },
    { value: "intermediate_advanced", label: t("p4.history.diffInterAdvanced") },
    { value: "mixed", label: t("p4.history.diffMixed") },
  ];
  const SORT_OPTIONS = [
    { value: "latest", label: t("p4.history.sortLatest") },
    { value: "score", label: t("p4.history.sortScore") },
  ];
  const update = (key) => (e) => onChange({ ...filters, [key]: e.target.value });

  if (compact) {
    const isSourceDirty = filters.source !== "all";
    return (
      <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <select
          value={filters.source || "all"}
          onChange={update("source")}
          className={SELECT_CLASS}
          aria-label="학습 종류"
        >
          {HISTORY_SOURCE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        {isSourceDirty && (
          <button
            type="button"
            onClick={() => onChange(DEFAULTS)}
            className="h-10 w-full rounded-lg px-3 text-sm font-medium text-slate-500 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 sm:w-auto"
          >
            {t("p4.history.resetFilter")}
          </button>
        )}
      </div>
    );
  }

  const isDirty =
    filters.source !== DEFAULTS.source ||
    filters.mode !== DEFAULTS.mode ||
    filters.gameType !== DEFAULTS.gameType ||
    filters.difficulty !== DEFAULTS.difficulty ||
    filters.sort !== DEFAULTS.sort;
  const isListenOnly = filters.source === "listen";

  return (
    <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
      <select
        value={filters.source || "all"}
        onChange={update("source")}
        className={SELECT_CLASS}
        aria-label="학습 유형"
      >
        {SOURCE_OPTIONS_LEGACY.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <select
        value={filters.mode}
        onChange={update("mode")}
        disabled={isListenOnly}
        className={`${SELECT_CLASS} disabled:opacity-50`}
        aria-label={t("p4.history.ariaMode")}
      >
        {MODE_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <select
        value={filters.gameType}
        onChange={update("gameType")}
        disabled={isListenOnly}
        className={`${SELECT_CLASS} disabled:opacity-50`}
        aria-label={t("p4.history.ariaGame")}
      >
        <option value="all">{t("p4.history.allGames")}</option>
        {gameTypeOptions.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <select
        value={filters.difficulty}
        onChange={update("difficulty")}
        disabled={isListenOnly}
        className={`${SELECT_CLASS} disabled:opacity-50`}
        aria-label={t("p4.history.ariaDifficulty")}
      >
        {DIFFICULTY_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <select value={filters.sort} onChange={update("sort")} className={SELECT_CLASS} aria-label={t("p4.history.ariaSort")}>
        {SORT_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      {isDirty && (
        <button
          type="button"
          onClick={() => onChange(DEFAULTS)}
          className="h-10 w-full rounded-lg px-3 text-sm font-medium text-slate-500 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 sm:w-auto"
        >
          {t("p4.history.resetFilter")}
        </button>
      )}
    </div>
  );
}