import React from "react";
import {
  MODE_OPTIONS,
  DIFFICULTY_OPTIONS,
} from "@/lib/learningActivityStats";
import { SOURCE_FILTER_OPTIONS } from "@/lib/unifiedLearningActivity";

const SELECT_CLASS =
  "h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 focus:border-blue-400 focus:outline-none";
const INPUT_CLASS =
  "h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 focus:border-blue-400 focus:outline-none";

/** 관리자 학습 활동 분석 필터 바 (학습유형/날짜/진행방식/난이도/게임/국가/학생검색). */
export default function ActivityAnalyticsFilters({
  filters,
  onChange,
  gameOptions,
  countryOptions,
  onReset,
}) {
  const upd = (key) => (e) => onChange({ ...filters, [key]: e.target.value });
  const isListenOnly = filters.source === "listen";
  const gameFilterDisabled = isListenOnly;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex overflow-hidden rounded-lg border border-slate-200 bg-white">
        {SOURCE_FILTER_OPTIONS.map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange({ ...filters, source: o.value })}
            aria-pressed={filters.source === o.value}
            className={`h-10 px-3 text-sm font-medium transition-colors ${
              filters.source === o.value
                ? "bg-blue-600 text-white"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
      <input
        type="date"
        value={filters.dateFrom || ""}
        onChange={upd("dateFrom")}
        className={INPUT_CLASS}
        aria-label="시작일"
      />
      <span className="text-xs text-slate-400">~</span>
      <input
        type="date"
        value={filters.dateTo || ""}
        onChange={upd("dateTo")}
        className={INPUT_CLASS}
        aria-label="종료일"
      />
      <select
        value={filters.mode}
        onChange={upd("mode")}
        disabled={gameFilterDisabled}
        className={`${SELECT_CLASS} disabled:opacity-50`}
        aria-label="진행 방식"
      >
        {MODE_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <select
        value={filters.difficulty}
        onChange={upd("difficulty")}
        disabled={gameFilterDisabled}
        className={`${SELECT_CLASS} disabled:opacity-50`}
        aria-label="난이도"
      >
        {DIFFICULTY_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <select
        value={filters.gameType}
        onChange={upd("gameType")}
        disabled={gameFilterDisabled}
        className={`${SELECT_CLASS} disabled:opacity-50`}
        aria-label="게임 종류"
      >
        <option value="all">전체 게임</option>
        {gameOptions.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <select value={filters.country} onChange={upd("country")} className={SELECT_CLASS} aria-label="국가">
        <option value="all">전체 국가</option>
        {countryOptions.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <input
        type="text"
        value={filters.studentQuery || ""}
        onChange={upd("studentQuery")}
        placeholder="학생 검색 (닉네임/이메일)"
        className={`${INPUT_CLASS} min-w-[180px] flex-1`}
        aria-label="학생 검색"
      />
      {onReset && (
        <button
          type="button"
          onClick={onReset}
          className="h-10 rounded-lg px-3 text-sm font-medium text-slate-500 hover:text-blue-600"
        >
          초기화
        </button>
      )}
    </div>
  );
}