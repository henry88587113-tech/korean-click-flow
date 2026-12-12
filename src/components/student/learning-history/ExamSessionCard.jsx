import React from "react";
import { Link } from "react-router-dom";
import { ClipboardList } from "lucide-react";
import { formatDateTime, formatNumberWithCommas } from "@/lib/learningStatsUtils";
import { examKindLabel, examStatusLabel } from "@/lib/learningHistorySources";

/**
 * 학생 학습 이력 > 한국어 시험 / 레벨테스트 카드.
 * 원본 ExamAttempt의 점수·상태만 표시하며 게임 점수와 합산하지 않는다.
 */
export default function ExamSessionCard({ row }) {
  const attempt = row?.data || {};
  const isLevelTest = row?.isLevelTest === true || attempt.is_level_test === true;
  const title = attempt.exam_title || (isLevelTest ? "레벨테스트" : "한국어 시험");
  const graded = attempt.status === "graded" || attempt.status === "submitted";
  const scorePercent = Number(attempt.score_percent);
  const total = Number(attempt.total_score) || 0;
  const max = Number(attempt.max_score) || 0;
  const canOpenResult = graded && attempt.exam_id && attempt.id;

  return (
    <div className="rounded-xl border-2 border-slate-100 bg-white p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-3 py-1 text-xs font-bold text-violet-700">
          <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
          {examKindLabel(row)}
        </span>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
          {examStatusLabel(attempt.status)}
        </span>
      </div>

      <p className="mt-3 break-keep text-sm font-bold text-slate-800">{title}</p>
      <p className="mt-1 text-xs text-slate-500">{formatDateTime(row?.iso)} 응시</p>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <div className="rounded-lg bg-slate-50 px-3 py-2">
          <p className="text-xs text-slate-500">점수</p>
          <p className="mt-0.5 text-sm font-bold text-slate-700">
            {graded ? `${Math.round(Number.isFinite(scorePercent) ? scorePercent : 0)}점` : "—"}
          </p>
        </div>
        <div className="rounded-lg bg-slate-50 px-3 py-2">
          <p className="text-xs text-slate-500">획득 점수</p>
          <p className="mt-0.5 text-sm font-bold text-slate-700">
            {graded ? `${formatNumberWithCommas(total)} / ${formatNumberWithCommas(max)}` : "—"}
          </p>
        </div>
      </div>

      {canOpenResult && (
        <div className="mt-3 flex justify-end">
          <Link
            to={`/korean-exams/${attempt.exam_id}/result/${attempt.id}`}
            className="inline-flex h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            결과 보기
          </Link>
        </div>
      )}
    </div>
  );
}