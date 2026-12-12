import React from "react";
import { StarRatingDisplay } from "@/components/review/StarRating";
import { formatRating } from "@/lib/examCommunity";
import { cn } from "@/lib/utils";

// 시험 평균 별점 · 후기 수 (카드용 compact / 화면용 normal)
export default function ExamRatingSummary({ summary, size = "sm", className, emptyText = "아직 후기가 없습니다" }) {
  const count = summary?.count || 0;
  const average = Number(summary?.average_rating || 0);

  if (!count) {
    return <span className={cn("text-xs text-slate-400", className)}>{emptyText}</span>;
  }

  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <StarRatingDisplay rating={Math.round(average)} size={size} />
      <span className="text-xs font-bold text-slate-700">{formatRating(average)}</span>
      <span className="text-xs text-slate-500">후기 {count}개</span>
    </span>
  );
}