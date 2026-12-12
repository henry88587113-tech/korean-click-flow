import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import VideoCard from "@/components/tv/VideoCard";
import VideoFilters from "@/components/tv/VideoFilters";
import { fetchPublicVideos } from "@/services/videoService";

/**
 * 말문클릭 TV 메인 페이지 (/tv).
 * - SiteHeader / SiteFooter 사용 (기존 컴포넌트 재사용)
 * - 카테고리 필터 + 검색(title, description 기준 client filtering)
 * - 공개 영상만 표시 (Backend getPublicVideos가 서버 단 공개 판정)
 * - 로딩: skeleton card / 에러: 재시도 / 전체 앱 crash 없음
 */
export default function MalmoonClickTVPage() {
  const { t } = useI18n();
  const { user, isAuthenticated, authChecked } = useAuth();
  const isAdmin = isAuthenticated && authChecked && user?.role === "admin";

  const [videos, setVideos] = useState(null); // null = loading
  const [loadFailed, setLoadFailed] = useState(false);
  const [activeCategory, setActiveCategory] = useState("all");
  const [search, setSearch] = useState("");

  const load = useCallback(() => {
    setLoadFailed(false);
    setVideos(null);
    fetchPublicVideos()
      .then((list) => setVideos(Array.isArray(list) ? list : []))
      .catch(() => setLoadFailed(true));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    if (!videos) return [];
    const term = search.trim().toLowerCase();
    return videos.filter((v) => {
      if (activeCategory !== "all" && v.category !== activeCategory) return false;
      if (!term) return true;
      const title = String(v.title || "").toLowerCase();
      const desc = String(v.description || "").toLowerCase();
      return title.includes(term) || desc.includes(term);
    });
  }, [videos, activeCategory, search]);

  const hasAnyVideo = (videos || []).length > 0;
  const showSkeleton = videos === null && !loadFailed;
  const showError = loadFailed;

  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-10 md:py-14">
        {/* Hero (컴팩트) */}
        <header className="text-center">
          <h1 className="break-keep text-2xl font-extrabold text-slate-800 md:text-4xl">
            {t("p5.tv.title")}
          </h1>
          <p className="mx-auto mt-3 max-w-xl break-keep text-sm leading-relaxed text-slate-500 md:text-base">
            {t("p5.tv.heroDesc")}
          </p>
        </header>

        {/* 카테고리 필터 + 검색 */}
        <div className="mt-8">
          <VideoFilters
            activeCategory={activeCategory}
            onChangeCategory={setActiveCategory}
            searchValue={search}
            onSearchChange={setSearch}
          />
        </div>

        {/* 로딩 skeleton */}
        {showSkeleton && (
          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
                <div className="aspect-video w-full animate-pulse bg-slate-200" />
                <div className="space-y-2 p-4">
                  <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 에러 */}
        {showError && (
          <div className="mt-10 flex flex-col items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50 py-12 text-center">
            <p className="text-sm font-semibold text-slate-600">{t("p5.tv.loadError")}</p>
            <button
              type="button"
              onClick={load}
              className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              {t("p5.tv.retry")}
            </button>
          </div>
        )}

        {/* Empty states */}
        {!showSkeleton && !showError && !hasAnyVideo && (
          <div className="mt-10 flex flex-col items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50 py-14 text-center">
            <p className="text-sm font-semibold text-slate-600">{t("p5.tv.emptyAll")}</p>
            {isAdmin && (
              <Link
                to="/admin/videos"
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-blue-700"
              >
                {t("p5.tv.adminEmptyCta")}
              </Link>
            )}
          </div>
        )}
        {!showSkeleton && !showError && hasAnyVideo && filtered.length === 0 && (
          <div className="mt-10 flex flex-col items-center rounded-2xl border border-slate-100 bg-slate-50 py-14 text-center">
            <p className="text-sm font-semibold text-slate-600">{t("p5.tv.emptyFiltered")}</p>
          </div>
        )}

        {/* 영상 목록 */}
        {!showSkeleton && !showError && filtered.length > 0 && (
          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((video) => (
              <VideoCard key={video.id} video={video} />
            ))}
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}