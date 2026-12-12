import { Search, RotateCcw } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { STATUS_OPTIONS, PLACEMENTS, DATE_RANGES } from "@/lib/promotionVideoUtils";

export default function PromotionVideoFilterBar({ filters, onChange, onReset }) {
  const selectCls =
    "h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500";
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center">
      <div className="relative flex-1">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input
          value={filters.query}
          onChange={(e) => onChange({ ...filters, query: e.target.value })}
          placeholder="영상 제목, 설명, 유튜브 URL, 등록자 검색"
          className="pl-9"
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <select
          className={selectCls}
          value={filters.status}
          onChange={(e) => onChange({ ...filters, status: e.target.value })}
          aria-label="상태 필터"
        >
          {STATUS_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <select
          className={selectCls}
          value={filters.placement}
          onChange={(e) => onChange({ ...filters, placement: e.target.value })}
          aria-label="노출 위치 필터"
        >
          <option value="all">전체 위치</option>
          {PLACEMENTS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
        <select
          className={selectCls}
          value={filters.range}
          onChange={(e) => onChange({ ...filters, range: e.target.value })}
          aria-label="기간 필터"
        >
          {DATE_RANGES.map((d) => (
            <option key={d.value} value={d.value}>
              {d.label}
            </option>
          ))}
        </select>
        <Button variant="outline" onClick={onReset} className="rounded-lg">
          <RotateCcw className="mr-1 h-4 w-4" /> 초기화
        </Button>
      </div>
    </div>
  );
}