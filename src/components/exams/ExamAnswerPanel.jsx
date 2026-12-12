import React from "react";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, Send } from "lucide-react";
import AnswerChoiceButtons, { CHOICE_MARKS } from "@/components/exams/AnswerChoiceButtons";

// 응시 화면 오른쪽(PC) / 답안지 탭(모바일) 답안 패널.
// ①②③④ 선택, 이전·다음 문항 이동, 문항 번호 빠른 이동, 미응답 표시를 제공한다.
export default function ExamAnswerPanel({
  total,
  current,
  answers,
  onSelect,
  onMove,
  onJump,
  onSubmit,
  submitting,
  saveState,
}) {
  const answeredCount = Object.keys(answers).length;
  const unansweredCount = Math.max(0, total - answeredCount);
  const selected = answers[current] || 0;

  return (
    // 모바일에서는 하단 고정 답안 바가 화면 아래를 차지하므로 패널 높이를 줄여 제출 버튼이 가려지지 않게 한다.
    <div className="flex max-h-[calc(100vh-330px)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white lg:max-h-[calc(100vh-150px)]">
      <div className="border-b border-slate-100 px-4 py-3">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-slate-500">답안지</p>
          <p className="text-xs font-semibold text-slate-500">
            응답 {answeredCount} / {total}
          </p>
        </div>
        <div className="mt-2 flex items-end justify-between">
          <p className="text-sm font-bold text-slate-800">
            {current}번 문항
            <span className="ml-2 text-xs font-medium text-slate-400">{current} / {total}</span>
          </p>
          <span className="text-xs text-slate-400">
            {selected ? `선택 ${CHOICE_MARKS.find((c) => c.value === selected)?.mark}` : "미응답"}
          </span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-blue-500 transition-all"
            style={{ width: `${total ? (answeredCount / total) * 100 : 0}%` }}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4">
        <AnswerChoiceButtons selected={selected} onSelect={onSelect} />

        <div className="mt-4 flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onMove(-1)}
            disabled={current <= 1}
            className="h-11 flex-1 rounded-xl border-slate-200"
          >
            <ChevronLeft className="mr-1 h-4 w-4" />
            이전
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => onMove(1)}
            disabled={current >= total}
            className="h-11 flex-1 rounded-xl border-slate-200"
          >
            다음
            <ChevronRight className="ml-1 h-4 w-4" />
          </Button>
        </div>

        <div className="mt-5">
          <p className="text-xs font-semibold text-slate-500">문항 번호</p>
          <div className="mt-2 grid grid-cols-6 gap-1.5 sm:grid-cols-8 lg:grid-cols-6">
            {Array.from({ length: total }, (_, i) => i + 1).map((number) => {
              const isAnswered = Boolean(answers[number]);
              const isCurrent = number === current;
              return (
                <button
                  key={number}
                  type="button"
                  onClick={() => onJump(number)}
                  aria-label={`${number}번 문항으로 이동`}
                  aria-current={isCurrent}
                  className={`flex h-9 items-center justify-center rounded-lg border text-xs font-semibold transition ${
                    isCurrent
                      ? "border-blue-600 bg-white text-blue-700 ring-2 ring-blue-200"
                      : isAnswered
                        ? "border-blue-500 bg-blue-500 text-white"
                        : "border-slate-200 bg-white text-slate-400"
                  }`}
                >
                  {number}
                </button>
              );
            })}
          </div>
          <p className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" /> 응답
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm border border-slate-300 bg-white" /> 미응답
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm border border-blue-600 bg-white ring-2 ring-blue-200" /> 현재
            </span>
          </p>
        </div>
      </div>

      <div className="border-t border-slate-100 px-4 py-3">
        <p className="mb-2 text-[11px] text-slate-400">
          {saveState === "saving"
            ? "답안 저장 중…"
            : saveState === "error"
              ? "답안 저장에 실패했습니다. 다시 선택해 주세요."
              : "선택한 답안은 서버에 자동 저장됩니다."}
        </p>
        <Button
          type="button"
          onClick={onSubmit}
          disabled={submitting}
          className="h-12 w-full rounded-xl bg-blue-600 text-base font-bold text-white hover:bg-blue-700"
        >
          <Send className="mr-1.5 h-4 w-4" />
          시험 제출하기
          {unansweredCount > 0 ? (
            <span className="ml-1.5 rounded-full bg-white/20 px-2 py-0.5 text-xs">
              미응답 {unansweredCount}
            </span>
          ) : null}
        </Button>
      </div>
    </div>
  );
}