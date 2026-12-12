import React from "react";
import { formatStudySeconds, formatDateLabel } from "@/lib/listenRepeatStatsFormat";

// 마이페이지 듣기 학습효과 — 근거 있는 4개 지표만 표시(단일 실력 점수 없음).
// ① 학습량 ② 반복학습 ③ 진도(공식 교재, 실제 DB 문장 수 기준) ④ 꾸준함
export default function ListenRepeatEffectPanels({ data, loading }) {
  const summary = data?.summary;
  const avgRepeat =
    summary && summary.unique_total > 0
      ? (summary.total_plays / summary.unique_total).toFixed(1)
      : "0.0";

  const statRow = (rows) => (
    <ul className="mt-3 space-y-1.5">
      {rows.map(([label, value]) => (
        <li key={label} className="flex items-center justify-between text-sm">
          <span className="text-slate-500">{label}</span>
          <span className="font-semibold text-slate-800">{value}</span>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-bold text-slate-800">📚 학습량</h3>
        {loading ? (
          <div className="mt-3 space-y-2">
            <div className="h-4 w-24 animate-pulse rounded bg-slate-100" />
            <div className="h-4 w-20 animate-pulse rounded bg-slate-100" />
          </div>
        ) : (
          statRow([
            ["총 학습시간", formatStudySeconds(summary?.total_seconds)],
            ["이번 주 학습시간", formatStudySeconds(summary?.this_week_seconds)],
            ["전체 듣기 세션", `${summary?.total_sessions ?? 0}개`],
            ["실제 재생 세션", `${summary?.played_sessions ?? 0}개`],
            ["재생 0회 세션", `${summary?.zero_play_sessions ?? 0}개`],
          ])
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-bold text-slate-800">🔁 반복학습</h3>
        {loading ? (
          <div className="mt-3 space-y-2">
            <div className="h-4 w-24 animate-pulse rounded bg-slate-100" />
            <div className="h-4 w-20 animate-pulse rounded bg-slate-100" />
          </div>
        ) : (
          statRow([
            ["총 문장 재생 수", `${summary?.total_plays ?? 0}회`],
            ["고유 문장 수", `${summary?.unique_total ?? 0}개`],
            ["평균 반복 횟수", `${avgRepeat}회`],
          ])
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-bold text-slate-800">📖 진도</h3>
        {loading ? (
          <div className="mt-3 h-4 w-32 animate-pulse rounded bg-slate-100" />
        ) : data?.books?.length ? (
          <ul className="mt-3 space-y-3">
            {data.books.map((b) => (
              <li key={b.book_id}>
                <div className="flex items-center justify-between text-sm">
                  <span className="mr-2 min-w-0 flex-1 truncate font-medium text-slate-800">
                    {b.title}
                  </span>
                  <span className="shrink-0 font-bold text-blue-600">{b.progress_percent}%</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-blue-500"
                    style={{ width: `${Math.max(2, b.progress_percent)}%` }}
                  />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {b.completed_pages} / {b.total_pages} PAGE 완료 ·{" "}
                  {b.completed_sentences} / {b.total_sentences}문장 학습
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-slate-500">
            아직 공식 교재 학습 기록이 없어요. 듣고 따라 말하기에서 학습을 시작해 보세요.
          </p>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-bold text-slate-800">📅 꾸준함</h3>
        {loading ? (
          <div className="mt-3 space-y-2">
            <div className="h-4 w-24 animate-pulse rounded bg-slate-100" />
            <div className="h-4 w-20 animate-pulse rounded bg-slate-100" />
          </div>
        ) : (
          statRow([
            ["최근 7일 학습일", `${summary?.last_7d_days ?? 0}일`],
            ["최근 30일 학습일", `${summary?.last_30d_days ?? 0}일`],
            ["연속 학습일", `${summary?.streak_days ?? 0}일`],
            ["마지막 학습일", summary?.last_study_date ? formatDateLabel(summary.last_study_date) : "-"],
          ])
        )}
      </div>
    </div>
  );
}