import React, { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { ReviewCard } from "@/components/review/ReviewCard";
import { ReviewSummaryHeader } from "@/components/review/ReviewSummaryHeader";
import { ReviewWriteDialog } from "@/components/review/ReviewWriteDialog";
import { ReviewReportDialog } from "@/components/review/ReviewReportDialog";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChevronLeft, ChevronRight, Search, PenLine } from "lucide-react";
import { GAME_TYPE_LABELS } from "@/lib/learningStatsUtils";
import { useI18n } from "@/i18n/I18nContext";
import { useMergedPublicReviews } from "@/hooks/useMergedPublicReviews";
import { computeReviewStats, applyReviewFilters } from "@/lib/reviewStats";

const PAGE_SIZE = 10;

export default function ReviewsPage() {
  const { t } = useI18n();
  const [scope, setScope] = useState("");
  const [gameType, setGameType] = useState("");
  const [rating, setRating] = useState("");
  const [sort, setSort] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [writeOpen, setWriteOpen] = useState(false);
  const [reportReview, setReportReview] = useState(null);

  // 단일 dataset: 공통 설문 후기 + DB published 후기 병합.
  // 상단 통계와 목록이 모두 이 dataset 기준으로 계산된다.
  const { reviews, loading, error, refetch } = useMergedPublicReviews();

  // 상단 큰 통계는 "전체 공개 후기" 기준으로 유지한다.
  const allStats = useMemo(() => computeReviewStats(reviews || []), [reviews]);

  const filteredReviews = useMemo(
    () =>
      reviews
        ? applyReviewFilters(reviews, { scope, gameType, rating, search, sort })
        : [],
    [reviews, scope, gameType, rating, search, sort]
  );

  const totalPages = Math.max(1, Math.ceil(filteredReviews.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedReviews = filteredReviews.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );
  const isSearching = !!search.trim();

  return (
    <div className="min-h-screen bg-slate-50">
      <SiteHeader />

      <main className="mx-auto max-w-4xl px-4 py-6 md:py-8">
        {/* breadcrumb */}
        <nav
          aria-label="breadcrumb"
          className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-slate-400"
        >
          <Link
            to="/"
            className="rounded hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
          >
            {t("nav.home")}
          </Link>
          <span aria-hidden="true">›</span>
          <span>{t("p5.navGroups.community")}</span>
          <span aria-hidden="true">›</span>
          <span aria-current="page" className="font-medium text-slate-600">
            {t("review.title")}
          </span>
        </nav>

        {/* 헤더 */}
        <div className="mb-6 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-slate-800">{t("review.title")}</h1>
            <p className="mt-1 text-sm text-slate-500">{t("review.subtitle")}</p>
          </div>
          <Button onClick={() => setWriteOpen(true)} size="sm" className="shrink-0">
            <PenLine className="h-4 w-4" /> {t("review.write")}
          </Button>
        </div>

        {/* 요약 — 목록과 동일 dataset 기준 */}
        <div className="mb-6 rounded-xl border border-slate-200 bg-white p-4 md:p-6">
          <ReviewSummaryHeader summary={allStats} loading={loading} />
        </div>

        {/* 필터 */}
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Select value={scope} onValueChange={(v) => { setScope(v === "all" ? "" : v); setPage(1); }}>
            <SelectTrigger className="w-[120px]"><SelectValue placeholder={t("review.scopeAll")} /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("review.scopeAll")}</SelectItem>
              <SelectItem value="service">{t("review.scopeService")}</SelectItem>
              <SelectItem value="game">{t("review.scopeGame")}</SelectItem>
            </SelectContent>
          </Select>

          <Select value={gameType} onValueChange={(v) => { setGameType(v === "all" ? "" : v); setPage(1); }}>
            <SelectTrigger className="w-[140px]"><SelectValue placeholder={t("nav.games")} /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("review.gameAll")}</SelectItem>
              {Object.entries(GAME_TYPE_LABELS).map(([g, label]) => (
                <SelectItem key={g} value={g}>{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={rating} onValueChange={(v) => { setRating(v === "all" ? "" : v); setPage(1); }}>
            <SelectTrigger className="w-[100px]"><SelectValue placeholder={t("review.ratingAll")} /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("review.ratingAll")}</SelectItem>
              {[5, 4, 3, 2, 1].map((r) => (
                <SelectItem key={r} value={String(r)}>{t("review.ratingPoint", { n: r })}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={sort} onValueChange={(v) => { setSort(v === "default" ? "" : v); setPage(1); }}>
            <SelectTrigger className="w-[120px]"><SelectValue placeholder={t("review.sortDefault")} /></SelectTrigger>
            <SelectContent>
              <SelectItem value="default">{t("review.sortDefault")}</SelectItem>
              <SelectItem value="rating_high">{t("review.sortRatingHigh")}</SelectItem>
              <SelectItem value="rating_low">{t("review.sortRatingLow")}</SelectItem>
              <SelectItem value="helpful">{t("review.sortHelpful")}</SelectItem>
            </SelectContent>
          </Select>

          <div className="relative min-w-[160px] flex-1">
            <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder={t("review.searchPlaceholder")}
              className="ps-9"
            />
          </div>
        </div>

        {/* 현재 결과 개수 — 필터/검색 포함 전체 결과 기준 */}
        <p className="mb-3 text-sm font-medium text-slate-600">
          {isSearching
            ? t("review.searchResultCount", { count: filteredReviews.length })
            : t("review.resultCount", { count: filteredReviews.length })}
        </p>

        {/* 후기 목록 */}
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-32 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : error ? (
          <div className="flex flex-col items-center py-12 text-center">
            <p className="text-sm text-slate-500">{t("review.loadFail")}</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={refetch}>{t("common.retry")}</Button>
          </div>
        ) : pagedReviews.length === 0 ? (
          <div className="flex flex-col items-center py-12 text-center">
            <p className="text-sm text-slate-400">{t("review.empty")}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {pagedReviews.map((review) => (
              <ReviewCard
                key={review.id}
                review={review}
                isMine={review.is_mine || review._isMine}
                onReport={(r) => setReportReview(r)}
                onEdit={() => setWriteOpen(true)}
              />
            ))}
          </div>
        )}

        {/* 페이지네이션 */}
        {totalPages > 1 && (
          <div className="mt-6 flex items-center justify-center gap-2">
            <Button
              variant="outline"
              size="icon"
              disabled={safePage <= 1}
              onClick={() => setPage(safePage - 1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-sm text-slate-500">
              {safePage} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="icon"
              disabled={safePage >= totalPages}
              onClick={() => setPage(safePage + 1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        )}
      </main>

      <SiteFooter />

      <ReviewWriteDialog
        open={writeOpen}
        onOpenChange={setWriteOpen}
        onSubmitted={refetch}
      />
      <ReviewReportDialog
        open={!!reportReview}
        onOpenChange={setReportReview}
        reviewId={reportReview?.id}
      />
    </div>
  );
}