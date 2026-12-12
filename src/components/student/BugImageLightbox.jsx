import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { ChevronLeft, ChevronRight } from "lucide-react";

/**
 * 버그 첨부 이미지 확대 모달.
 * - 새 라이브러리 없이 기존 shadcn Dialog 재사용.
 * - 원본 비율 유지(object-contain), 최대 90vw / 85vh.
 * - ESC/배경 클릭 닫기(Dialog 기본), 좌우 화살표·버튼 탐색, 현재 번호 표시.
 * - 로드 실패 시 안전한 대체 문구.
 */
export default function BugImageLightbox({ open, onOpenChange, images = [], startIndex = 0 }) {
  const [idx, setIdx] = useState(startIndex);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (open) {
      setIdx(Math.max(0, Math.min(startIndex, (images.length || 1) - 1)));
      setFailed(false);
    }
  }, [open, startIndex, images.length]);

  useEffect(() => {
    if (!open || images.length <= 1) return;
    const onKey = (e) => {
      if (e.key === "ArrowLeft") setIdx((i) => (i - 1 + images.length) % images.length);
      else if (e.key === "ArrowRight") setIdx((i) => (i + 1) % images.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, images.length]);

  if (!open || images.length === 0) return null;
  const url = images[idx];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-[90vw] gap-0 border-none bg-black/95 p-0 sm:max-w-[90vw]"
      >
        <DialogTitle className="sr-only">첨부 이미지 확대</DialogTitle>
        <div className="relative flex h-[85vh] w-full items-center justify-center overflow-auto">
          {failed ? (
            <p className="px-4 text-center text-sm text-slate-300">이미지를 불러오지 못했습니다.</p>
          ) : (
            <img
              src={url}
              alt={`첨부 이미지 ${idx + 1}`}
              className="max-h-[85vh] max-w-[90vw] object-contain"
              onError={() => setFailed(true)}
            />
          )}
          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setIdx((i) => (i - 1 + images.length) % images.length)}
                className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-2 text-white hover:bg-black/80"
                aria-label="이전 이미지"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setIdx((i) => (i + 1) % images.length)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-2 text-white hover:bg-black/80"
                aria-label="다음 이미지"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
          <span className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-white">
            {idx + 1} / {images.length}
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}