import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Crown, Headphones, LogIn, RefreshCw } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { base44 } from "@/api/base44Client";
import WebzineViewer from "@/components/listen-repeat/WebzineViewer";
import BookPageStudyPanel from "@/components/listen-repeat/BookPageStudyPanel";
import BookCoverImage from "@/components/listen-repeat/BookCoverImage";
import {
  ensureBookCoverUrls,
  resolveBookCoverUrl,
} from "@/lib/listenRepeatCover";
import { fetchListenRepeatOfficialContent } from "@/services/listenRepeatLearningService";

// 🎧 공식 듣고 따라 말하기 훈련세트 상세 (학생용)
// 페이지(1페이지~) 단위 학습 + SET 빠른 선택 + 다중 페이지/전체 연속 학습.
// 문장은 서버(getListenRepeatOfficialContent)가 연결 교재 접근권한을 재판정한 뒤
// 저장된 ListenRepeatStep.sentences만 제공한다(직접 URL 우회 차단, OCR 없음).
export default function ListenRepeatBookDetailPage() {
  const { id } = useParams();
  // undefined: 로딩 중, null: 찾을 수 없음(비공개 포함)
  const [book, setBook] = useState(undefined);
  const [steps, setSteps] = useState([]);
  const [deniedReason, setDeniedReason] = useState(null); // LOGIN_REQUIRED | PREMIUM_REQUIRED | NOT_FOUND
  const [contentLoadError, setContentLoadError] = useState(false); // 일시 서버 오류(NOT_FOUND와 별개)
  const [coverOverride, setCoverOverride] = useState("");

  const load = useCallback(async () => {
    setBook(undefined);
    setSteps([]);
    setDeniedReason(null);
    setContentLoadError(false);
    setCoverOverride("");
    try {
      const rec = await base44.entities.ListenRepeatBook.get(id);
      if (!rec) {
        setBook(null);
        return;
      }
      setBook(rec);
      // STEP 문장은 직접 읽지 않고 서버 권한 확인 후 로딩한다.
      try {
        const resp = await fetchListenRepeatOfficialContent({ bookId: id });
        if (resp && resp.ok && resp.allowed) {
          setSteps(resp.pages || []);
        } else if (resp && resp.ok && !resp.allowed) {
          // 권한 거절(로그인/Premium/없음)은 정상 응답이다.
          setDeniedReason(resp.reason || "NOT_FOUND");
        } else {
          // 정상 응답이 아닌 경우(일시 서버 오류 등)는 NOT_FOUND로 오판하지 않는다.
          setContentLoadError(true);
        }
      } catch {
        // 일시적 서버 오류 — NOT_FOUND가 아니라 별도 오류 상태로 재시도를 제공한다.
        setContentLoadError(true);
      }
      // 연결 교재 표지/캐시 표지가 없으면 Webzine 대표 이미지를 서버에서 확인한다.
      if (!resolveBookCoverUrl(rec) && rec.webzine_url) {
        const covers = await ensureBookCoverUrls([rec.id]);
        if (covers[rec.id]) setCoverOverride(covers[rec.id]);
      }
    } catch {
      setBook(null);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const coverBook = book
    ? { ...book, thumbnail_url: book.thumbnail_url || coverOverride || "" }
    : null;

  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-10 md:py-14">
        <Link
          to="/listen-repeat-books"
          className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-blue-600"
        >
          ← 훈련세트 목록
        </Link>

        {book === undefined && (
          <div className="mt-10 flex justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-slate-700" />
          </div>
        )}

        {book === null && (
          <div className="mt-10 rounded-2xl border border-slate-200 bg-slate-50 p-10 text-center">
            <p className="text-base font-semibold text-slate-700">훈련세트를 찾을 수 없어요.</p>
            <p className="mt-2 text-sm text-slate-500">
              비공개 처리되었거나 삭제된 훈련세트일 수 있어요.
            </p>
          </div>
        )}

        {book && contentLoadError && !deniedReason && (
          <div className="mt-10 rounded-2xl border border-slate-200 bg-slate-50 p-10 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <Headphones className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-4 break-keep text-base font-semibold text-slate-700">
              공식 교재 학습 정보를 불러오지 못했습니다.
            </p>
            <button
              type="button"
              onClick={() => load()}
              className="mt-5 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-600"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" /> 다시 시도
            </button>
          </div>
        )}

        {book && deniedReason && (
          <div className="mt-10 rounded-2xl border border-slate-200 bg-slate-50 p-10 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              {deniedReason === "PREMIUM_REQUIRED" ? (
                <Crown className="h-6 w-6" aria-hidden="true" />
              ) : (
                <Headphones className="h-6 w-6" aria-hidden="true" />
              )}
            </span>
            <p className="mt-4 break-keep text-base font-semibold text-slate-700">
              {deniedReason === "PREMIUM_REQUIRED"
                ? "이 교재의 듣기 학습은 Premium 회원 전용이에요."
                : deniedReason === "LOGIN_REQUIRED"
                  ? "로그인 후 이용할 수 있어요."
                  : "이 훈련세트를 지금 이용할 수 없어요."}
            </p>
            {deniedReason === "PREMIUM_REQUIRED" && (
              <Link
                to="/premium"
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Crown className="h-4 w-4" aria-hidden="true" /> Premium 안내
              </Link>
            )}
            {deniedReason === "LOGIN_REQUIRED" && (
              <Link
                to={`/login?returnTo=${encodeURIComponent(`/listen-repeat-books/${id}`)}`}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" /> 로그인
              </Link>
            )}
            {deniedReason === "NOT_FOUND" && (
              <button
                type="button"
                onClick={() => load()}
                className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              >
                다시 시도
              </button>
            )}
          </div>
        )}

        {book && !deniedReason && !contentLoadError && (
          <>
            {coverBook && (
              <BookCoverImage
                book={coverBook}
                boxClass="mx-auto mt-6 aspect-[4/5] w-full max-w-[240px] overflow-hidden rounded-2xl border border-slate-100 bg-slate-50 shadow-sm"
              />
            )}
            <header className="mt-6 text-center">
              {book.textbook_title && (
                <p className="text-sm font-semibold text-slate-400">{book.textbook_title}</p>
              )}
              <h1 className="mt-1 break-keep text-2xl font-bold text-slate-800 md:text-3xl">
                {book.title}
              </h1>
              {book.english_title && (
                <p className="mt-1 break-keep text-sm font-medium text-slate-500">
                  {book.english_title}
                </p>
              )}
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                듣고 따라 말하기
              </p>
              {book.description && (
                <p className="mt-3 break-keep text-sm leading-relaxed text-slate-600">
                  {book.description}
                </p>
              )}
            </header>

            <p className="mt-8 rounded-xl bg-amber-50 px-4 py-3 text-center text-xs font-medium text-amber-700">
              처음 학습한다면 1페이지부터 순서대로 학습해 보세요. 각 페이지는 언제든 다시 복습할 수
              있어요.
            </p>

            {book.webzine_url && (
              <div className="mt-6">
                <WebzineViewer url={book.webzine_url} title={book.title} />
              </div>
            )}

            {steps.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
                아직 등록된 학습 페이지가 없어요.
              </div>
            ) : (
              <BookPageStudyPanel bookId={book.id} steps={steps} />
            )}
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}