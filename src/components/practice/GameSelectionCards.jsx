import React from "react";
import { Check, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { PRACTICE_GAMES } from "@/lib/practiceConfig";
import PracticeStepHeader from "@/components/practice/PracticeStepHeader";

/**
 * 게임 선택 섹션.
 * 단판 모드에서는 정확히 하나만 선택 가능.
 * 릴레이 모드에서는 카드가 표시되지만 선택·실행이 비활성화됨.
 */
export default function GameSelectionCards({ selectedGame, mode, onSelect }) {
  const isRelay = mode === "relay";

  return (
    <section>
      <PracticeStepHeader step={2} title="게임 선택" />
      {isRelay && (
        <p className="mt-3 break-keep rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-700">
          릴레이 자동 진행 기능을 연결하고 있습니다. 단판 게임은 지금 이용할 수 있습니다.
        </p>
      )}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {PRACTICE_GAMES.filter((g) => !g.hidden).map((game) => {
          const isSelected = !isRelay && selectedGame === game.code;
          const isAvailable = game.available && !isRelay;
          return (
            <button
              key={game.code}
              type="button"
              onClick={() => isAvailable && onSelect(game)}
              disabled={!isAvailable}
              aria-pressed={isSelected}
              aria-label={`${game.label} ${game.available ? "선택" : "준비 중"}`}
              className={cn(
                "flex flex-col rounded-2xl border-2 p-4 text-left transition min-h-[44px]",
                isSelected
                  ? "border-blue-500 bg-blue-50 ring-2 ring-blue-200"
                  : isAvailable
                  ? "border-slate-200 bg-white hover:border-blue-300 hover:shadow-md cursor-pointer"
                  : "border-slate-100 bg-slate-50 opacity-70 cursor-not-allowed"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-800 md:text-base">{game.label}</h3>
                {isSelected ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-blue-700 shadow-sm">
                    <Check className="h-3 w-3" />
                    선택됨
                  </span>
                ) : !game.available ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-medium text-slate-500">
                    <Lock className="h-3 w-3" />
                    준비 중
                  </span>
                ) : isRelay ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-medium text-slate-500">
                    준비 중
                  </span>
                ) : null}
              </div>
              <p className="mt-2 break-keep text-xs leading-relaxed text-slate-500">{game.description}</p>
            </button>
          );
        })}
      </div>
    </section>
  );
}