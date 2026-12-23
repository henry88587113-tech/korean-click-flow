import React from "react";
import { Image } from "@/components/ui/image";
import { FileText } from "lucide-react";
import ExamPdfCover from "@/components/exams/ExamPdfCover";

// 시험 카드 상단 표지. 비율(1:1.414, A4 비율)은 고정하고 이미지는 잘라내지 않는다.
//   cover.kind === "webzine" → 웹진(Heyzine) 대표 이미지 = 실제 인쇄 표지
//   cover.kind === "pdf"     → 등록된 문제지 PDF 첫 페이지
//   cover.kind === "image"   → 시험 레코드의 표지 이미지(cover_image_url, 이식 모의고사 웹진 표지 등)
//   그 외                     → 표지 준비 중(빈 상태)
export const EXAM_COVER_RATIO_CLASS = "aspect-[1/1.414]";

export default function ExamCover({ cover, title }) {
  const kind = cover?.kind;
  const url = cover?.url || "";

  return (
    <div
      className={
        "relative flex w-full items-center justify-center overflow-hidden bg-gradient-to-b from-slate-100 to-slate-200 " +
        EXAM_COVER_RATIO_CLASS
      }
    >
      {(kind === "webzine" || kind === "image") && url ? (
        <Image
          src={url}
          alt={`${title || "시험"} 표지`}
          fittingType="fit"
          className="h-full w-full object-contain"
        />
      ) : kind === "pdf" && url ? (
        <ExamPdfCover pdfUrl={url} title={title} />
      ) : (
        <div className="flex flex-col items-center gap-2 px-4 text-center text-slate-400">
          <FileText className="h-10 w-10" />
          <span className="text-xs font-semibold">표지 준비 중</span>
        </div>
      )}
    </div>
  );
}