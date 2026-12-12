import React, { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  RotateCcw,
  TriangleAlert,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

// 시험 문제지 PDF 뷰어 — 한 번에 한 페이지씩 렌더링한다.
// 브라우저 기본 PDF 뷰어(iframe)는 사용자별 보기 설정(2쪽 보기)에 따라 두 페이지가
// 나란히 표시되어 글씨가 작아지고, 확대·페이지 이동을 우리가 제어할 수 없다.
// 그래서 pdfjs로 페이지를 canvas에 직접 그려 '기본 = 한 페이지 · 너비 맞춤'으로 고정한다.
// - 100%는 '현재 패널 너비에 맞춤'을 뜻하고, 그 위에서 확대/축소한다.
// - 확대 시에는 스크롤로 이동한다. (PC·모바일 동일)
// - pdfjs 로딩이 실패하면(네트워크/CORS 등) 기본 뷰어로 한 페이지 표시로 대체한다.
const ZOOM_MIN = 50;
const ZOOM_MAX = 300;
const ZOOM_STEP = 25;

export default function ExamPdfViewer({ pdfUrl, title, onRefresh, refreshing }) {
  const [doc, setDoc] = useState(null);
  const [pageCount, setPageCount] = useState(0);
  const [page, setPage] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [zoom, setZoom] = useState(100);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [rendering, setRendering] = useState(true);
  const [containerWidth, setContainerWidth] = useState(0);

  const scrollRef = useRef(null);
  const canvasRef = useRef(null);
  const renderTaskRef = useRef(null);
  const docRef = useRef(null);

  // 문서 로드 (서명 URL이 갱신되면 새로 로드)
  useEffect(() => {
    let alive = true;
    setStatus("loading");
    setDoc(null);
    setPageCount(0);
    setPage(1);
    setPageInput("1");

    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
        pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
        const loaded = await pdfjs.getDocument({ url: pdfUrl }).promise;
        if (!alive) {
          loaded.destroy();
          return;
        }
        docRef.current = loaded;
        setDoc(loaded);
        setPageCount(loaded.numPages);
        setStatus("ready");
      } catch {
        if (alive) setStatus("error");
      }
    })();

    return () => {
      alive = false;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          /* noop */
        }
        renderTaskRef.current = null;
      }
      if (docRef.current) {
        docRef.current.destroy();
        docRef.current = null;
      }
    };
  }, [pdfUrl]);

  // 패널 너비 측정 → '너비 맞춤' 기준값
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return undefined;
    const measure = () => setContainerWidth(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setPageInput(String(page));
  }, [page]);

  // 현재 페이지를 canvas에 렌더링
  useEffect(() => {
    if (!doc || !containerWidth) return undefined;
    let alive = true;

    (async () => {
      setRendering(true);
      try {
        const pdfPage = await doc.getPage(page);
        if (!alive) return;
        const base = pdfPage.getViewport({ scale: 1 });
        const fitScale = Math.max(0.1, (containerWidth - 20) / base.width);
        const viewport = pdfPage.getViewport({ scale: fitScale * (zoom / 100) });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const ctx = canvas.getContext("2d");
        // 이전 렌더링이 끝난 뒤에 같은 canvas를 다시 사용한다.
        const previousTask = renderTaskRef.current;
        if (previousTask) {
          try {
            previousTask.cancel();
          } catch {
            /* noop */
          }
          await previousTask.promise.catch(() => {});
          if (!alive) return;
        }
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        const task = pdfPage.render({
          canvasContext: ctx,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null,
        });
        renderTaskRef.current = task;
        await task.promise;
        if (alive) setRendering(false);
      } catch (e) {
        // 취소(RenderingCancelledException)는 무시한다.
        if (alive && e?.name !== "RenderingCancelledException") setRendering(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [doc, page, zoom, containerWidth]);

  const goPrev = useCallback(() => setPage((p) => Math.max(1, p - 1)), []);
  const goNext = useCallback(
    () => setPage((p) => Math.min(pageCount || 1, p + 1)),
    [pageCount]
  );

  const commitPage = () => {
    const next = Math.floor(Number(pageInput));
    if (!Number.isFinite(next) || next < 1 || (pageCount && next > pageCount)) {
      setPageInput(String(page));
      return;
    }
    setPage(next);
    if (scrollRef.current) scrollRef.current.scrollTo({ top: 0, left: 0 });
  };

  // pdfjs 로딩 실패 → 기본 뷰어를 한 페이지·너비 맞춤으로 표시
  if (status === "error") {
    return (
      <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <PaperToolbar
          page={page}
          pageInput={pageInput}
          setPageInput={setPageInput}
          commitPage={commitPage}
          onPrev={goPrev}
          onNext={goNext}
          zoom={zoom}
          setZoom={setZoom}
          pdfUrl={pdfUrl}
          onRefresh={onRefresh}
          refreshing={refreshing}
        />
        <div className="flex items-center gap-1.5 border-b border-amber-100 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-700">
          <TriangleAlert className="h-3.5 w-3.5" />
          문제지 뷰어를 불러오지 못해 기본 보기로 표시합니다. 한 페이지씩 표시됩니다.
        </div>
        <iframe
          key={`${pdfUrl}-${page}`}
          src={`${pdfUrl}#page=${page}&view=FitH&zoom=${zoom}&toolbar=0&navpanes=0`}
          title={`${title || "시험"} 문제지 PDF`}
          className="min-h-[380px] w-full flex-1 border-0 bg-slate-50"
        />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <PaperToolbar
        page={page}
        pageInput={pageInput}
        setPageInput={setPageInput}
        commitPage={commitPage}
        onPrev={goPrev}
        onNext={goNext}
        zoom={zoom}
        setZoom={setZoom}
        pageCount={pageCount}
        pdfUrl={pdfUrl}
        onRefresh={onRefresh}
        refreshing={refreshing}
      />

      <div ref={scrollRef} className="relative flex-1 overflow-auto bg-slate-100 p-2.5">
        {status === "loading" ? (
          <div className="flex h-full min-h-[320px] items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
          </div>
        ) : (
          <div className="flex min-h-full min-w-full items-start justify-center">
            <div className="relative">
              <canvas
                ref={canvasRef}
                className="block rounded-md bg-white shadow-sm"
                aria-label={`${title || "시험"} 문제지 ${page}쪽`}
              />
              {rendering ? (
                <div className="absolute inset-0 flex items-center justify-center rounded-md bg-white/70">
                  <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
                </div>
              ) : null}
            </div>
          </div>
        )}
      </div>

      <p className="border-t border-slate-100 px-3 py-1.5 text-[11px] text-slate-400">
        한 페이지씩 표시됩니다. 확대하면 스크롤로 이동할 수 있습니다.
      </p>
    </div>
  );
}

// 확대·축소 · 페이지 이동 · 새 창 도구 모음
function PaperToolbar({
  page,
  pageInput,
  setPageInput,
  commitPage,
  onPrev,
  onNext,
  zoom,
  setZoom,
  pageCount,
  pdfUrl,
  onRefresh,
  refreshing,
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 px-2 py-2">
      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={() => setZoom((z) => Math.max(ZOOM_MIN, z - ZOOM_STEP))}
        disabled={zoom <= ZOOM_MIN}
        aria-label="축소"
        className="h-8 w-8 rounded-lg border-slate-200"
      >
        <ZoomOut className="h-4 w-4" />
      </Button>
      <button
        type="button"
        onClick={() => setZoom(100)}
        title="화면 너비에 맞춤"
        className="w-12 text-center text-xs font-semibold text-slate-600 hover:text-blue-600"
      >
        {zoom}%
      </button>
      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={() => setZoom((z) => Math.min(ZOOM_MAX, z + ZOOM_STEP))}
        disabled={zoom >= ZOOM_MAX}
        aria-label="확대"
        className="h-8 w-8 rounded-lg border-slate-200"
      >
        <ZoomIn className="h-4 w-4" />
      </Button>

      <span className="mx-1 h-5 w-px bg-slate-200" />

      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={onPrev}
        disabled={page <= 1}
        aria-label="이전 페이지"
        className="h-8 w-8 rounded-lg border-slate-200"
      >
        <ChevronLeft className="h-4 w-4" />
      </Button>
      <Input
        value={pageInput}
        onChange={(e) => setPageInput(e.target.value)}
        onBlur={commitPage}
        onKeyDown={(e) => {
          if (e.key === "Enter") commitPage();
        }}
        inputMode="numeric"
        aria-label="페이지"
        className="h-8 w-14 rounded-lg px-2 text-center text-xs"
      />
      <span className="text-xs font-medium text-slate-500">/ {pageCount || "-"}</span>
      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={onNext}
        disabled={!pageCount || page >= pageCount}
        aria-label="다음 페이지"
        className="h-8 w-8 rounded-lg border-slate-200"
      >
        <ChevronRight className="h-4 w-4" />
      </Button>

      <div className="ml-auto flex items-center gap-2">
        {onRefresh ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onRefresh}
            disabled={refreshing}
            className="h-8 rounded-lg px-2 text-xs text-slate-500"
          >
            <RotateCcw className="mr-1 h-3.5 w-3.5" />
            다시 열기
          </Button>
        ) : null}
        <a
          href={pdfUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
        >
          새 창
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>
    </div>
  );
}