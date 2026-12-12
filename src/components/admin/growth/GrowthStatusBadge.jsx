import { GROWTH_STATUS_META } from "./growthUiUtils";

/**
 * 성장 상태 배지 (관리자 성장표/상세 리포트 공용)
 */
export default function GrowthStatusBadge({ status }) {
  const meta = GROWTH_STATUS_META[status] || GROWTH_STATUS_META.insufficient;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${meta.badge}`}
    >
      <span aria-hidden="true">{meta.arrow}</span>
      {meta.label}
    </span>
  );
}