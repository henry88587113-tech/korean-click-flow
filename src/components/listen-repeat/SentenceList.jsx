import React from "react";
import { Headphones, Play } from "lucide-react";

// F-1 문장 카드 목록. 각 문장 오른쪽에 ▶ 듣기, 전체 재생 중 현재 문장을 강조한다.
// translations: sentences와 같은 인덱스의 번역(선택). 없으면 원문만 표시한다.
export default function SentenceList({ sentences, translations, activeIndex, onPlayOne, disabled }) {
  if (!Array.isArray(sentences) || sentences.length === 0) return null;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="mb-3 flex items-center gap-2">
        <Headphones className="h-4 w-4 text-blue-600" aria-hidden="true" />
        <h2 className="text-base font-bold text-slate-800">문장 듣기</h2>
        <span className="text-sm text-slate-400">{sentences.length}개 문장</span>
      </div>
      <ol className="flex flex-col gap-2">
        {sentences.map((sentence, index) => {
          const isActive = index === activeIndex;
          const translation = (translations && translations[index]) || "";
          return (
            <li
              key={index}
              className={
                "flex items-start justify-between gap-3 rounded-xl border p-3 transition-colors " +
                (isActive
                  ? "border-blue-400 bg-blue-50"
                  : "border-slate-100 bg-slate-50")
              }
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span
                    className={
                      "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold " +
                      (isActive ? "bg-blue-500 text-white" : "bg-slate-200 text-slate-500")
                    }
                  >
                    {index + 1}
                  </span>
                  {isActive && (
                    <span className="text-xs font-semibold text-blue-600">🎧 지금 듣는 문장</span>
                  )}
                </div>
                <p className="mt-1.5 break-words text-sm leading-relaxed text-slate-800">
                  {sentence}
                </p>
                {translation && (
                  <p className="mt-0.5 break-words text-xs leading-relaxed text-slate-500">
                    {translation}
                  </p>
                )}
              </div>
              <button
                type="button"
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-blue-200 bg-white px-3.5 text-sm font-semibold text-blue-600 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                onClick={() => onPlayOne(index)}
                disabled={disabled}
                aria-label={`${index + 1}번 문장 듣기`}
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                듣기
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}