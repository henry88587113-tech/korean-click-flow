import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StarRatingDisplay } from "@/components/review/StarRating";
import { ReviewWriteDialog } from "@/components/review/ReviewWriteDialog";
import { useMyReviews } from "@/hooks/useMyReviews";
import { GAME_TYPE_LABELS } from "@/lib/learningStatsUtils";
import { Star, PenLine, Loader2, AlertCircle, RotateCcw } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

export default function MyReviewsSection() {
  const { t } = useI18n();
  const { reviews, loading, error, refetch } = useMyReviews();
  const [editReview, setEditReview] = useState(null);
  const [writeOpen, setWriteOpen] = useState(false);

  const STATUS_LABELS = {
    pending: { label: t("p4.reviews.statusPending"), variant: "outline", className: "text-amber-600 border-amber-200" },
    published: { label: t("p4.reviews.statusPublished"), variant: "outline", className: "text-green-600 border-green-200" },
    hidden: { label: t("p4.reviews.statusHidden"), variant: "outline", className: "text-slate-500 border-slate-200" },
    rejected: { label: t("p4.reviews.statusRejected"), variant: "outline", className: "text-red-500 border-red-200" },
  };

  if (loading) {
    return (
      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-slate-800">
            <Star className="h-5 w-5 text-amber-400" /> {t("p4.reviews.title")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
          </div>
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-slate-800">
            <Star className="h-5 w-5 text-amber-400" /> {t("p4.reviews.title")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center py-8 text-center">
            <AlertCircle className="h-8 w-8 text-red-400" />
            <p className="mt-2 text-sm text-red-500">{t("p4.reviews.error")}</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={refetch}>
              <RotateCcw className="me-2 h-4 w-4" /> {t("p4.reviews.retry")}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-slate-200">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-slate-800">
            <Star className="h-5 w-5 text-amber-400" /> {t("p4.reviews.title")}
          </CardTitle>
          <Button size="sm" variant="outline" onClick={() => { setEditReview(null); setWriteOpen(true); }}>
            <PenLine className="h-3.5 w-3.5" /> {t("p4.reviews.write")}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {reviews.length === 0 ? (
          <div className="flex flex-col items-center py-8 text-center">
            <p className="text-sm text-slate-400">{t("p4.reviews.empty")}</p>
            <p className="mt-1 text-xs text-slate-400">{t("p4.reviews.emptyDesc")}</p>
          </div>
        ) : (
          reviews.map((review) => {
            const st = STATUS_LABELS[review.status] || STATUS_LABELS.pending;
            const dateStr = review.created_date
              ? new Date(review.created_date).toLocaleDateString("ko-KR", { month: "short", day: "numeric" })
              : "";
            return (
              <div key={review.id} className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Badge variant={st.variant} className={st.className}>{st.label}</Badge>
                    {review.review_scope === "game" && review.game_type && (
                      <Badge variant="secondary" className="text-xs">
                        {GAME_TYPE_LABELS[review.game_type] || review.game_type}
                      </Badge>
                    )}
                  </div>
                  <StarRatingDisplay rating={review.rating} />
                </div>
                {review.title && (
                  <p className="mt-2 text-sm font-semibold text-slate-800">{review.title}</p>
                )}
                <p className="mt-1 text-sm text-slate-600 line-clamp-3">{review.content}</p>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-xs text-slate-400">{dateStr}</span>
                  {(review.status === "pending" || review.status === "published") && (
                    <button
                      onClick={() => { setEditReview(review); setWriteOpen(true); }}
                      className="text-xs text-blue-500 hover:underline"
                    >
                      {t("p4.reviews.edit")}
                    </button>
                  )}
                </div>
                {review.moderation_note && review.status === "rejected" && (
                  <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-500">
                    {t("p4.reviews.rejectionReason")}: {review.moderation_note}
                  </p>
                )}
                {review.moderation_note && review.status === "hidden" && (
                  <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
                    {t("p4.reviews.hiddenReason")}: {review.moderation_note}
                  </p>
                )}
                {review.status === "pending" && (
                  <p className="mt-2 text-xs text-amber-500">{t("p4.reviews.pendingNote")}</p>
                )}
              </div>
            );
          })
        )}
      </CardContent>

      <ReviewWriteDialog
        open={writeOpen}
        onOpenChange={setWriteOpen}
        existingReview={editReview}
        onSubmitted={refetch}
      />
    </Card>
  );
}