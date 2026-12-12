import React from "react";
import { formatDuration, formatDateTime } from "@/lib/learningStatsUtils";

/**
 * 관리자 학습이력 > 교재 진도 요약.
 * 기존 TextbookLearningProgress 값(progress_percent·완료일·최근 열람·학습시간)만 그대로 표시한다.
 * 세션 기록에 없는 완료 여부를 추정하지 않고, 진도 엔티티에 저장된 값만 사용한다.
 */
export default function AdminTextbookProgress({ progress = [] }) {
  if (!progress.length) return null;
  const visible = progress.slice(0, 6);

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
      <p className="text-xs font-semibold text-slate-600">
        교재 진도 (TextbookLearningProgress · {progress.length}권)
      </p>
      <div className="mt-2 space-y-1.5">
        {visible.map((item) => {
          const percent = Math.max(0, Math.min(100, Math.round(Number(item.progress_percent) || 0)));
          const status = item.completed_at ? "완료" : percent > 0 ? "학습 중" : "시작 전";
          return (
            <div key={item.id || item.textbook_slug} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              <span className="min-w-0 flex-1 truncate font-medium text-slate-700">{item.title}</span>
              <span className="shrink-0 text-slate-500">{percent}%</span>
              <span className="shrink-0 text-slate-500">{formatDuration(item.total_active_seconds)}</span>
              <span className="shrink-0 text-slate-400">최근 {formatDateTime(item.last_opened_at)}</span>
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 font-medium ${
                  status === "완료" ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"
                }`}
              >
                {status}
              </span>
            </div>
          );
        })}
        {progress.length > visible.length && (
          <p className="text-[11px] text-slate-400">외 {progress.length - visible.length}권</p>
        )}
      </div>
    </div>
  );
}