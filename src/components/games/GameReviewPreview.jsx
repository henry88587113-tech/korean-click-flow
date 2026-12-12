import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useReviewSummary, usePublicReviews } from "@/hooks/usePublicReviews";
import { ReviewCard } from "@/components/review/ReviewCard";
import { StarRatingDisplay } from "@/components/review/StarRating";
import { ReviewWriteDialog } from "@/components/review/ReviewWriteDialog";
import { Button } from "@/components/ui/button";
import { base44 } from "@/api/base44Client";
import { Star, PenLine } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
// 메인과 동일한 실제 설문 후기 공통 데이터 (기존 DB 후기 시스템은 그대로 유지).
import { PUBLIC_SURVEY_REVIEWS, toDisplayReview } from "@/data/publicSurveyReviews";

export default function GameReviewPreview({ gameType }) {
  const { t } = useI18n();
  const { summary } = useReviewSummary();
  const { items, refetch } = usePublicReviews({ scope: "game", gameType: gameType || undefined, page: 1 });
  const [writeOpen, setWriteOpen] = useState(false);

  // 표시 우선순위: 1) 공통 실제 설문 후기 2) 기존 published DB 후기.
  // 기존 개수 제한(게임별 3개 / 게임 전체 4개)과 카드 UI·링크는 그대로 유지.
  const combined = [...PUBLIC_SURVEY_REVIEWS.map(toDisplayReview), ...items];
  const displayItems = combined.slice(0, gameType ? 3 : 4);
  const gameAvg = gameType && summary?.game_ratings?.[gameType];

  const handleWriteClick = async () => {
    try {
      const user = await base44.auth.me();
      if (!user?.id) { window.location.href = "/login"; return; }
      setWriteOpen(true);
    } catch { window.location.href = "/login"; }
  };

  return (
    <section className="border-t border-slate-200 py-8">
      <div className="mx-auto max-w-4xl px-4">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-lg font-bold text-slate-800"><Star className="h-5 w-5 text-amber-400" />{gameType ? t("p2.review.thisGameReview") : t("p2.review.gameReview")}</h3>
            {gameAvg && (
              <div className="mt-1 flex items-center gap-2"><StarRatingDisplay rating={Math.round(gameAvg.avg)} size="sm" /><span className="text-sm text-slate-500" dir="ltr">{gameAvg.avg.toFixed(1)} · {gameAvg.count}{t("p2.common.unitCount")}</span></div>
            )}
          </div>
          <Button variant="outline" size="sm" onClick={handleWriteClick}><PenLine className="h-3.5 w-3.5" /> {t("p2.review.writeReview")}</Button>
        </div>
        {displayItems.length > 0 ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{displayItems.map((review) => <ReviewCard key={review.id} review={review} />)}</div>
        ) : (
          <div className="flex flex-col items-center py-8 text-center"><p className="text-sm text-slate-400">{gameType ? t("p2.review.noGameReview") : t("p2.review.noReviews")}</p></div>
        )}
        <div className="mt-4 text-center"><Button variant="ghost" size="sm" asChild><Link to="/reviews">{t("p2.review.viewAllReviews")} →</Link></Button></div>
      </div>
      <ReviewWriteDialog open={writeOpen} onOpenChange={setWriteOpen} preScope="game" preGameType={gameType} onSubmitted={refetch} />
    </section>
  );
}