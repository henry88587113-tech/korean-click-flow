import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import VideoPlayer from "@/components/tv/VideoPlayer";
import RelatedVideos from "@/components/tv/RelatedVideos";
import { getCategoryLabelKey } from "@/lib/tvCategories";
import { fetchPublicVideo } from "@/services/videoService";

// 카테고리별 하단 CTA (battlelingo는 전용 route가 없어 랭킹으로 연결, news는 CTA 없음)
const CATEGORY_CTA = {
  game: { to: "/games", labelKey: "p5.tv.ctaGames" },
  textbook: { to: "/textbooks", labelKey: "p5.tv.ctaTextbooks" },
  class: { to: "/classes", labelKey: "p5.tv.ctaClasses" },
  student_review: { to: "/reviews", labelKey: "p5.tv.ctaReviews" },
  battlelingo: { to: "/rankings", labelKey: "p5.tv.ctaRankings" },
};

/**
 * 말문클릭 TV 영상 상세페이지 (/tv/:slug).
 * - breadcrumb: 홈 > 커뮤니티 > 말문클릭 TV > 영상 제목
 * - 비공개 영상은 공개 API가 404(null)로 반환 → 일반 사용자 직접 URL 접근 차단
 */
export default function VideoDetailPage() {
  const { t } = useI18n();
  const { slug } = useParams();
  const [data, setData] = useState(null); // null = loading
  const [loadFailed, setLoadFailed] = useState(false);

  const load = useCallback(() => {
    setLoadFailed(false);
    setData(null);
    fetchPublicVideo(slug)
      .then((result) => setData(result || { video: null, related: [] }))
      .catch(() => setLoadFailed(true));
  }, [slug]);

  useEffect(() => {
    load();
  }, [load]);

  const loading = data === null && !loadFailed;
  const notFound = !loading && !loadFailed && (!data || !data.video);
  const video = data?.video || null;
  const related = data?.related || [];
  const date = video ? video.published_at || video.created_date || "" : "";
  const cta = video ? CATEGORY_CTA[video.category] : null;

  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-4 py-8 md:py-12">
        {/* 로딩 */}
        {loading && (
          <div className="space-y-4" aria-busy="true">
            <div className="h-4 w-48 animate-pulse rounded bg-slate-200" />
            <div className="aspect-video w-full animate-pulse rounded-2xl bg-slate-200" />
            <div className="h-6 w-2/3 animate-pulse rounded bg-slate-200" />
          </div>
        )}

        {/* 에러 */}
        {loadFailed && (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50 py-14 text-center">
            <p className="text-sm font-semibold text-slate-600">{t("p5.tv.loadError")}</p>
            <button
              type="button"
              onClick={load}
              className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-blue-700"
            >
              {t("p5.tv.retry")}
            </button>
          </div>
        )}

        {/* 비공개/없음: 직접 URL 접근 차단 */}
        {notFound && (
          <div className="flex flex-col items-center gap-4 rounded-2xl border border-slate-100 bg-slate-50 py-14 text-center">
            <p className="text-sm font-semibold text-slate-600">{t("p5.tv.notFound")}</p>
            <Link
              to="/tv"
              className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-blue-700"
            >
              {t("p5.tv.backToList")}
            </Link>
          </div>
        )}

        {!loading && !loadFailed && video && (
          <>
            {/* breadcrumb */}
            <nav
              aria-label={t("p5.tv.breadcrumbTv")}
              className="flex flex-wrap items-center gap-1 text-xs text-slate-400 md:text-sm"
            >
              <Link to="/" className="rounded hover:text-blue-600">
                {t("p5.tv.breadcrumbHome")}
              </Link>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t("p5.tv.breadcrumbCommunity")}</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              <Link to="/tv" className="rounded hover:text-blue-600">
                {t("p5.tv.breadcrumbTv")}
              </Link>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="line-clamp-1 max-w-[220px] font-semibold text-slate-600">
                {video.title}
              </span>
            </nav>

            {/* 카테고리 badge */}
            <div className="mt-5">
              <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                {t(getCategoryLabelKey(video.category))}
              </span>
            </div>

            {/* 제목 + 등록일 */}
            <h1 className="mt-3 break-keep text-xl font-extrabold text-slate-800 md:text-3xl">
              {video.title}
            </h1>
            {date && (
              <p className="mt-2 text-xs text-slate-400 md:text-sm">
                {t("p5.tv.publishedLabel")}: {date.slice(0, 10)}
              </p>
            )}

            {/* 큰 16:9 YouTube player */}
            <div className="mt-6">
              <VideoPlayer videoId={video.youtube_video_id} title={video.title} />
            </div>

            {/* 영상 설명 */}
            {video.description && (
              <div className="mt-6 rounded-2xl border border-slate-100 bg-slate-50 p-5">
                <p className="whitespace-pre-line break-keep text-sm leading-relaxed text-slate-600 md:text-base">
                  {video.description}
                </p>
              </div>
            )}

            {/* 카테고리별 CTA */}
            {cta && (
              <div className="mt-6 text-center sm:text-left">
                <Link
                  to={cta.to}
                  className="inline-flex items-center rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                >
                  {t(cta.labelKey)}
                </Link>
              </div>
            )}

            {/* 관련 영상 */}
            <RelatedVideos videos={related} />

            {/* 목록으로 돌아가기 */}
            <div className="mt-10 text-center">
              <Link
                to="/tv"
                className="inline-flex items-center rounded-full border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-600 transition-colors hover:border-blue-300 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              >
                {t("p5.tv.backToList")}
              </Link>
            </div>
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}