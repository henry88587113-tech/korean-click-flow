import React from "react";
import { Headphones, Play, Plus, Trash2 } from "lucide-react";

// 🎧 공식 다중 페이지 playlist 문장 목록.
// 페이지명은 구분 표시용일 뿐 TTS로 절대 읽지 않는다(문장 텍스트만 재생).
// 문장 수정/삭제/추가는 현재 학습 세션에만 임시 적용되며 공식 DB 원본은 갱신하지 않는다.
export default function OfficialPlaylistGroupedList({
  pages,
  activeIndex,
  onPlayOne,
  onEditSentence,
  onRemoveSentence,
  onAddSentence,
  disabled,
  // 일반교재 전용: 이 Set에 속한 페이지(1~2페이지)의 듣기 버튼은 회색 비활성.
  blockedPageNumbers = null,
}) {
  if (!Array.isArray(pages) || pages.length === 0) return null;
  const offsets = [];
  let acc = 0;
  for (const page of pages) {
    offsets.push(acc);
    acc += (page.sentences || []).length;
  }
  const total = acc;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="mb-3 flex items-center gap-2">
        <Headphones className="h-4 w-4 text-blue-600" aria-hidden="true" />
        <h2 className="text-base font-bold text-slate-800">문장 듣기</h2>
        <span className="text-sm text-slate-400">{total}개 문장</span>
      </div>
      {pages.map((page, gi) => (
        <section key={gi} className="mt-4 first:mt-0">
          <p className="border-b border-slate-200 pb-1.5 text-xs font-bold tracking-wide text-blue-600">
            {page.label}
          </p>
          <ol className="mt-2 flex flex-col gap-2">
            {(page.sentences || []).map((sentence, si) => {
              const flatIndex = offsets[gi] + si;
              const isActive = flatIndex === activeIndex;
              // 번역은 원문 아래 작은 회색 글씨로만 표시한다(없으면 원문만).
              const translation = (page.translations && page.translations[si]) || "";
              const isBlockedPage = Boolean(
                blockedPageNumbers && blockedPageNumbers.has(Number(page.stepNumber) || 0)
              );
              return (
                <li
                  key={si}
                  className={
                    "flex items-center gap-2 rounded-xl border p-2.5 transition-colors " +
                    (isActive ? "border-blue-400 bg-blue-50" : "border-slate-100 bg-slate-50")
                  }
                >
                  <span
                    className={
                      "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold " +
                      (isActive ? "bg-blue-500 text-white" : "bg-slate-200 text-slate-500")
                    }
                  >
                    {flatIndex + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <input
                      value={sentence}
                      onChange={(e) => onEditSentence(gi, si, e.target.value)}
                      className="w-full rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-sm text-slate-800 focus:border-blue-300 focus:bg-white focus:outline-none"
                      aria-label={`${page.label} 문장 ${si + 1}`}
                    />
                    {translation && (
                      <p className="px-1.5 break-words text-xs leading-relaxed text-slate-500">
                        {translation}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    className={
                      "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 " +
                      (isBlockedPage
                        ? "cursor-not-allowed border-slate-100 bg-slate-100 text-slate-300"
                        : "border-blue-200 bg-white text-blue-600 hover:bg-blue-50")
                    }
                    onClick={() => onPlayOne(flatIndex)}
                    disabled={disabled || isBlockedPage}
                    aria-label={`${page.label} ${si + 1}번 문장 듣기`}
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    듣기
                  </button>
                  <button
                    type="button"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-red-200 bg-white text-red-500 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
                    onClick={() => onRemoveSentence(gi, si)}
                    aria-label={`${page.label} ${si + 1}번 문장 삭제`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ol>
          <button
            type="button"
            className="mt-2 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-blue-300 hover:text-blue-600"
            onClick={() => onAddSentence(gi)}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {page.label} 문장 추가
          </button>
        </section>
      ))}
    </div>
  );
}