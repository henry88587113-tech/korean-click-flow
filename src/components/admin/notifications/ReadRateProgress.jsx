/**
 * 읽음률 Progress Bar.
 * - 80% 이상: 초록 / 50~79%: 파랑 / 50% 미만: 주황
 * - 집계 불가(denom 불명): 회색 + "집계 불가"
 * 색상 클래스는 리터럴로 정의(Tailwind purge 안전).
 */
export default function ReadRateProgress({ computable, rate = 0, read = 0, denom = 0, compact = false }) {
  if (!computable) {
    return (
      <div className="space-y-1">
        <div className="h-2 w-full rounded-full bg-slate-200" aria-hidden="true" />
        <span className="text-xs text-slate-400">집계 불가</span>
      </div>
    );
  }
  const pct = Math.round((rate || 0) * 100);
  const color = pct >= 80 ? "bg-emerald-500" : pct >= 50 ? "bg-blue-500" : "bg-amber-500";
  return (
    <div className={compact ? "flex items-center gap-2" : "space-y-1"}>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
      {compact ? (
        <span className="shrink-0 text-xs font-medium text-slate-600">{pct}%</span>
      ) : (
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-600">{pct}%</span>
          <span className="text-xs text-slate-400">{read}/{denom}</span>
        </div>
      )}
    </div>
  );
}