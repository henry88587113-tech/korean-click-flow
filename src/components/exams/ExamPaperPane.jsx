import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { ExternalLink, Maximize2, Minimize2, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import ExamPdfViewer from "@/components/exams/ExamPdfViewer";

// 웹진(Heyzine)은 뷰어 표시 방식(한 장/두 장)이 서버 설정으로 내려와 URL로 제어할 수 없다.
// 그래서 확대·넓게 보기·새 창으로 최대한 크게 볼 수 있게 제공한다.
const WEBZINE_ZOOM_STEPS = [100, 125, 150, 175, 200, 250];

// 응시 화면 왼쪽(PC) / 문제지 탭(모바일) 문제지 뷰어.
// - 웹진 URL 운영 방식을 우선한다. (등록된 PDF는 웹진이 없을 때만 사용하는 선택 기능)
// - PDF: 한 번에 한 페이지씩 렌더링하는 전용 뷰어(확대·축소, 페이지 이동).
// - 비공개 PDF는 서버가 발급한 제한 수명 서명 URL을 그대로 사용한다.
export default function ExamPaperPane({
  pdfUrl,
  webzineUrl,
  title,
  onRefresh,
  refreshing,
  wide = false,
  onToggleWide,
}) {
  const [webzineZoom, setWebzineZoom] = useState(100);

  if (webzineUrl) {
    const zoomStep = (delta) => {
      const index = WEBZINE_ZOOM_STEPS.indexOf(webzineZoom);
      const next = Math.min(
        WEBZINE_ZOOM_STEPS.length - 1,
        Math.max(0, (index === -1 ? 0 : index) + delta)
      );
      setWebzineZoom(WEBZINE_ZOOM_STEPS[next]);
    };

    return (
      <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 px-2 py-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => zoomStep(-1)}
            disabled={webzineZoom <= WEBZINE_ZOOM_STEPS[0]}
            aria-label="축소"
            className="h-8 w-8 rounded-lg border-slate-200"
          >
            <ZoomOut className="h-4 w-4" />
          </Button>
          <button
            type="button"
            onClick={() => setWebzineZoom(100)}
            title="화면에 맞춤"
            className="w-12 text-center text-xs font-semibold text-slate-600 hover:text-blue-600"
          >
            {webzineZoom}%
          </button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => zoomStep(1)}
            disabled={webzineZoom >= WEBZINE_ZOOM_STEPS[WEBZINE_ZOOM_STEPS.length - 1]}
            aria-label="확대"
            className="h-8 w-8 rounded-lg border-slate-200"
          >
            <ZoomIn className="h-4 w-4" />
          </Button>

          {onToggleWide ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onToggleWide}
              className="ml-1 hidden h-8 rounded-lg border-slate-200 px-2 text-xs text-slate-600 lg:inline-flex"
            >
              {wide ? (
                <>
                  <Minimize2 className="mr-1 h-3.5 w-3.5" />
                  답안지 함께 보기
                </>
              ) : (
                <>
                  <Maximize2 className="mr-1 h-3.5 w-3.5" />
                  문제지 크게 보기
                </>
              )}
            </Button>
          ) : null}

          <div className="ml-auto flex items-center gap-2">
            <span className="hidden text-[11px] text-slate-400 sm:inline">문제지 (웹진)</span>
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
              href={webzineUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
            >
              새 창으로
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-slate-100">
          <iframe
            src={webzineUrl}
            title={`${title || "시험"} 문제지`}
            allowFullScreen
            className="border-0 bg-white"
            style={{
              width: `${webzineZoom}%`,
              height: `${webzineZoom}%`,
              minWidth: "100%",
              minHeight: `${Math.round((420 * webzineZoom) / 100)}px`,
            }}
          />
        </div>

        <p className="border-t border-slate-100 px-3 py-1.5 text-[11px] text-slate-400">
          확대하면 문제지를 크게 볼 수 있고, 스크롤로 이동할 수 있습니다.
        </p>
      </div>
    );
  }

  if (pdfUrl) {
    return (
      <ExamPdfViewer
        pdfUrl={pdfUrl}
        title={title}
        onRefresh={onRefresh}
        refreshing={refreshing}
      />
    );
  }

  return (
    <div className="flex h-full min-h-[320px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
      <p className="text-sm font-semibold text-slate-700">문제지를 불러올 수 없습니다.</p>
      <p className="mt-1 text-xs text-slate-500">
        관리자가 문제지(PDF 또는 웹진)를 등록하면 이곳에 표시됩니다.
      </p>
      {onRefresh ? (
        <Button
          variant="outline"
          size="sm"
          onClick={onRefresh}
          disabled={refreshing}
          className="mt-3 rounded-xl"
        >
          <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
          다시 시도
        </Button>
      ) : null}
    </div>
  );
}