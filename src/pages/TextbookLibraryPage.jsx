import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/I18nContext";
import { base44 } from "@/api/base44Client";
import { fetchTextbookCatalog } from "@/services/textbookService";
import { fetchMyTextbookLearningState } from "@/services/textbookLearningService";
import TextbookCard from "@/components/textbooks/TextbookCard";
import TextbookFilters from "@/components/textbooks/TextbookFilters";
import TextbookEmptyState from "@/components/textbooks/TextbookEmptyState";

// GameLearning 페이지와 동일한 max-width(6xl) / spacing 감각을 사용한다.
// 카탈로그 조회는 getTextbookCatalog Backend Function(외부 뷰어 URL 미포함 DTO)만 사용한다.
export default function TextbookLibraryPage() {
  const { t } = useI18n();
  const [textbooks, setTextbooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [refreshError, setRefreshError] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  // 로그인 사용자의 담아두기 상태(textbook_id → {bookmarked}). 1회 배치 조회로만 채운다.
  const [bookmarkMap, setBookmarkMap] = useState({});
  const [level, setLevel] = useState("all");
  const [bookType, setBookType] = useState("all");
  const [sort, setSort] = useState("latest");
  const [search, setSearch] = useState("");
  // 최신 요청만 화면을 갱신한다: 이전(늦게 도착한) 응답이 최신 응답을 덮어쓰지 않도록 한다.
  const requestIdRef = useRef(0);
  const hasDataRef = useRef(false);

  const load = useCallback(async (params) => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setLoadError(false);
    setRefreshError(false);
    try {
      const resp = await fetchTextbookCatalog(params);
      if (requestId !== requestIdRef.current) return; // stale 응답 무시
      if (resp && resp.ok) {
        const items = resp.items || [];
        setTextbooks(items);
        hasDataRef.current = items.length > 0;
      } else if (hasDataRef.current) {
        // 이미 화면에 정상 목록이 있으면 목록을 유지하고 작은 안내만 표시한다.
        setRefreshError(true);
      } else {
        setLoadError(true);
      }
    } catch {
      if (requestId !== requestIdRef.current) return;
      if (hasDataRef.current) {
        setRefreshError(true);
      } else {
        setLoadError(true);
      }
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, []);

  // 필터/검색/정렬 변경 → 서버 필터 재조회(검색 디바운스 포함)
  useEffect(() => {
    const params = {
      level: level === "all" ? "" : level,
      book_type: bookType === "all" ? "" : bookType,
      search: search.trim(),
      sort,
    };
    const timer = setTimeout(() => {
      load(params);
    }, 250);
    return () => clearTimeout(timer);
  }, [level, bookType, sort, search, retryNonce, load]);

  // 로그인 사용자: 담아둔 교재 상태를 1회 배치 조회해 카드에 반영(N+1 없음).
  useEffect(() => {
    if (textbooks.length === 0) return;
    let cancelled = false;
    (async () => {
      try {
        const authed = await base44.auth.isAuthenticated();
        if (!authed || cancelled) return;
        const resp = await fetchMyTextbookLearningState({
          textbookIds: textbooks.map((tb) => tb.id).slice(0, 50),
        });
        if (!cancelled && resp && resp.ok && resp.authenticated) {
          setBookmarkMap(resp.states || {});
        }
      } catch {
        // 상태 조회 실패는 목록 표시에 영향 없음.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [textbooks]);

  const retry = () => setRetryNonce((n) => n + 1);

  const gridClass = "grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6 xl:grid-cols-4 2xl:grid-cols-5";

  const body = useMemo(() => {
    if (loading && textbooks.length === 0) {
      return (
        <div className={gridClass} aria-busy="true">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="overflow-hidden rounded-2xl border border-slate-100 bg-white">
              <div className="aspect-[4/5] w-full animate-pulse bg-slate-100" />
              <div className="space-y-2 p-4">
                <div className="h-4 w-3/4 animate-pulse rounded bg-slate-100" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100" />
                <div className="h-8 w-full animate-pulse rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      );
    }
    if (loadError) {
      return (
        <TextbookEmptyState
          title={t("p2.textbooks.loadFail")}
          action={
            <Button variant="outline" onClick={retry} className="mt-4 rounded-xl border-slate-200 text-slate-600 hover:bg-slate-50">
              {t("common.retry")}
            </Button>
          }
        />
      );
    }
    if (textbooks.length === 0) {
      return <TextbookEmptyState title={t("p2.textbooks.empty")} description={t("p2.textbooks.emptyDesc")} />;
    }
    return (
      <div>
        {refreshError && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
            <p className="text-sm text-amber-700">{t("p2.textbooks.loadFail")}</p>
            <Button
              variant="outline"
              size="sm"
              onClick={retry}
              className="shrink-0 rounded-lg border-amber-300 bg-white text-amber-700 hover:bg-amber-100"
            >
              {t("common.retry")}
            </Button>
          </div>
        )}
        <div className={gridClass}>
          {textbooks.map((textbook) => (
            <TextbookCard
              key={textbook.id}
              textbook={textbook}
              initialBookmarked={bookmarkMap[textbook.id]?.bookmarked ?? null}
            />
          ))}
        </div>
      </div>
    );
  }, [loading, loadError, refreshError, textbooks, t]);

  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />
      <main>
        {/* 헤더 영역 */}
        <section className="bg-gradient-to-b from-blue-50 to-white">
          <div className="mx-auto max-w-6xl px-4 py-16 md:py-20">
            <h1 className="break-keep text-3xl font-bold text-slate-800 md:text-4xl">{t("p2.textbooks.pageTitle")}</h1>
            <p className="mt-4 max-w-2xl break-keep text-base leading-relaxed text-slate-600 md:text-lg">
              {t("p2.textbooks.pageDesc")}
            </p>
          </div>
        </section>

        {/* 필터 */}
        <section className="sticky top-16 z-30 border-y border-slate-100 bg-white/95 backdrop-blur">
          <div className="mx-auto max-w-6xl space-y-3 px-4 py-4">
            <TextbookFilters
              level={level}
              bookType={bookType}
              sort={sort}
              search={search}
              onLevel={setLevel}
              onBookType={setBookType}
              onSort={setSort}
              onSearch={setSearch}
            />
          </div>
        </section>

        {/* 교재 목록 */}
        <section className="mx-auto max-w-6xl px-4 py-16 md:py-24">
          <h2 className="break-keep text-xl font-bold text-slate-800 md:text-2xl">{t("p2.textbooks.listTitle")}</h2>
          <div aria-live="polite" className="mt-8">
            {body}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}