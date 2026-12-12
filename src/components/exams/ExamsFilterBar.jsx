import React from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { DIFFICULTY_FILTER_OPTIONS } from "@/components/exams/examDifficulty";

// 한국어 시험 목록 상단의 검색 + 난이도 필터.
// 검색어(시험명·회차)와 난이도는 동시에 적용되며, 현재 표시 개수를 함께 보여 준다.
export default function ExamsFilterBar({
  query,
  onQueryChange,
  level,
  onLevelChange,
  shown,
  total,
}) {
  return (
    <div className="mb-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="시험명 또는 회차 검색 (예: 3탄)"
          aria-label="시험 검색"
          className="h-11 rounded-xl pl-9 pr-10 text-sm"
        />
        {query ? (
          <button
            type="button"
            onClick={() => onQueryChange("")}
            aria-label="검색어 지우기"
            className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {DIFFICULTY_FILTER_OPTIONS.map((option) => {
          const active = level === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onLevelChange(option.value)}
              aria-pressed={active}
              className={cn(
                "h-9 rounded-full border px-4 text-sm font-semibold transition-colors",
                active
                  ? "border-blue-600 bg-blue-600 text-white shadow-sm"
                  : "border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-600"
              )}
            >
              {option.label}
            </button>
          );
        })}
        <span className="ml-auto text-xs font-semibold text-slate-500">
          검색 결과 {shown}개{shown !== total ? ` / 전체 ${total}개` : ""}
        </span>
      </div>
    </div>
  );
}