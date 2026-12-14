import React, { useEffect, useState } from "react";
import { Headphones } from "lucide-react";
import { resolveBookCoverUrl } from "@/lib/listenRepeatCover";

// 🎧 교재 대표 표지 박스 — 표지 이미지가 있으면 원본 비율 그대로(contain) 보여 주고,
// 이미지가 없거나 로드에 실패한 경우에만 헤드폰 placeholder를 보여준다.
export default function BookCoverImage({ book, title, boxClass }) {
  const coverUrl = resolveBookCoverUrl(book);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [coverUrl]);
  const label = title || (book && book.title) || "";

  return (
    <div className={boxClass}>
      {coverUrl && !failed ? (
        <img
          src={coverUrl}
          alt={label}
          loading="lazy"
          className="h-full w-full object-contain"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-b from-blue-50 to-slate-100 text-slate-400">
          <Headphones className="h-10 w-10" aria-hidden="true" />
          {label && (
            <span className="line-clamp-2 px-4 text-center text-xs font-medium text-slate-400">
              {label}
            </span>
          )}
        </div>
      )}
    </div>
  );
}