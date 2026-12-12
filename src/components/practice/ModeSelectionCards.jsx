import React from "react";
import { Layers, Repeat, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import PracticeStepHeader from "@/components/practice/PracticeStepHeader";

const MODES = [
  {
    code: "single",
    label: "단판 게임",
    description: "하나의 게임을 선택하여 10문제를 풉니다.",
    icon: Layers,
    badge: "비회원 선택 가능 · 이번 단계에서 실제 실행 가능",
  },
  {
    code: "relay",
    label: "릴레이 게임",
    description:
      "여러 게임을 선택하고 순서대로 연속해서 진행합니다. 게임별 결과와 종합 점수를 확인할 수 있습니다.",
    icon: Repeat,
    badge: "릴레이 실행 기능 준비 중",
  },
];

export default function ModeSelectionCards({ mode, onSelect }) {
  return (
    <section>
      <PracticeStepHeader step={1} title="진행 방식" />
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {MODES.map((m) => {
          const Icon = m.icon;
          const isSelected = mode === m.code;
          return (
            <button
              key={m.code}
              type="button"
              onClick={() => onSelect(m.code)}
              aria-pressed={isSelected}
              aria-label={`${m.label} 선택`}
              className={cn(
                "flex flex-col rounded-2xl border-2 p-5 text-left transition min-h-[44px] md:p-6",
                isSelected
                  ? "border-blue-500 bg-blue-50 ring-2 ring-blue-200"
                  : "border-slate-200 bg-white hover:border-blue-300 hover:shadow-md"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "flex h-9 w-9 items-center justify-center rounded-xl",
                      isSelected ? "bg-blue-600 text-white" : "bg-blue-100 text-blue-600"
                    )}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="text-base font-bold text-slate-800 md:text-lg">{m.label}</h3>
                </div>
                {isSelected && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-semibold text-blue-700 shadow-sm">
                    <Check className="h-3.5 w-3.5" />
                    선택됨
                  </span>
                )}
              </div>
              <p className="mt-3 break-keep text-sm leading-relaxed text-slate-600">{m.description}</p>
              <span className="mt-3 inline-block w-fit rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-500">
                {m.badge}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}