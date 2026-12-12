import { Search, X } from "lucide-react";
import { NOTIFICATION_KINDS, NOTIFICATION_STATUSES, DATE_RANGES } from "@/lib/adminNotificationStats";

/**
 * 필터·검색 바(종류/상태/기간/검색/초기화).
 * filters: { query, kind, status, range, customStart, customEnd }
 */
export default function NotificationFilterBar({ filters, onChange, onReset }) {
  const set = (patch) => onChange({ ...filters, ...patch });
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={filters.query}
            onChange={(e) => set({ query: e.target.value })}
            placeholder="제목·내용·수신자 이름·알림 ID 검색"
            className="h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm focus:border-blue-400 focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={filters.kind}
            onChange={(e) => set({ kind: e.target.value })}
            className="h-10 rounded-xl border border-slate-200 px-3 text-sm"
            aria-label="알림 종류 필터"
          >
            {NOTIFICATION_KINDS.map((k) => (
              <option key={k.key} value={k.key}>{k.label}</option>
            ))}
          </select>
          <select
            value={filters.status}
            onChange={(e) => set({ status: e.target.value })}
            className="h-10 rounded-xl border border-slate-200 px-3 text-sm"
            aria-label="알림 상태 필터"
          >
            {NOTIFICATION_STATUSES.map((s) => (
              <option key={s.key} value={s.key}>{s.label}</option>
            ))}
          </select>
          <select
            value={filters.range}
            onChange={(e) => set({ range: e.target.value })}
            className="h-10 rounded-xl border border-slate-200 px-3 text-sm"
            aria-label="기간 필터"
          >
            {DATE_RANGES.map((r) => (
              <option key={r.key} value={r.key}>{r.label}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex h-10 items-center gap-1 rounded-xl border border-slate-200 px-3 text-sm text-slate-500 hover:bg-slate-50"
          >
            <X className="h-4 w-4" /> 초기화
          </button>
        </div>
      </div>
      {filters.range === "custom" && (
        <div className="mt-2 flex items-center gap-2">
          <input
            type="date"
            value={filters.customStart}
            onChange={(e) => set({ customStart: e.target.value })}
            className="h-9 rounded-lg border border-slate-200 px-2 text-sm"
            aria-label="시작일"
          />
          <span className="text-slate-400">~</span>
          <input
            type="date"
            value={filters.customEnd}
            onChange={(e) => set({ customEnd: e.target.value })}
            className="h-9 rounded-lg border border-slate-200 px-2 text-sm"
            aria-label="종료일"
          />
        </div>
      )}
    </div>
  );
}