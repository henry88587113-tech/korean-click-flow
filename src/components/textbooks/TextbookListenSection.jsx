import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Crown, Headphones, LogIn, RefreshCw } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import BookPageStudyPanel from "@/components/listen-repeat/BookPageStudyPanel";
import ReaderPageListenPlayer from "@/components/textbooks/ReaderPageListenPlayer";
import { fetchListenRepeatOfficialContent } from "@/services/listenRepeatLearningService";

// 🎧 일반교재 Reader 안의 "듣고 따라 말하기" 영역.
// Webzine(시각 교재)을 두 번 렌더하지 않고, Reader의 기존 Webzine 바로 아래에서
// 공식 듣기 학습 UI(SET/PAGE 선택)를 제공한다.
// 문장은 서버(getListenRepeatOfficialContent)가 연결 교재 접근권한을 재판정한 뒤
// 관리자가 저장한 ListenRepeatStep.sentences만 사용한다(OCR 없음, 새 TTS 엔진 없음).
// variant="panel": Reader 분할 레이아웃(우측 칼럼)용 — 상단 여백 없이 렌더.
// variant="section"(기본): 기존처럼 교재 화면 아래 섹션으로 렌더.
export default function TextbookListenSection({ bookId, variant = "section" }) {
  const { t } = useI18n();
  const [state, setState] = useState({ status: "loading", pages: [], bookTitle: "", reason: null });
  const [nonce, setNonce] = useState(0);
  // 교재별 예외: 관리자가 1페이지부터 음성을 허용한 교재만 1페이지부터 재생(기본 = 1~2페이지 차단).
  const [allowFromFirstPage, setAllowFromFirstPage] = useState(false);

  useEffect(() => {
    if (!bookId) {
      setState({ status: "unavailable", pages: [], reason: null });
      return undefined;
    }
    let cancelled = false;
    setState({ status: "loading", pages: [], reason: null });
    setAllowFromFirstPage(false);
    (async () => {
      try {
        const resp = await fetchListenRepeatOfficialContent({ bookId });
        if (cancelled) return;
        if (resp && resp.ok && resp.allowed) {
          setState({
            status: "ready",
            pages: resp.pages || [],
            bookTitle: resp.book?.title || "",
            reason: null,
          });
          setAllowFromFirstPage(resp.book?.enable_from_first_page === true);
        } else if (resp && resp.ok) {
          setState({ status: "denied", pages: [], reason: resp.reason || "NOT_FOUND" });
        } else {
          setState({ status: "error", pages: [], reason: null });
        }
      } catch {
        if (!cancelled) setState({ status: "error", pages: [], reason: null });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [bookId, nonce]);

  // 카드 [🎧 듣기 학습](#listen) 진입 시 듣기 영역으로 스크롤.
  useEffect(() => {
    if (window.location.hash !== "#listen") return;
    const timer = setTimeout(() => {
      document.getElementById("listen")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 150);
    return () => clearTimeout(timer);
  }, []);

  // 기본 2(표지/목차 차단) · 교재별 허용 시 0(1페이지부터 재생)
  const pageBlockLimit = allowFromFirstPage ? 0 : 2;

  return (
    <section
      id="listen"
      className={variant === "panel" ? "scroll-mt-20" : "mt-10 scroll-mt-20"}
    >
      <h2 className="flex items-center gap-2 break-keep text-lg font-bold text-slate-800 md:text-xl">
        <Headphones className="h-5 w-5 text-blue-600" aria-hidden="true" />
        {t("p2.textbooks.listenSectionTitle")}
      </h2>

      {state.status === "loading" && (
        <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
          {t("p2.textbooks.readerLoading")}
        </div>
      )}

      {state.status === "unavailable" && (
        <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
          {t("p2.textbooks.listenUnavailable")}
        </div>
      )}

      {state.status === "error" && (
        <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center">
          <p className="text-sm text-slate-500">{t("p2.textbooks.listenLoadFail")}</p>
          <button
            type="button"
            onClick={() => setNonce((n) => n + 1)}
            className="mt-3 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 hover:border-blue-300 hover:text-blue-600"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            {t("common.retry")}
          </button>
        </div>
      )}

      {state.status === "denied" && (
        <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center">
          <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
            {state.reason === "PREMIUM_REQUIRED" ? (
              <Crown className="h-5 w-5" aria-hidden="true" />
            ) : (
              <LogIn className="h-5 w-5" aria-hidden="true" />
            )}
          </span>
          <p className="mt-3 break-keep text-sm font-medium text-slate-600">
            {state.reason === "PREMIUM_REQUIRED"
              ? t("p2.textbooks.listenPremiumRequired")
              : state.reason === "LOGIN_REQUIRED"
                ? t("p2.textbooks.listenLoginRequired")
                : t("p2.textbooks.listenLoadFail")}
          </p>
          {state.reason === "PREMIUM_REQUIRED" && (
            <Link
              to="/premium"
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <Crown className="h-4 w-4" aria-hidden="true" />
              {t("p2.textbooks.premiumInfo")}
            </Link>
          )}
          {state.reason === "LOGIN_REQUIRED" && (
            <Link
              to={`/login?returnTo=${encodeURIComponent(window.location.pathname + window.location.search + "#listen")}`}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              {t("nav.login")}
            </Link>
          )}
        </div>
      )}

      {state.status === "ready" && (
        state.pages.length === 0 ? (
          /* 음성 미등록 교재 — 대기 화면 표시, 재생 진입 경로 없음(비활성) */
          <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center">
            <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
              <Headphones className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-bold text-slate-700">
              {t("p2.textbooks.listenWaitTitle")}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {t("p2.textbooks.listenWaitDesc")}
            </p>
          </div>
        ) : variant === "panel" ? (
          /* Reader 우측 패널: 학습 페이지 이동 없이 패널 안에서 직접 재생 */
          <ReaderPageListenPlayer
            bookId={bookId}
            bookTitle={state.bookTitle}
            steps={state.pages}
            blockedPageLimit={pageBlockLimit}
          />
        ) : (
          <BookPageStudyPanel bookId={bookId} steps={state.pages} blockedPageLimit={pageBlockLimit} />
        )
      )}
    </section>
  );
}