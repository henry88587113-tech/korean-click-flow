import React from "react";
import { BookOpen, ExternalLink } from "lucide-react";

// 📖 공식 듣기교재 Webzine 보기 — 기존 교재 Reader(TextbookReaderPage)와 동일한
// 안전 iframe 임베드 방식을 재사용한다. Webzine core는 수정하지 않고 보기만 제공.
// 임베드가 차단되는 환경을 대비해 [새 창에서 교재 보기] fallback 버튼을 항상 함께 제공.
export default function WebzineViewer({ url, title }) {
  if (!url) return null;
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-800">
          <BookOpen className="h-4 w-4 text-blue-600" aria-hidden="true" />
          교재 보기
        </h2>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:border-blue-300 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
        >
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
          새 창에서 교재 보기
        </a>
      </div>
      <div className="mt-3 overflow-hidden rounded-xl border border-slate-200">
        <iframe
          title={title || "교재"}
          src={url}
          className="block h-[70vh] min-h-[420px] w-full"
          allowFullScreen
        />
      </div>
    </section>
  );
}