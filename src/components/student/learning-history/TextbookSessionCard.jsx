import React from "react";
import { Link } from "react-router-dom";
import { BookOpen } from "lucide-react";
import { formatDuration, formatDateTime } from "@/lib/learningStatsUtils";

/**
 * 학생 학습 이력 > 일반교재 읽기 카드.
 * 원본 TextbookStudySession(활성 학습시간/시작·종료)만 표시한다.
 * Heyzine이 실제 페이지 정보를 주지 않으므로 페이지 진도는 추정하지 않는다.
 */
export default function TextbookSessionCard({ row }) {
  const session = row?.data || {};
  const seconds = Number(session.active_seconds) || 0;
  const title = row?.title || session.textbook_title || session.textbook_slug || "교재";
  // 종료 기록이 없어도 heartbeat가 30분 이상 끊긴 세션은 '학습 중'으로 표시하지 않는다.
  const lastAt = session.ended_at || session.last_heartbeat_at;
  const lastMs = lastAt ? Date.parse(lastAt) : 0;
  const open = !session.ended_at && Number.isFinite(lastMs) && Date.now() - lastMs < 30 * 60 * 1000;

  return (
    <div className="rounded-xl border-2 border-slate-100 bg-white p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-700">
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          교재 학습
        </span>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
            open ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-600"
          }`}
        >
          {open ? "학습 중" : "학습 종료"}
        </span>
      </div>

      <p className="mt-3 break-keep text-sm font-bold text-slate-800">{title}</p>
      <p className="mt-1 text-xs text-slate-500">{formatDateTime(row?.iso)} 학습</p>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <div className="rounded-lg bg-slate-50 px-3 py-2">
          <p className="text-xs text-slate-500">학습 시간</p>
          <p className="mt-0.5 text-sm font-bold text-slate-700">{formatDuration(seconds)}</p>
        </div>
        <div className="rounded-lg bg-slate-50 px-3 py-2">
          <p className="text-xs text-slate-500">교재</p>
          <p className="mt-0.5 truncate text-sm font-bold text-slate-700">
            {session.textbook_slug || "—"}
          </p>
        </div>
      </div>

      {session.textbook_slug && (
        <div className="mt-3 flex justify-end">
          <Link
            to={`/textbooks/${session.textbook_slug}/read`}
            className="inline-flex h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            교재 다시 보기
          </Link>
        </div>
      )}
    </div>
  );
}