import { ChevronLeft, ChevronRight } from "lucide-react";

const PAGE_SIZES = [20, 50, 100];

/**
 * 페이지네이션(페이지당 20/50/100).
 * 클라이언트 페이지네이션 — 서버 200건 한 번 로드 후 메모리 분할.
 */
export default function NotificationPagination({ page, pageSize, total, onPage, onPageSize }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, pages);
  const from = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const to = Math.min(safePage * pageSize, total);
  return (
    <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
      <div className="flex items-center gap-3">
        <label className="text-xs text-slate-500">페이지당</label>
        <select
          value={pageSize}
          onChange={(e) => onPageSize(Number(e.target.value))}
          className="h-9 rounded-lg border border-slate-200 px-2 text-sm"
          aria-label="페이지당 표시 건수"
        >
          {PAGE_SIZES.map((s) => (
            <option key={s} value={s}>{s}개</option>
          ))}
        </select>
        <span className="text-xs text-slate-500">
          {from}-{to} / 총 {total}건
        </span>
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPage(safePage - 1)}
          disabled={safePage <= 1}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 disabled:opacity-40"
          aria-label="이전 페이지"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="px-2 text-sm text-slate-600">{safePage} / {pages}</span>
        <button
          type="button"
          onClick={() => onPage(safePage + 1)}
          disabled={safePage >= pages}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 disabled:opacity-40"
          aria-label="다음 페이지"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}