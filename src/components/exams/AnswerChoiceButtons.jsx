import React from "react";

export const CHOICE_MARKS = [
  { value: 1, mark: "①" },
  { value: 2, mark: "②" },
  { value: 3, mark: "③" },
  { value: 4, mark: "④" },
];

// 4지선다 답안 선택 버튼(①②③④) — 정식 시험 답안지와 무료 체험이 함께 사용한다.
export default function AnswerChoiceButtons({
  selected = 0,
  onSelect,
  disabled = false,
  size = "md",
  columns = 2,
  className = "",
}) {
  const height = size === "sm" ? "h-11 text-xl" : "h-14 text-2xl";
  const columnClass = columns === 4 ? "grid-cols-4" : "grid-cols-2";
  return (
    <div className={`grid ${columnClass} gap-2.5 ${className}`}>
      {CHOICE_MARKS.map((choice) => {
        const active = Number(selected) === choice.value;
        return (
          <button
            key={choice.value}
            type="button"
            onClick={() => onSelect?.(choice.value)}
            disabled={disabled}
            aria-pressed={active}
            aria-label={`${choice.value}번 선택`}
            className={`flex ${height} items-center justify-center rounded-xl border font-bold transition disabled:cursor-not-allowed disabled:opacity-70 ${
              active
                ? "border-blue-600 bg-blue-600 text-white shadow-sm"
                : "border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/40"
            }`}
          >
            {choice.mark}
          </button>
        );
      })}
    </div>
  );
}