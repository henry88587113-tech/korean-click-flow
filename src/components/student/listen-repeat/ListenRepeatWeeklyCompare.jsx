import React from "react";
import { formatStudySeconds } from "@/lib/listenRepeatStatsFormat";

// 마이페이지 듣기 학습 — 이번 주 vs 지난 주 비교(점수 해석 없이 사실만 표시).
export default function ListenRepeatWeeklyCompare({ weekly, loading }) {
  const rows = [
    { key: "seconds", label: "학습시간", fmt: formatStudySeconds },
    { key: "plays", label: "재생횟수", fmt: (v) => `${v ?? 0}회` },
    { key: "days", label: "학습일", fmt: (v) => `${v ?? 0}일` },
  ];
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <h3 className="text-sm font-bold text-slate-800">📈 이번 주 vs 지난 주</h3>
      <div className="mt-3 overflow-hidden rounded-xl border border-slate-100">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 text-xs text-slate-500">
              <th className="px-3 py-2 text-left font-medium">구분</th>
              <th className="px-3 py-2 text-right font-medium">이번 주</th>
              <th className="px-3 py-2 text-right font-medium">지난 주</th>
              <th className="px-3 py-2 text-right font-medium">변화</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const thisVal = weekly?.this_week?.[row.key] ?? 0;
              const lastVal = weekly?.last_week?.[row.key] ?? 0;
              const diff = thisVal - lastVal;
              const diffLabel =
                diff === 0 ? "같아요" : diff > 0 ? `+${row.fmt(diff)}` : `-${row.fmt(-diff)}`;
              return (
                <tr key={row.key} className="border-t border-slate-100">
                  <td className="px-3 py-2 text-slate-600">{row.label}</td>
                  <td className="px-3 py-2 text-right font-semibold text-slate-800">
                    {loading ? "-" : row.fmt(thisVal)}
                  </td>
                  <td className="px-3 py-2 text-right text-slate-500">
                    {loading ? "-" : row.fmt(lastVal)}
                  </td>
                  <td
                    className={`px-3 py-2 text-right font-medium ${
                      diff > 0 ? "text-blue-600" : diff < 0 ? "text-slate-400" : "text-slate-400"
                    }`}
                  >
                    {loading ? "-" : diffLabel}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}