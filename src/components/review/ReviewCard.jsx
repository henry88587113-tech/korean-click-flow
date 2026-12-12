import React from "react";
import { StarRatingDisplay } from "./StarRating";
import { Badge } from "@/components/ui/badge";
import { GAME_TYPE_LABELS } from "@/lib/learningStatsUtils";
import { LEVEL_LABELS } from "@/lib/levelLabels";
import { useI18n } from "@/i18n/I18nContext";

export function ReviewCard({ review, onReport, onEdit, isMine }) {
  const { t } = useI18n();
  if (!review) return null;
  const dateStr = review.published_at || review.created_date;
  const dateLabel = dateStr
    ? new Date(dateStr).toLocaleDateString("ko-KR", { year: "numeric", month: "short", day: "numeric" })
    : "";

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-500">
            {(review.nickname || "?").charAt(0)}
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-700">{review.nickname || t("review.student")}</p>
            <div className="flex items-center gap-1.5">
              {review.country_code && (
                <span className="text-xs text-slate-400">{review.country_code}</span>
              )}
              {review.level_code && LEVEL_LABELS[review.level_code] && (
                <span className="text-xs text-slate-400">· {LEVEL_LABELS[review.level_code]}</span>
              )}
            </div>
          </div>
        </div>
        <StarRatingDisplay rating={review.rating} />
      </div>

      {review.title && (
        <p className="text-sm font-semibold text-slate-800">{review.title}</p>
      )}

      <p className="text-sm text-slate-600 whitespace-pre-wrap break-words line-clamp-4">
        {review.content}
      </p>

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {review.review_scope === "game" && review.game_type && (
            <Badge variant="secondary" className="text-xs">
              {GAME_TYPE_LABELS[review.game_type] || review.game_type}
            </Badge>
          )}
          {review.is_featured && (
            <Badge variant="outline" className="text-xs text-amber-600 border-amber-200">
              {t("review.featured")}
            </Badge>
          )}
          <span className="text-xs text-slate-400">{dateLabel}</span>
        </div>
        <div className="flex items-center gap-2">
          {review.helpful_count > 0 && (
            <span className="text-xs text-slate-400">{t("review.helpful")} {review.helpful_count}</span>
          )}
          {isMine && onEdit && (
            <button
              onClick={() => onEdit(review)}
              className="text-xs text-blue-500 hover:underline"
            >
              {t("review.edit")}
            </button>
          )}
          {!isMine && onReport && (
            <button
              onClick={() => onReport(review)}
              className="text-xs text-slate-400 hover:text-red-500"
            >
              {t("review.report")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}