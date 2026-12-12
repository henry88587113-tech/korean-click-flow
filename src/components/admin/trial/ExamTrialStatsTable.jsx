import React from "react";
import { formatRating } from "@/lib/examCommunity";

// 관리자: 비회원 무료 체험 시작·완료·가입 전환 통계(관리자 체험 제외, 방문자·일자 중복 제거).
export default function ExamTrialStatsTable({ rows = [], totals, loading }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[600px] text-sm">
        <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
          <tr>
            <th className="px-4 py-2 text-left font-semibold">시험</th>
            <th className="px-3 py-2 text-center font-semibold">체험 상태</th>
            <th className="px-3 py-2 text-right font-semibold">시작</th>
            <th className="px-3 py-2 text-right font-semibold">완료</th>
            <th className="px-3 py-2 text-right font-semibold">가입 전환</th>
            <th className="px-3 py-2 text-right font-semibold">전환율</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => (
            <tr key={row.exam_id} className="hover:bg-slate-50">
              <td className="px-4 py-2.5">
                <p className="font-semibold text-slate-800">{row.title}</p>
                <p className="text-[11px] text-slate-500">
                  {row.round_label || "회차 미지정"} · {row.status === "published" ? "공개" : row.status}
                </p>
              </td>
              <td className="px-3 py-2.5 text-center">
                <span
                  className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                    row.trial_active
                      ? "border-emerald-200 bg-emerald-50 text-emerald-600"
                      : "border-slate-200 bg-slate-100 text-slate-500"
                  }`}
                >
                  {row.trial_active ? "공개" : "준비 중"}
                </span>
              </td>
              <td className="px-3 py-2.5 text-right text-slate-700">{row.starts}</td>
              <td className="px-3 py-2.5 text-right text-slate-700">{row.completes}</td>
              <td className="px-3 py-2.5 text-right text-slate-700">{row.conversions}</td>
              <td className="px-3 py-2.5 text-right font-semibold text-blue-600">
                {row.starts ? `${formatRating(row.conversion_rate)}%` : "-"}
              </td>
            </tr>
          ))}
          {!loading && rows.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-4 py-6 text-center text-xs text-slate-500">
                등록된 일반 시험이 없습니다.
              </td>
            </tr>
          ) : null}
        </tbody>
        {totals ? (
          <tfoot className="border-t border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
            <tr>
              <td className="px-4 py-2" colSpan={2}>
                전체
              </td>
              <td className="px-3 py-2 text-right">{totals.starts}</td>
              <td className="px-3 py-2 text-right">{totals.completes}</td>
              <td className="px-3 py-2 text-right">{totals.conversions}</td>
              <td className="px-3 py-2 text-right">
                {totals.starts ? `${formatRating((totals.conversions / totals.starts) * 100)}%` : "-"}
              </td>
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}