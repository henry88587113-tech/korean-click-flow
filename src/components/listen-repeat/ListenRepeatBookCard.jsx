import React from "react";
import { Link } from "react-router-dom";
import { Layers } from "lucide-react";
import BookCoverImage from "@/components/listen-repeat/BookCoverImage";

// 🎧 공식 듣고 따라 말하기 교재 카드 — TextbookCard의 카드 구조를 재사용한다.
// 표지는 연결 교재 표지(textbook_cover_url) → 책 thumbnail_url(Webzine 대표 이미지
// 캐시) 순으로 표시하며, 둘 다 없거나 이미지 로드 실패 시에만 기본 placeholder 카드로 표시한다.
export default function ListenRepeatBookCard({ book }) {
  const href = `/listen-repeat-books/${book.id}`;
  const stepCount = Number(book.step_count || 0);

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm transition hover:shadow-md">
      <Link to={href} className="block" aria-label={`${book.title} 학습 시작`}>
        <BookCoverImage
          book={book}
          title={book.title}
          boxClass="aspect-[3/4] w-full overflow-hidden bg-slate-100"
        />
      </Link>

      <div className="flex flex-1 flex-col gap-2 p-4 text-start">
        {book.textbook_title && (
          <p className="break-keep text-xs font-medium text-slate-400">{book.textbook_title}</p>
        )}
        <h3 className="break-keep text-base font-bold text-slate-800">{book.title}</h3>

        <div className="flex flex-wrap gap-1.5">
          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
            🎧 듣고 따라 말하기
          </span>
          <span className="flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
            <Layers className="h-3 w-3" aria-hidden="true" />
            {stepCount}단계
          </span>
        </div>

        {book.description && (
          <p className="break-keep line-clamp-2 text-xs leading-relaxed text-slate-500">
            {book.description}
          </p>
        )}

        <Link to={href} className="mt-auto pt-2">
          <span className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400">
            학습 시작
          </span>
        </Link>
      </div>
    </div>
  );
}