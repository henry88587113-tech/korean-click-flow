import React from "react";
import { Button } from "@/components/ui/button";
import { CheckCircle2, ChevronLeft, ChevronRight, Loader2, Send, TriangleAlert } from "lucide-react";
import AnswerChoiceButtons from "@/components/exams/AnswerChoiceButtons";

// 모바일 응시 화면 하단 고정 답안 바.
// 문제지를 보면서 현재 문항 번호와 ①②③④를 같은 화면에서 바로 선택한다(탭 왕복 없음).
// - 선택 → 기존 저장 로직으로 저장 → 성공 시 다음 문항으로 자동 이동(ExamRunner가 처리).
// - 저장 실패 시 재시도 버튼을 제공하고, 문항 자동 이동은 일어나지 않는다.
// - '시험 제출하기'는 평소에는 작게, 모든 문항 응답 시에만 눈에 띄게 표시한다.
// - 좌우 화살표로 이전·다음 문항 이동(답 수정)이 가능하다.
export default function ExamMobileAnswerBar({
  total,
  current,
  answers,
  selected,
  onSelect,
  onPrev,
  onNext,
  onRetry,
  saveState,
  onSubmit,
  submitting,
  disabled,
  allAnswered,
}) {
  const answeredCount = Object.keys(answers).length;
  const unanswered = Math.max(0, total - answeredCount);
  const isLast = current >= total;
  const progress = total ? (answeredCount / total) * 100 : 0;

  return (
    <div
      data-testid="exam-mobile-answer-bar"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 shadow-[0_-8px_24px_rgba(15,23,42,0.10)] backdrop-blur lg:hidden"
    >
      <div className="h-1 bg-slate-100">
        <div
          className="h-full bg-blue-500 transition-all"
          style={{ width: `${progress}%` }}
          aria-hidden="true"
        />
      </div>

      <div className="px-3 pb-[calc(10px+env(safe-area-inset-bottom))] pt-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1">
            <button
              type="button"
              onClick={onPrev}
              disabled={disabled || current <= 1}
              aria-label="이전 문항"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <p
              data-testid="exam-mobile-current-number"
              className="whitespace-nowrap text-sm font-bold text-slate-800"
            >
              {current}번
              <span className="ml-1 text-xs font-medium text-slate-400">/ {total}</span>
            </p>
            <button
              type="button"
              onClick={onNext}
              disabled={disabled || current >= total}
              aria-label="다음 문항"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            {isLast ? (
              <span className="ml-0.5 shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-600">
                마지막 문항
              </span>
            ) : null}
          </div>

          <div className="shrink-0" aria-live="polite">
            {saveState === "saving" ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                저장 중
              </span>
            ) : saveState === "error" ? (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-bold text-red-600"
              >
                <TriangleAlert className="h-3.5 w-3.5" />
                저장 실패 · 재시도
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                저장됨
              </span>
            )}
          </div>
        </div>

        <AnswerChoiceButtons
          selected={selected}
          onSelect={onSelect}
          disabled={disabled}
          size="sm"
          columns={4}
          className="mt-2"
        />

        <div className="mt-2">
          {allAnswered ? (
            <Button
              type="button"
              onClick={onSubmit}
              disabled={submitting}
              className="h-11 w-full rounded-xl bg-blue-600 text-sm font-bold text-white shadow-sm hover:bg-blue-700"
            >
              <Send className="mr-1.5 h-4 w-4" />
              시험 제출하기
            </Button>
          ) : (
            <button
              type="button"
              onClick={onSubmit}
              disabled={submitting}
              className="flex h-9 w-full items-center justify-center gap-1 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-700 disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              시험 제출하기 · 미응답 {unanswered}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}