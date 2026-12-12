import React from "react";
import { Star } from "lucide-react";

/**
 * 학생증 미션 별 진행률.
 * metCount/total 기준으로 금색(완료)·회색(미완료) 별을 표시.
 * 엔진값(metCount, totalRequirements)만 사용 — 별도 계산 금지.
 */
export default function StarProgress({ metCount, total }) {
  const safeTotal = Math.max(0, Math.min(24, Number(total) || 0));
  const safeMet = Math.max(0, Math.min(safeTotal, Number(metCount) || 0));
  const remaining = Math.max(0, safeTotal - safeMet);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1" aria-label={`미션 진행률 ${safeMet} / ${safeTotal}`}>
        {Array.from({ length: safeTotal }).map((_, i) => (
          <Star
            key={i}
            className={
              i < safeMet
                ? "h-5 w-5 shrink-0 fill-amber-400 text-amber-400"
                : "h-5 w-5 shrink-0 fill-slate-200 text-slate-200"
            }
          />
        ))}
      </div>
      <div className="flex flex-col gap-0.5 text-sm sm:flex-row sm:items-center sm:justify-between">
        <span className="font-semibold text-slate-700">
          {safeMet} / {safeTotal} 미션 완료
        </span>
        {remaining > 0 ? (
          <span className="text-slate-500">학생증까지 {remaining}개 미션이 남았습니다.</span>
        ) : (
          <span className="font-medium text-emerald-600">모든 미션을 완료했습니다!</span>
        )}
      </div>
    </div>
  );
}