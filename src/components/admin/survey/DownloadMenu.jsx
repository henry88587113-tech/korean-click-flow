import React, { useState, useRef, useEffect } from "react";
import { ChevronDown, Download, FileSpreadsheet, FileText, BarChart, Filter, Star } from "lucide-react";

/**
 * 설문 결과 다운로드 드롭다운 메뉴(관리자 결과 페이지 우상단).
 * 6개 메뉴: 전체응답 Excel/CSV, 통계요약 Excel, 현재필터 Excel, 홍보동의 후기, 자유후기 전체.
 */
export default function DownloadMenu({ allResponses, filteredResponses, surveyTitle }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function onDoc(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const items = [
    { label: "전체 응답 Excel", icon: FileSpreadsheet, action: () => import("@/lib/surveyDownload").then((m) => m.downloadFullExcel(allResponses, surveyTitle)) },
    { label: "전체 응답 CSV", icon: FileText, action: () => import("@/lib/surveyDownload").then((m) => m.downloadFullCsv(allResponses, surveyTitle)) },
    { label: "통계 요약 Excel", icon: BarChart, action: () => import("@/lib/surveyDownload").then((m) => m.downloadSummaryExcel(allResponses, surveyTitle)) },
    { label: "현재 필터 결과 Excel", icon: Filter, action: () => import("@/lib/surveyDownload").then((m) => m.downloadFilteredExcel(filteredResponses, surveyTitle)) },
    { label: "홍보 활용 동의 후기", icon: Star, action: () => import("@/lib/surveyDownload").then((m) => m.downloadPromoReviews(allResponses, false)) },
    { label: "자유 후기 전체", icon: FileText, action: () => import("@/lib/surveyDownload").then((m) => m.downloadAllReviews(allResponses, false)) },
  ];

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
      >
        <Download className="h-4 w-4" /> 다운로드 <ChevronDown className="h-3 w-3" />
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
          {items.map((it) => (
            <button
              key={it.label}
              type="button"
              onClick={() => { it.action(); setOpen(false); }}
              className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-blue-50"
            >
              <it.icon className="h-4 w-4 text-blue-500" /> {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}