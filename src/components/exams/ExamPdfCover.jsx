import React, { useEffect, useRef, useState } from "react";
import { FileText, Loader2 } from "lucide-react";

// 시험 표지(썸네일) — 등록된 문제지 PDF의 '첫 페이지'만 canvas에 그려 카드 표지로 쓴다.
// 웹진(Heyzine) 표지가 없고 PDF만 등록된 시험을 위한 대체 경로이며,
// 응시 화면의 뷰어(ExamPdfViewer)와 같은 pdfjs 로딩 방식을 그대로 재사용한다.
export default function ExamPdfCover({ pdfUrl, title }) {
  const canvasRef = useRef(null);
  const [status, setStatus] = useState("loading"); // loading | ready | error

  useEffect(() => {
    let alive = true;
    let doc = null;
    let task = null;
    setStatus("loading");

    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
        pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
        doc = await pdfjs.getDocument({ url: pdfUrl }).promise;
        const page = await doc.getPage(1);
        if (!alive) return;
        const base = page.getViewport({ scale: 1 });
        const scale = Math.min(2, Math.max(1, 900 / base.width));
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) return;
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        task = page.render({ canvasContext: canvas.getContext("2d"), viewport });
        await task.promise;
        if (alive) setStatus("ready");
      } catch (e) {
        if (alive && e?.name !== "RenderingCancelledException") setStatus("error");
      }
    })();

    return () => {
      alive = false;
      try {
        task?.cancel();
      } catch {
        /* noop */
      }
      try {
        doc?.destroy();
      } catch {
        /* noop */
      }
    };
  }, [pdfUrl]);

  if (status === "error") {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-slate-400">
        <FileText className="h-10 w-10" />
        <span className="text-xs font-semibold">표지를 불러오지 못했습니다</span>
      </div>
    );
  }

  return (
    <div className="relative flex h-full w-full items-center justify-center bg-white">
      <canvas
        ref={canvasRef}
        className="max-h-full max-w-full"
        aria-label={`${title || "시험"} 문제지 표지`}
      />
      {status === "loading" ? (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-100">
          <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
        </div>
      ) : null}
    </div>
  );
}