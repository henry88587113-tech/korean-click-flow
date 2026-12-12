import React from "react";
import { Link } from "react-router-dom";
import { Headphones } from "lucide-react";
import { formatDuration, formatDateTime } from "@/lib/learningStatsUtils";

/**
 * 학생 학습 이력 > 듣고 따라 말하기 세션 카드.
 * 게임 세션 카드와 시각적으로 구분되며, 듣기 지표(학습시간/재생수/페이지)만 표시한다.
 */
export default function ListenSessionCard({ session, detailedSource = false }) {
  const seconds = Number(session.listened_seconds) || 0;
  const plays = Number(session.sentence_play_count) || 0;
  const pages = Array.isArray(session.page_numbers) ? session.page_numbers.length : 0;
  const title = session.book_title || session.textbook_title || "듣기 학습";
  const bookId = session.book_id;
  const studied = plays > 0;

  return (
    <div className="rounded-xl border-2 border-slate-100 bg-white p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-cyan-100 px-3 py-1 text-xs font-bold text-cyan-700">
          <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
          듣고 따라 말하기
        </span>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
          {detailedSource
            ? session.source_type === "personal_upload"
              ? "개인 업로드"
              : session.textbook_id
                ? "교재 음성"
                : "공식 듣고 따라 말하기"
            : session.source_type === "personal_upload"
              ? "내 자료"
              : "공식 교재"}
        </span>
        {!studied && (
          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-700">
            재생 기록 없음
          </span>
        )}
      </div>

      <p className="mt-3 break-keep text-sm font-bold text-slate-800">{title}</p>
      <p className="mt-1 text-xs text-slate-500">
        {formatDateTime(session.ended_at || session.started_at)} 완료
      </p>

      <div
        className={`mt-3 grid grid-cols-2 gap-3 ${detailedSource ? "sm:grid-cols-5" : "sm:grid-cols-4"}`}
      >
        <StatItem label="학습 시간" value={formatDuration(seconds)} />
        <StatItem label="문장 재생" value={`${plays}회`} />
        <StatItem label="학습 페이지" value={pages ? `${pages}개` : "—"} />
        {detailedSource && (
          <StatItem
            label="학습 단계"
            value={
              Array.isArray(session.set_numbers) && session.set_numbers.length
                ? `${session.set_numbers.length}개`
                : "—"
            }
          />
        )}
        <StatItem label="완료 재생" value={`${Number(session.completed_play_count) || 0}회`} />
      </div>

      <div className="mt-3 flex justify-end">
        <Link
          to={bookId ? `/listen-repeat-books/${bookId}` : "/listen-and-repeat"}
          className="inline-flex h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          {bookId ? "교재 다시 보기" : "듣기 학습 열기"}
        </Link>
      </div>
    </div>
  );
}

function StatItem({ label, value }) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-0.5 text-sm font-bold text-slate-700">{value}</p>
    </div>
  );
}