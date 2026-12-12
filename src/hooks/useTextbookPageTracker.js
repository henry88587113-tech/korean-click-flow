import { useCallback, useEffect, useRef, useState } from "react";
import { recordTextbookPage } from "@/services/textbookLearningService";
import { base44 } from "@/api/base44Client";
import { saveLocalTextbookPage, markLocalPageSynced } from "@/lib/textbookLocalProgress";

/**
 * 교재 읽은 페이지 자동 기록기.
 *
 * - 같은 출처(우리 사이트) 교재 뷰어만 페이지를 읽는다. iframe 문서 안의 `.page` 섹션을
 *   IntersectionObserver로 관찰해 "화면에 절반 이상 보인 페이지"를 읽은 페이지로 기록한다.
 * - 외부(다른 도메인) 뷰어는 브라우저 보안 정책상 페이지를 알 수 없으므로 'external'로 표시하고
 *   시간·완료만 기록한다(가짜 페이지 진행률을 만들지 않는다).
 * - 페이지 기록은 항상 localStorage에 먼저 남기고(로컬 폴백), 서버 저장이 성공하면 동기화 표시만 지운다.
 * - 서버 전송은 3초 디바운스로 묶어 요청 수를 줄인다.
 */
export default function useTextbookPageTracker({ iframeRef, slug, enabled = true }) {
  const [support, setSupport] = useState("unknown"); // unknown | pages | external | unsupported | guest
  const [pageCount, setPageCount] = useState(null);
  const [currentPage, setCurrentPage] = useState(null);
  const [pagesRead, setPagesRead] = useState(0);
  const [saveError, setSaveError] = useState(false);

  const currentPageRef = useRef(null);
  const pageCountRef = useRef(null);
  const pendingRef = useRef(new Set());
  const flushTimerRef = useRef(null);

  // 상태 → ref 동기화: flush 시점에 항상 최신 페이지 수/현재 페이지를 쓴다.
  useEffect(() => {
    pageCountRef.current = pageCount;
  }, [pageCount]);
  useEffect(() => {
    currentPageRef.current = currentPage;
  }, [currentPage]);

  const flush = useCallback(async () => {
    if (!slug) return;
    // 게스트(비로그인)는 서버 기록 권한이 없다 — 호출 자체를 하지 않는다.
    try {
      if (!(await base44.auth.isAuthenticated())) return;
    } catch (e) {
      return;
    }
    const pages = [...pendingRef.current];
    const page = currentPageRef.current;
    const count = pageCountRef.current;
    if (!pages.length && !page) return;
    pendingRef.current.clear();
    // 1) 로컬에 먼저 저장(서버 실패해도 기록 유지)
    saveLocalTextbookPage({ slug, page, pageCount: count, pagesRead: pages });
    // 2) 서버 기록
    try {
      const resp = await recordTextbookPage({ slug, page: page || 0, pageCount: count || 0, pagesRead: pages });
      if (resp && resp.ok) {
        setSaveError(false);
        markLocalPageSynced(slug);
      } else {
        setSaveError(true);
      }
    } catch (e) {
      setSaveError(true);
    }
  }, [slug]);

  const scheduleFlush = useCallback(() => {
    if (flushTimerRef.current) return;
    flushTimerRef.current = setTimeout(() => {
      flushTimerRef.current = null;
      flush();
    }, 3000);
  }, [flush]);

  useEffect(() => {
    if (!enabled || !slug) return undefined;
    let disposed = false;
    let observer = null;
    let retryTimer = null;
    let attempts = 0;

    const attach = () => {
      if (disposed) return;
      const el = iframeRef?.current;
      if (!el) {
        retryTimer = setTimeout(attach, 800);
        return;
      }
      let doc = null;
      try {
        doc = el.contentDocument;
      } catch (e) {
        setSupport("external");
        return;
      }
      if (!doc) {
        attempts += 1;
        if (attempts < 25) retryTimer = setTimeout(attach, 800);
        else setSupport("external");
        return;
      }
      if (doc.readyState === "loading") {
        doc.addEventListener("DOMContentLoaded", attach, { once: true });
        return;
      }
      const pages = Array.from(doc.querySelectorAll(".page, [data-page], .textbook-page"));
      if (pages.length === 0) {
        setSupport("unsupported");
        return;
      }
      setSupport("pages");
      setPageCount(pages.length);
      pageCountRef.current = pages.length;

      const seen = new Set();
      const win = el.contentWindow;
      const IO = win?.IntersectionObserver || (typeof IntersectionObserver !== "undefined" ? IntersectionObserver : null);
      if (!IO) {
        setSupport("unsupported");
        return;
      }
      observer = new IO(
        (entries) => {
          let current = 0;
          entries.forEach((entry) => {
            const idx = pages.indexOf(entry.target) + 1;
            if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
              seen.add(idx);
              current = idx;
            }
          });
          if (current > 0) {
            currentPageRef.current = current;
            setCurrentPage(current);
          }
          seen.forEach((p) => pendingRef.current.add(p));
          setPagesRead(seen.size);
          if (seen.size > 0) scheduleFlush();
        },
        { threshold: [0.5] }
      );
      pages.forEach((p) => observer.observe(p));
    };

    // iframe 로드 완료 때마다 다시 부착(새로고침/문서 교체 대비)
    const el = iframeRef?.current;
    const onLoad = () => {
      attempts = 0;
      attach();
    };
    if (el) el.addEventListener("load", onLoad);
    attempts = 0;
    // 로그인 사용자만 기록한다(게스트는 서버 저장 권한이 없다 → 로컬 폴백도 만들지 않는다).
    (async () => {
      let authed = false;
      for (let i = 0; i < 20 && !authed && !disposed; i += 1) {
        try {
          authed = await base44.auth.isAuthenticated();
        } catch (e) {
          authed = false;
        }
        if (!authed) await new Promise((r) => setTimeout(r, 300));
      }
      if (disposed) return;
      if (!authed) {
        setSupport("guest");
        return;
      }
      attach();
    })();

    return () => {
      disposed = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (el) el.removeEventListener("load", onLoad);
      if (observer) observer.disconnect();
      if (flushTimerRef.current) {
        clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      // 남은 기록은 즉시 한 번 보낸다(best effort)
      if (pendingRef.current.size > 0) flush();
    };
  }, [enabled, slug, iframeRef, scheduleFlush, flush]);

  return { support, pageCount, currentPage, pagesRead, saveError, flush };
}
