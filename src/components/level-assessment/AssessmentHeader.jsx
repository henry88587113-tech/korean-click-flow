import React from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LEVEL_DETAIL_MAP } from "@/lib/levelAssessmentConfig";

/**
 * 레벨테스트 공통 상단 UI.
 * 현재 확인 단계, 문제 진행 상태, 나가기 버튼.
 */
export default function AssessmentHeader({
  currentProbeLevelCode,
  currentQuestionIndex,
  totalQuestionsInStage,
  totalAnsweredCount,
  totalQuestionCount,
  onExit,
}) {
  const probeLabel = currentProbeLevelCode
    ? (LEVEL_DETAIL_MAP[currentProbeLevelCode]?.label || currentProbeLevelCode)
    : "—";

  return (
    <div className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-3xl flex-col gap-2 px-4 py-3">
        {/* 상단: 단계 + 나가기 */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
              현재 단계: {probeLabel}
            </span>
          </div>
          <Button
            onClick={onExit}
            variant="outline"
            size="sm"
            className="h-9 rounded-lg border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <X className="mr-1 h-4 w-4" />
            나가기
          </Button>
        </div>

        {/* 진행 상태 바 */}
        <div className="flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-blue-500 transition-all"
              style={{
                width: totalQuestionCount > 0
                  ? `${Math.min(100, (totalAnsweredCount / totalQuestionCount) * 100)}%`
                  : "0%",
              }}
            />
          </div>
          <span className="shrink-0 text-xs font-medium text-slate-500">
            {totalAnsweredCount} / {totalQuestionCount || "?"}
          </span>
        </div>

        {/* 단계 내 문제 진행 */}
        {totalQuestionsInStage > 0 && (
          <p className="text-xs text-slate-400">
            이 단계 문제: {(currentQuestionIndex ?? 0) + 1} / {totalQuestionsInStage}
          </p>
        )}
      </div>
    </div>
  );
}