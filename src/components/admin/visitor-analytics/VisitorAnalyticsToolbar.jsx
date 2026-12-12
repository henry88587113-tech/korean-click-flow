import React from "react";
import { Button } from "@/components/ui/button";
import { RefreshCw, Filter } from "lucide-react";

const PERIODS = [
  { key: "1", label: "오늘" },
  { key: "7", label: "7일" },
  { key: "30", label: "30일" },
  { key: "90", label: "90일" },
  { key: "custom", label: "사용자 지정" },
];

export default function VisitorAnalyticsToolbar({
  period, onPeriodChange, filters, onFiltersChange,
  onRefresh, lastUpdated,
}) {
  const update = (k, v) => onFiltersChange({ ...filters, [k]: v });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {PERIODS.map((p) => (
          <Button
            key={p.key}
            variant={period.preset === p.key ? "default" : "outline"}
            size="sm"
            className="h-9 min-h-[44px] rounded-lg px-4"
            onClick={() => onPeriodChange({ ...period, preset: p.key })}
          >
            {p.label}
          </Button>
        ))}
        {period.preset === "custom" && (
          <div className="flex items-center gap-1">
            <input type="date" value={period.from} onChange={(e) => onPeriodChange({ ...period, from: e.target.value })}
              className="h-9 min-h-[44px] rounded-lg border border-input bg-transparent px-2 text-sm" />
            <span className="text-slate-400">~</span>
            <input type="date" value={period.to} onChange={(e) => onPeriodChange({ ...period, to: e.target.value })}
              className="h-9 min-h-[44px] rounded-lg border border-input bg-transparent px-2 text-sm" />
          </div>
        )}
        <div className="ml-auto flex items-center gap-2">
          {lastUpdated && (
            <span className="text-xs text-slate-400">
              {new Date(lastUpdated).toLocaleTimeString("ko-KR")} 갱신
            </span>
          )}
          <Button variant="outline" size="sm" className="h-9 min-h-[44px]" onClick={onRefresh}>
            <RefreshCw className="mr-1 h-4 w-4" /> 새로고침
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Filter className="h-4 w-4 text-slate-400" />
        <SelectFilter value={filters.auth} onChange={(v) => update("auth", v)} options={[["all","전체"],["login","로그인"],["guest","비로그인"]]} label="로그인" />
        <SelectFilter value={filters.role} onChange={(v) => update("role", v)} options={[["all","전체"],["admin","관리자"],["student","학생"]]} label="역할" />
        <SelectFilter value={filters.device} onChange={(v) => update("device", v)} options={[["all","전체"],["mobile","모바일"],["tablet","태블릿"],["desktop","PC"]]} label="기기" />
        <SelectFilter value={filters.referrer} onChange={(v) => update("referrer", v)} options={[["all","전체"],["직접 방문","직접"],["검색","검색"],["소셜","소셜"],["외부 링크","외부"],["캠페인","캠페인"],["내부 이동","내부"]]} label="유입" />
      </div>
    </div>
  );
}

function SelectFilter({ value, onChange, options, label }) {
  return (
    <select
      value={value || "all"}
      onChange={(e) => onChange(e.target.value)}
      className="h-9 min-h-[44px] rounded-lg border border-input bg-transparent px-3 text-sm text-slate-600"
    >
      {options.map(([v, l]) => <option key={v} value={v}>{label}: {l}</option>)}
    </select>
  );
}