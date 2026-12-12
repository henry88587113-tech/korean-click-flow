import React from "react";
import { ratioPct } from "@/lib/memberVisualizationStats";

/**
 * 국가별 일반 학습자 수 가로 막대 차트.
 * - country_code 재사용, 없으면 "미설정".
 * - 회원 수 내림차순, 상위 5개 + 나머지 "기타" 합산.
 * - 전체 회원 0명 또는 집계 결과 없음이면 안내 문구.
 * - CSS 막대로 구현하여 모바일에서 가로 스크롤·글자 잘림을 방지.
 */
export default function MemberCountryChart({ breakdown = [], total = 0 }) {
  if (!total || total === 0 || breakdown.length === 0) {
    return (
      <div className="flex h-[220px] items-center justify-center rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-400">
        표시할 회원 데이터가 없습니다.
      </div>
    );
  }

  const max = Math.max(
    ...breakdown.map((b) => b.count),
    1
  );

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="mb-3 text-sm font-semibold text-slate-700">국가별 회원 수</p>
      <ul className="space-y-2.5">
        {breakdown.map((b) => {
          const widthPct = Math.max(2, Math.round((b.count / max) * 100));
          return (
            <li key={b.name} className="flex items-center gap-3 text-sm">
              <span
                className="w-16 shrink-0 truncate text-slate-600"
                title={b.name}
              >
                {b.name}
              </span>
              <div className="relative h-6 flex-1 overflow-hidden rounded-md bg-slate-100">
                <div
                  className="h-full rounded-md bg-blue-500"
                  style={{ width: `${widthPct}%` }}
                />
              </div>
              <span className="w-24 shrink-0 text-right text-slate-500">
                {b.count}명{" "}
                <span className="text-[11px] text-slate-400">({ratioPct(b.ratio)})</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}