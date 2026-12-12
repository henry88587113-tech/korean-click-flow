import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useReviewSummary, usePublicReviews } from "@/hooks/usePublicReviews";
import { ReviewCard } from "@/components/review/ReviewCard";
import { StarRatingDisplay } from "@/components/review/StarRating";
import { ReviewWriteDialog } from "@/components/review/ReviewWriteDialog";
import { Button } from "@/components/ui/button";
import { base44 } from "@/api/base44Client";
import { Star, PenLine, MessageSquare } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

export default function HomeReviewPreview() {
  const { t } = useI18n();
  const { summary, loading } = useReviewSummary();
  const { items, refetch } = usePublicReviews({ sort: "featured", page: 1 });
  const [writeOpen, setWriteOpen] = useState(false);

  const handleWriteClick = async () => {
    try {
      const user = await base44.auth.me();
      if (!user?.id) {
        window.location.href = "/login";
        return;
      }
      setWriteOpen(true);
    } catch {
      window.location.href = "/login";
    }
  };

  const displayItems = items.slice(0, 6);

  return (
    <section className="py-12 md:py-16">
      <div className="mx-auto max-w-6xl px-4">
        <div className="mb-8 text-center">
          <h2 className="text-2xl font-bold text-slate-800 md:text-3xl">{t("p2.home.reviewTitle")}</h2>
          <p className="mt-2 text-sm text-slate-500 md:text-base">
            {t("p2.home.reviewDesc")}
          </p>
        </div>

        {/* 요약 */}
        <div className="mb-8 flex flex-col items-center gap-2">
          {loading && !summary ? (
            <div className="h-12 w-48 animate-pulse rounded-lg bg-slate-100" />
          ) : summary && summary.total_count > 0 ? (
            <div className="flex items-center gap-3">
              <StarRatingDisplay rating={Math.round(summary.avg_rating)} size="lg" />
              <div className="flex items-baseline gap-1">
                <span className="text-3xl font-bold text-slate-800">{summary.avg_rating?.toFixed(1)}</span>
                <span className="text-sm text-slate-400">/ 5.0</span>
              </div>
              <span className="text-sm text-slate-400">· {t("p2.home.reviewCount", { count: summary.total_count })}</span>
            </div>
          ) : (
            <p className="text-sm text-slate-400">{t("p2.home.reviewEmpty")}</p>
          )}
        </div>

        {/* 후기 카드 */}
        {displayItems.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {displayItems.map((review) => (
              <ReviewCard key={review.id} review={review} />
            ))}
          </div>
        ) : (
          !loading && (
            <div className="flex flex-col items-center py-8 text-center">
              <MessageSquare className="h-12 w-12 text-slate-300" />
              <p className="mt-3 text-sm text-slate-400">{t("p2.home.reviewNoPublic")}</p>
            </div>
          )
        )}

        {/* 버튼 */}
        <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
          <Button variant="outline" asChild>
            <Link to="/reviews">{t("p2.home.reviewViewAll")}</Link>
          </Button>
          <Button onClick={handleWriteClick}>
            <PenLine className="h-4 w-4" /> {t("p2.home.reviewWrite")}
          </Button>
        </div>
      </div>

      <ReviewWriteDialog
        open={writeOpen}
        onOpenChange={setWriteOpen}
        onSubmitted={refetch}
      />
    </section>
  );
}