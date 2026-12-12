import React from "react";
import { formatStudySeconds, formatDateLabel, rangeLabelFromNumbers } from "@/lib/listenRepeatStatsFormat";

// 마이페이지 듣기 학습 — 최근 학습 이력(최신순).
// 개인 업로드는 "내 이미지로 듣기"로만 표시하고 문장 내용은 절대 표시하지 않는다.
export default function ListenRepeatRecentSessions({ sessions, loading }) {
  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="h-4 w-28 animate-pulse rounded bg-slate-100" />
        <div className="mt-3 space-y-2">
          <div className="h-10 animate-pulse rounded bg-slate-100" />
          <div className="h-10 animate-pulse rounded bg-slate-100" />
        </div>
      </div>
    );
  }
  if (!sessions?.length) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-bold text-slate-800">🕘 최근 듣기 학습</h3>
        <p className="mt-2 text-sm text-slate-500">
          아직 학습 기록이 없어요. 듣고 따라 말하기에서 문장을 들으면 기록이 쌓여요.
        </p>
      </div>
    );
  }
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <h3 className="text-sm font-bold text-slate-800">🕘 최근 듣기 학습</h3>
      <ul className="mt-3 divide-y divide-slate-100">
        {sessions.map((s) => (
          <li key={s.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 py-3 text-sm">
            <span className="shrink-0 font-semibold text-slate-800">
              {formatDateLabel(s.started_at)}
            </span>
            <span className="min-w-0 flex-1 truncate text-slate-600">
              {s.source_type === "official_book"
                ? [
                    s.book_title,
                    rangeLabelFromNumbers(s.set_numbers) &&
                      `SET ${(s.set_numbers || []).join("·")}`,
                    rangeLabelFromNumbers(s.page_numbers),
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : "내 이미지로 듣기"}
            </span>
            <span className="shrink-0 text-xs text-slate-400">
              {[
                formatStudySeconds(s.listened_seconds),
                `${s.source_count || 0}문장`,
                `${s.sentence_play_count || 0}회 재생`,
              ].join(" · ")}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}