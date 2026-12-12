import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Crown, Eye, Heart, LogIn, MessageCircle, SearchX } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/I18nContext";
import { fetchTextbookReaderAccess, fetchTextbookEngagement } from "@/services/textbookService";
import { TextbookLevelLabel } from "@/components/textbooks/TextbookCard";
import TextbookEngagement from "@/components/textbooks/TextbookEngagement";
import RelatedTextbooks from "@/components/textbooks/RelatedTextbooks";
import TextbookStudyPanel from "@/components/textbooks/TextbookStudyPanel";
import TextbookListenSection from "@/components/textbooks/TextbookListenSection";
import ReaderListenTabs from "@/components/textbooks/ReaderListenTabs";
import useTextbookPageTracker from "@/hooks/useTextbookPageTracker";

// 게스트 중복 열람 방지용 브라우저 세션 키(localStorage).
// 외부 뷰어 URL은 절대 저장하지 않는다(세션 키만).
function getViewerSessionKey() {
  try {
    const KEY = "malmoonclick_textbook_viewer_key_v1";
    let value = localStorage.getItem(KEY);
    if (!value) {
      value =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `vk_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      localStorage.setItem(KEY, value);
    }
    return value;
  } catch {
    return "";
  }
}

export default function TextbookReaderPage() {
  const { slug } = useParams();
  const { t } = useI18n();
  const [state, setState] = useState({ status: "loading", data: null, reason: null });
  const [retryNonce, setRetryNonce] = useState(0);
  const iframeRef = useRef(null);
  const [engagement, setEngagement] = useState(null);
  const [engagementError, setEngagementError] = useState(false);
  const [engagementNonce, setEngagementNonce] = useState(0);

  const fetchAccess = useCallback(async () => {
    setState({ status: "loading", data: null, reason: null });
    try {
      const resp = await fetchTextbookReaderAccess(slug, getViewerSessionKey());
      if (resp && resp.ok && resp.allowed) {
        setState({ status: "allowed", data: resp, reason: null });
      } else if (resp && resp.ok) {
        setState({ status: "denied", data: null, reason: resp.reason || "NOT_FOUND" });
      } else {
        setState({ status: "error", data: null, reason: null });
      }
    } catch {
      setState({ status: "error", data: null, reason: null });
    }
  }, [slug]);

  useEffect(() => {
    fetchAccess();
  }, [fetchAccess, retryNonce]);

  // Engagement(좋아요·댓글·관련 교재) 조회 — Reader 렌더를 절대 막지 않는다.
  // 이 조회는 조회수를 증가시키지 않는다(증가 권한은 기존 recordTextbookView 흐름만 보유).
  useEffect(() => {
    if (state.status !== "allowed") {
      setEngagement(null);
      setEngagementError(false);
      return;
    }
    let cancelled = false;
    setEngagement(null);
    setEngagementError(false);
    (async () => {
      try {
        const resp = await fetchTextbookEngagement(slug);
        if (cancelled) return;
        if (resp && resp.ok) setEngagement(resp);
        else setEngagementError(true);
      } catch {
        if (!cancelled) setEngagementError(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug, state.status, engagementNonce]);

  // 읽은 페이지 자동 기록(같은 출처 뷰어만). 외부 뷰어는 시간·완료만 기록된다.
  const pageTracker = useTextbookPageTracker({
    iframeRef,
    slug,
    enabled: state.status === "allowed",
  });

  const handleCountsChange = useCallback((counts) => {
    setEngagement((prev) => (prev ? { ...prev, ...counts } : prev));
  }, []);

  const retry = () => setRetryNonce((n) => n + 1);
  const retryEngagement = () => setEngagementNonce((n) => n + 1);

  // ── 상태별 화면 ──────────────────────────────────────────
  if (state.status === "loading") {
    return (
      <div className="min-h-screen bg-white">
        <SiteHeader />
        <main className="mx-auto max-w-6xl px-4 py-10" aria-busy="true">
          <div className="flex items-center gap-1 text-sm text-slate-400">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t("p2.textbooks.backToLibrary")}
          </div>
          <div className="mt-4 h-8 w-1/2 animate-pulse rounded bg-slate-100" />
          <div className="mt-6 flex h-[70vh] min-h-[480px] items-center justify-center rounded-2xl border border-slate-200 bg-slate-50">
            <div className="w-8 h-8 border-4 border-slate-200 border-t-blue-600 rounded-full animate-spin" />
            <span className="ms-3 text-sm text-slate-500">{t("p2.textbooks.readerLoading")}</span>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="min-h-screen bg-white">
        <SiteHeader />
        <main className="mx-auto max-w-6xl px-4 py-16 text-center">
          <p className="break-keep text-lg font-semibold text-slate-700">{t("p2.textbooks.loadFail")}</p>
          <Button onClick={retry} className="mt-6 rounded-xl bg-blue-600 hover:bg-blue-700">
            {t("common.retry")}
          </Button>
        </main>
        <SiteFooter />
      </div>
    );
  }

  if (state.status === "denied") {
    const reason = state.reason;
    if (reason === "LOGIN_REQUIRED") {
      return (
        <DeniedScreen
          icon={LogIn}
          title={t("p2.textbooks.loginRequiredDesc")}
          action={
            <Link to={`/login?returnTo=${encodeURIComponent(`/textbooks/${slug}/read`)}`}>
              <Button className="rounded-xl bg-blue-600 hover:bg-blue-700">
                <LogIn className="h-4 w-4" aria-hidden="true" />
                {t("nav.login")}
              </Button>
            </Link>
          }
        />
      );
    }
    if (reason === "PREMIUM_REQUIRED") {
      return (
        <DeniedScreen
          icon={Crown}
          title={t("p2.textbooks.premiumRequiredDesc")}
          action={
            <Link to="/premium">
              <Button className="rounded-xl bg-blue-600 hover:bg-blue-700">{t("p2.textbooks.premiumInfo")}</Button>
            </Link>
          }
        />
      );
    }
    return <DeniedScreen icon={SearchX} title={t("p2.textbooks.notFound")} />;
  }

  // ── 허용: Reader 렌더 ────────────────────────────────────
  const data = state.data;
  const textbook = data.textbook;
  const readerUrl = data.reader_url || "";
  const canEmbed = textbook.viewer_type === "heyzine" && !!readerUrl;
  const viewCount = Number(textbook.view_count || 0);

  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-6 md:py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/textbooks"
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:border-blue-300 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t("p2.textbooks.backToLibrary")}
          </Link>
          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
            <TextbookLevelLabel level={textbook.level} levelLabel={textbook.level_label} />
          </span>
        </div>
        <h1 className="mt-2 break-keep text-xl font-bold text-slate-800 md:text-2xl">{textbook.title}</h1>

        <div className="mt-2 flex flex-wrap items-center gap-4 text-sm text-slate-500">
          <span
            className="flex items-center gap-1"
            aria-label={t("p2.textbooks.viewCountAria", { count: viewCount })}
          >
            <Eye className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span className="tabular-nums">{viewCount}</span>
          </span>
          <span className="flex items-center gap-1" aria-label={t("p2.textbooks.likeTitle")}>
            <Heart className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span className="tabular-nums">{Number(engagement?.like_count || 0)}</span>
          </span>
          <span className="flex items-center gap-1" aria-label={t("p2.textbooks.commentTitle")}>
            <MessageCircle className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span className="tabular-nums">{Number(engagement?.comment_count || 0)}</span>
          </span>
        </div>

        {/* 학습관리(로그인 학생에게만 표시) — Reader 접근권한/iframe 로직에 영향 없음 */}
        <TextbookStudyPanel slug={slug} pageTracker={pageTracker} />

        {/* 일반 웹진 듣기 모듈 — PC: 좌측 교재/우측 듣기 분할, 모바일: 탭.
            페이지 자동 동기화는 없으며 학생이 직접 듣기 PAGE를 선택한다.
            문장은 서버 권한 확인 후 제공되며 권한 통과 교재에만 표시된다. */}
        <ReaderListenTabs
          webzine={
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              {canEmbed ? (
                <iframe
                  ref={iframeRef}
                  title={textbook.title}
                  src={readerUrl}
                  className="block h-[78vh] min-h-[480px] w-full"
                  allowFullScreen
                />
              ) : (
                <div className="flex h-[50vh] min-h-[320px] flex-col items-center justify-center gap-3 p-8 text-center">
                  <p className="break-keep text-sm text-slate-500">{t("p2.textbooks.internalViewerPending")}</p>
                </div>
              )}
            </div>
          }
          listen={
            textbook.listen_repeat_book_id ? (
              <TextbookListenSection bookId={textbook.listen_repeat_book_id} variant="panel" />
            ) : null
          }
        />

        {/* 좋아요 · 댓글 — 로딩/오류가 있어도 Reader 자체는 계속 보인다. */}
        {engagementError ? (
          <div className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 text-center">
            <p className="text-sm text-slate-500">{t("p2.textbooks.engagementLoadFail")}</p>
            <Button variant="outline" onClick={retryEngagement} className="mt-3 rounded-xl">
              {t("common.retry")}
            </Button>
          </div>
        ) : engagement ? (
          <>
            <TextbookEngagement
              textbookId={engagement.textbook_id}
              slug={slug}
              initial={engagement}
              onCountsChange={handleCountsChange}
            />
            <RelatedTextbooks items={engagement.related || []} />
          </>
        ) : null}
      </main>
      <SiteFooter />
    </div>
  );
}

function DeniedScreen({ icon: Icon, title, action }) {
  const { t } = useI18n();
  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-16 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
          <Icon className="h-6 w-6" aria-hidden="true" />
        </span>
        <p className="mt-4 break-keep text-lg font-semibold text-slate-700">{title}</p>
        {action && <div className="mt-6">{action}</div>}
        <div className="mt-4">
          <Link
            to="/textbooks"
            className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-blue-600"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t("p2.textbooks.backToLibrary")}
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}