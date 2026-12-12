import React, { useCallback, useEffect, useMemo, useState } from "react";
import { BookOpen, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/I18nContext";
import { fetchMyTextbooks, toggleTextbookBookmark } from "@/services/textbookLearningService";
import MyTextbookCard from "@/components/student/textbooks/MyTextbookCard";
import { mergeProgressWithLocal } from "@/lib/textbookLocalProgress";
import { formatStudySeconds } from "@/lib/textbookStudyFormat";

/**
 * 나의 학습 — "내 교재" 탭.
 * - 최근 본 교재 / 담아둔 교재 / 좋아요한 교재 / 완료한 교재 하위 필터.
 * - getMyTextbooks 1회 호출로 집계(N+1 없음). 다른 학생의 데이터는 노출되지 않는다.
 * - 기존 LearningHistorySection/학습 이력은 수정하지 않는다.
 */
export default function MyTextbooksSection() {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState("recent");
  const [nonce, setNonce] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const resp = await fetchMyTextbooks();
      if (resp && resp.ok) {
        setData(resp);
      } else {
        setError(true);
      }
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, nonce]);

  const groups = useMemo(() => {
    const withLocal = (items) =>
      (items || []).map((it) => ({
        ...it,
        progress: mergeProgressWithLocal(it.progress, it.textbook?.slug),
      }));
    return {
      recent: withLocal(data?.recent),
      bookmarked: withLocal(data?.bookmarked),
      liked: withLocal(data?.liked),
      completed: withLocal(data?.completed),
    };
  }, [data]);

  // 교재 공부 요약 — 최근 본 교재 기준(교재당 1개)으로 합산한다.
  const summary = useMemo(() => {
    const seen = new Set();
    let seconds = 0;
    let pages = 0;
    let books = 0;
    for (const it of groups.recent) {
      const id = it.textbook?.id;
      if (!id || seen.has(id)) continue;
      seen.add(id);
      books += 1;
      seconds += Number(it.progress?.total_active_seconds) || 0;
      pages += Array.isArray(it.progress?.pages_read) ? it.progress.pages_read.length : 0;
    }
    return { books, seconds, pages, completed: groups.completed.length };
  }, [groups]);

  const FILTERS = [
    { key: "recent", tKey: "p2.myLearning.recent" },
    { key: "bookmarked", tKey: "p2.myLearning.bookmarked" },
    { key: "liked", tKey: "p2.myLearning.liked" },
    { key: "completed", tKey: "p2.myLearning.completed" },
  ];

  const handleUnbookmark = async (textbookId) => {
    try {
      const resp = await toggleTextbookBookmark(textbookId);
      if (resp && resp.ok && !resp.bookmarked) {
        setData((prev) =>
          prev
            ? { ...prev, bookmarked: (prev.bookmarked || []).filter((it) => it.textbook?.id !== textbookId) }
            : prev
        );
      }
    } catch {
      // 해제 실패 시 목록은 유지한다.
    }
  };

  const items = groups[filter] || [];

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
      <h2 className="break-keep text-base font-bold text-slate-800 md:text-lg">
        {t("p2.myLearning.sectionTitle")}
      </h2>

      {!loading && !error && (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { label: "공부한 교재", value: `${summary.books}권` },
            { label: "완료한 교재", value: `${summary.completed}권` },
            { label: "누적 학습시간", value: formatStudySeconds(summary.seconds, t) },
            { label: "읽은 페이지", value: `${summary.pages}쪽` },
          ].map((c) => (
            <div key={c.label} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-[11px] font-semibold text-slate-500">{c.label}</p>
              <p className="mt-0.5 text-base font-extrabold text-slate-800">{c.value}</p>
            </div>
          ))}
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label={t("p2.myLearning.sectionTitle")}>
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            role="tab"
            aria-selected={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={
              "flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 " +
              (filter === f.key
                ? "bg-blue-600 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-600")
            }
          >
            {t(f.tKey)}
            <span className="rounded-full bg-white/20 px-1.5 text-xs tabular-nums">
              {Number(groups[f.key]?.length || 0)}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-5" aria-live="polite">
        {loading ? (
          <div className="space-y-3" aria-busy="true">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex gap-4 rounded-2xl border border-slate-100 bg-white p-4">
                <div className="h-28 w-20 shrink-0 animate-pulse rounded-lg bg-slate-100" />
                <div className="flex-1 space-y-2 py-1">
                  <div className="h-4 w-1/3 animate-pulse rounded bg-slate-100" />
                  <div className="h-3 w-2/3 animate-pulse rounded bg-slate-100" />
                  <div className="h-8 w-40 animate-pulse rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center">
            <p className="text-sm text-slate-500">{t("p2.myLearning.loadFail")}</p>
            <Button variant="outline" onClick={() => setNonce((n) => n + 1)} className="mt-3 rounded-xl">
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              {t("common.retry")}
            </Button>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center">
            <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm text-slate-500">{t("p2.myLearning.empty")}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => (
              <MyTextbookCard
                key={item.textbook?.id}
                item={item}
                mode={filter}
                onUnbookmark={handleUnbookmark}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}