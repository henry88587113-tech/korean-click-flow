import React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { PRACTICE_DIFFICULTIES } from "@/lib/practiceConfig";
import PracticeStepHeader from "@/components/practice/PracticeStepHeader";

/**
 * 난이도 선택 섹션. 한 번에 하나만 선택 가능.
 */
export default function DifficultySelectionCards({ difficulty, onSelect }) {
  return (
    <section>
      <PracticeStepHeader step={3} title="난이도 선택" />
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {PRACTICE_DIFFICULTIES.map((d) => {
          const isSelected = difficulty === d.code;
          return (
            <button
              key={d.code}
              type="button"
              onClick={() => onSelect(d.code)}
              aria-pressed={isSelected}
              aria-label={`${d.label} 선택`}
              className={cn(
                "flex flex-col rounded-2xl border-2 p-4 text-left transition min-h-[44px]",
                isSelected
                  ? "border-blue-500 bg-blue-50 ring-2 ring-blue-200"
                  : "border-slate-200 bg-white hover:border-blue-300 hover:shadow-md"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-800 md:text-base">{d.label}</h3>
                {isSelected && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-blue-700 shadow-sm">
                    <Check className="h-3 w-3" />
                    선택됨
                  </span>
                )}
              </div>
              <p className="mt-2 break-keep text-xs leading-relaxed text-slate-500">{d.description}</p>
            </button>
          );
        })}
      </div>
    </section>
  );
}