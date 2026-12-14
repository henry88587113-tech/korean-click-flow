import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { base44 } from "@/api/base44Client";
import ListenRepeatBookCard from "@/components/listen-repeat/ListenRepeatBookCard";
import {
  ensureBookCoverUrls,
  resolveBookCoverUrl,
} from "@/lib/listenRepeatCover";

// 🎧 공식 듣고 따라 말하기 교재 목록 (학생용)
// - 관리자가 등록한 ListenRepeatBook(active=true) 중 노출 위치가 허용된 것만 표시
// - show_in_listen_library=true(명시 허용) 또는 기존 독립 듣기교재(textbook_id 없음, 미설정)
// - 일반교재 연결 듣기세트는 기본 숨김(교재 Reader 내 듣기 기능은 그대로 유지)
// - 문장 데이터는 DB에 저장된 것만 사용하며 파일 업로드 없음
export default function ListenRepeatBooksPage() {
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    setNeedsLogin(false);
    try {
      const authed = await base44.auth.isAuthenticated();
      if (!authed) {
        setNeedsLogin(true);
        setBooks([]);
        return;
      }
      const page = await base44.entities.ListenRepeatBook.filter(
        { active: true },
        { sort: "sort_order", limit: 200 }
      );
      // 노출 위치 분리: 명시 허용(show_in_listen_library=true) 교재 + 기존 독립 듣기교재만 표시.
      // 일반교재 연결 듣기세트는 show_in_listen_library=true가 아니면 자동 노출되지 않는다.
      const items = (page.items || []).filter(
        (b) =>
          b.show_in_listen_library === true ||
          (b.show_in_listen_library == null && !String(b.textbook_id || "").trim())
      );
      setBooks(items);
      // 표지가 없는 책은 Webzine 대표 이미지를 서버에서 확인해 채운다(placeholder만 채움).
      const missing = items.filter((b) => !resolveBookCoverUrl(b)).map((b) => b.id);
      const covers = await ensureBookCoverUrls(missing);
      if (Object.keys(covers).length) {
        setBooks((prev) =>
          prev.map((b) => (covers[b.id] ? { ...b, thumbnail_url: covers[b.id] } : b))
        );
      }
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, retryNonce]);

  const gridClass = "grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6 xl:grid-cols-4";

  let body;
  if (loading) {
    body = (
      <div className={gridClass} aria-busy="true">
        {Array.from({ length: 4 }).map((_, i) => (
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
  } else if (needsLogin) {
    body = (
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-10 text-center">
        <p className="text-base font-semibold text-slate-700">로그인이 필요해요</p>
        <p className="mt-2 text-sm text-slate-500">공식 듣기 교재는 로그인 후 학습할 수 있어요.</p>
        <Button asChild className="mt-5 rounded-xl bg-blue-600 text-white hover:bg-blue-700">
          <Link to="/login">로그인하기</Link>
        </Button>
      </div>
    );
  } else if (loadError) {
    body = (
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-10 text-center">
        <p className="text-base font-semibold text-slate-700">목록을 불러오지 못했어요.</p>
        <Button
          variant="outline"
          onClick={() => setRetryNonce((n) => n + 1)}
          className="mt-4 rounded-xl border-slate-200 text-slate-600 hover:bg-slate-50"
        >
          다시 시도
        </Button>
      </div>
    );
  } else if (books.length === 0) {
    body = (
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-10 text-center">
        <p className="text-base font-semibold text-slate-700">아직 등록된 공식 듣기 교재가 없어요.</p>
        <p className="mt-2 text-sm text-slate-500">아래에서 내 이미지/PDF로 바로 연습할 수 있어요.</p>
      </div>
    );
  } else {
    body = (
      <div className={gridClass}>
        {books.map((book) => (
          <ListenRepeatBookCard key={book.id} book={book} />
        ))}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />
      <main>
        <section className="bg-gradient-to-b from-blue-50 to-white">
          <div className="mx-auto max-w-6xl px-4 py-12 md:py-16">
            <h1 className="break-keep text-3xl font-bold text-slate-800 md:text-4xl">
              🎧 듣고 따라 말하기 교재
            </h1>
            <p className="mt-3 max-w-2xl break-keep text-sm leading-relaxed text-slate-600 md:text-base">
              단계별로 한국어 문장을 반복해서 들으며 따라 말해 보세요. 음성은 브라우저 한국어
              TTS로 재생됩니다.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-10 md:py-14">
          <div aria-live="polite">{body}</div>

          <div className="mt-12 rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center">
            <p className="text-sm font-semibold text-slate-700">내 교재로 연습하고 싶나요?</p>
            <Link
              to="/listen-and-repeat"
              className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-6 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              내 이미지/PDF 업로드
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}