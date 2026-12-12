import { StarRatingDisplay } from "./StarRating";
import { useI18n } from "@/i18n/I18nContext";

export function ReviewSummaryHeader({ summary, loading }) {
  const { t } = useI18n();
  if (loading && !summary) {
    return (
      <div className="flex items-center gap-4">
        <div className="h-16 w-16 animate-pulse rounded-full bg-slate-100" />
        <div className="flex-1 space-y-2">
          <div className="h-4 w-32 animate-pulse rounded bg-slate-100" />
          <div className="h-3 w-24 animate-pulse rounded bg-slate-100" />
        </div>
      </div>
    );
  }

  if (!summary || summary.total_count === 0) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
        <StarRatingDisplay rating={0} size="lg" />
        <div>
          <p className="text-lg font-bold text-slate-400">—</p>
          <p className="text-sm text-slate-400">{t("review.empty")}</p>
        </div>
      </div>
    );
  }

  const dist = summary.rating_distribution || {};
  const maxCount = Math.max(...Object.values(dist), 1);

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <div className="flex items-center gap-3">
        <div className="text-center">
          <p className="text-3xl font-bold text-slate-800">{summary.avg_rating?.toFixed(1)}</p>
          <StarRatingDisplay rating={Math.round(summary.avg_rating)} size="md" />
          <p className="mt-1 text-xs text-slate-400">{t("review.count", { count: summary.total_count })}</p>
        </div>
      </div>

      <div className="flex-1 space-y-1">
        {[5, 4, 3, 2, 1].map((star) => {
          const count = dist[star] || 0;
          const pct = (count / maxCount) * 100;
          return (
            <div key={star} className="flex items-center gap-2">
              <span className="w-6 text-xs text-slate-400">{t("review.ratingPoint", { n: star })}</span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-amber-400 transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="w-8 text-end text-xs text-slate-400">{count}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}