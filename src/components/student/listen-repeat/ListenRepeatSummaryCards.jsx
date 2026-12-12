import React from "react";
import { formatStudySeconds } from "@/lib/listenRepeatStatsFormat";

// 마이페이지 듣기 학습 상단 요약 카드.
export default function ListenRepeatSummaryCards({ summary, loading }) {
  const items = [
    { label: "이번 주 학습", value: formatStudySeconds(summary?.this_week_seconds) },
    { label: "총 학습", value: formatStudySeconds(summary?.total_seconds) },
    { label: "총 재생", value: `${summary?.total_plays ?? 0}회` },
    { label: "학습한 날", value: `${summary?.study_days_total ?? 0}일` },
    { label: "연속 학습", value: `${summary?.streak_days ?? 0}일` },
    // 세션 수는 전체/실제 재생/재생 0회를 구분해 표시한다(학습시간은 전체 세션 기준 그대로).
    { label: "전체 듣기 세션", value: `${summary?.total_sessions ?? 0}건` },
    { label: "실제 재생 세션", value: `${summary?.played_sessions ?? 0}건` },
    { label: "재생 0회 세션", value: `${summary?.zero_play_sessions ?? 0}건` },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map((item) => (
        <div
          key={item.label}
          className="rounded-2xl border border-slate-200 bg-white px-4 py-4 text-center"
        >
          <p className="text-xs font-semibold text-slate-500">{item.label}</p>
          {loading ? (
            <div className="mx-auto mt-2 h-5 w-12 animate-pulse rounded bg-slate-100" />
          ) : (
            <p className="mt-1 text-lg font-bold text-slate-800">{item.value}</p>
          )}
        </div>
      ))}
    </div>
  );
}