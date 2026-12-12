import React from "react";
import { PERIOD_PRESETS, MODE_OPTIONS } from "@/lib/learningAnalyticsStats";

const SELECT =
  "h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 focus:border-blue-400 focus:outline-none";
const INPUT =
  "h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 focus:border-blue-400 focus:outline-none";

/** 학습 분석 공통 필터 바(기간/진행방식/게임/국가/레벨/프리미엄/무료교육/검색/관리자제외). */
export default function LearningAnalyticsToolbar({
  period,
  onPeriodChange,
  filters,
  onFiltersChange,
  gameOptions,
  countryOptions,
  onRefresh,
  lastUpdated,
  refreshing = false,
}) {
  const up = (k) => (e) => onFiltersChange({ ...filters, [k]: e.target.value });
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={period.preset}
          onChange={(e) => onPeriodChange({ ...period, preset: e.target.value })}
          className={SELECT}
          aria-label="기간"
        >
          {PERIOD_PRESETS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        {period.preset === "custom" && (
          <>
            <input
              type="date"
              value={period.from || ""}
              onChange={(e) => onPeriodChange({ ...period, from: e.target.value })}
              className={INPUT}
              aria-label="시작일"
            />
            <span className="text-xs text-slate-400">~</span>
            <input
              type="date"
              value={period.to || ""}
              onChange={(e) => onPeriodChange({ ...period, to: e.target.value })}
              className={INPUT}
              aria-label="종료일"
            />
          </>
        )}
        <select value={filters.mode} onChange={up("mode")} className={SELECT} aria-label="진행 방식">
          {MODE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <select value={filters.gameType} onChange={up("gameType")} className={SELECT} aria-label="게임">
          <option value="all">전체 게임</option>
          {gameOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <select value={filters.country} onChange={up("country")} className={SELECT} aria-label="국가">
          <option value="all">전체 국가</option>
          {countryOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <select value={filters.level} onChange={up("level")} className={SELECT} aria-label="레벨">
          <option value="all">전체 레벨</option>
          <option value="beginner">초급</option>
          <option value="intermediate">중급</option>
          <option value="advanced">고급</option>
        </select>
        <select value={filters.premium} onChange={up("premium")} className={SELECT} aria-label="프리미엄">
          <option value="all">프리미엄 전체</option>
          <option value="free">무료</option>
          <option value="premium">프리미엄</option>
          <option value="expired">만료</option>
        </select>
        <select
          value={filters.freeEducation}
          onChange={up("freeEducation")}
          className={SELECT}
          aria-label="무료교육 승인"
        >
          <option value="all">무료교육 전체</option>
          <option value="yes">승인</option>
          <option value="no">미승인</option>
        </select>
        <label className="flex h-10 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-slate-600">
          <input
            type="checkbox"
            checked={!!filters.excludeAdmins}
            onChange={(e) =>
              onFiltersChange({ ...filters, excludeAdmins: e.target.checked })
            }
            className="h-4 w-4"
          />
          관리자/테스트 계정 제외
        </label>
        <input
          type="text"
          value={filters.studentQuery || ""}
          onChange={up("studentQuery")}
          placeholder="학생 검색 (닉네임/이메일)"
          className={`${INPUT} min-w-[160px] flex-1`}
          aria-label="학생 검색"
        />
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          className="h-10 min-h-[44px] rounded-lg px-3 text-sm font-medium text-blue-600 hover:bg-blue-50 disabled:opacity-50"
        >
          {refreshing ? "갱신 중…" : "새로고침"}
        </button>
      </div>
      {(lastUpdated || refreshing) && (
        <p className="text-xs text-slate-400">
          {refreshing ? "백그라운드에서 최신 데이터를 확인하는 중입니다." : ""}
          {lastUpdated && !refreshing
            ? `마지막 갱신: ${new Date(lastUpdated).toLocaleString("ko-KR")}`
            : ""}
        </p>
      )}
    </div>
  );
}