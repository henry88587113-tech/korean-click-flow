import React, { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import { CHOICE_MARKS } from "@/components/exams/AnswerChoiceButtons";

// 비회원 무료 체험 — 체험 세트(5문항) 응시 화면.
// 구버전(Base44) ExamTrialSet 의 문항(문제문 + 보기 4개)을 한 화면에 펼쳐 보여 주고,
// 선택한 보기 번호 5개를 submit 으로 넘긴다. 채점은 서버 함수(examTrial submit)가 한다.
export default function ExamTrialSetRunner({
  title,
  introText,
  questions = [],
  submitting = false,
  onSubmit,
  onExit,
}) {
  const total = questions.length;
  const [answers, setAnswers] = useState({});
  const answeredCount = useMemo(() => Object.keys(answers).length, [answers]);

  const handleSelect = (questionNumber, choice) => {
    if (submitting) return;
    setAnswers((prev) => ({ ...prev, [questionNumber]: choice }));
  };

  const handleSubmit = () => {
    if (submitting) return;
    const selections = Array.from({ length: total }, (_, i) => Number(answers[i + 1]) || 0);
    onSubmit?.(selections);
  };

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-2 px-4 py-3">
          <Button variant="ghost" size="sm" onClick={onExit} className="h-9 rounded-lg px-2 text-slate-500">
            나가기
          </Button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-slate-800">{title || "무료 체험"}</p>
            <p className="text-[11px] text-slate-500">{total}문항 · 회원가입 없이 1회 응시</p>
          </div>
          <Badge variant="outline" className="border-blue-200 bg-blue-50 text-blue-600">
            무료 체험 세트 · {total}문항
          </Badge>
          <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-600">
            응답 {answeredCount} / {total}
          </Badge>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-4 pb-32 pt-4">
        {introText ? (
          <p className="mb-4 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-sm text-blue-900/80">
            {introText}
          </p>
        ) : (
          <p className="mb-4 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-sm text-blue-900/80">
            무료 체험 세트 {total}문항입니다. 문제를 읽고 ①②③④ 중 정답 하나를 고른 뒤 제출해 주세요.
          </p>
        )}

        <div className="space-y-4">
          {questions.map((q) => {
            const n = Number(q.question_number || q.index);
            const selected = answers[n] || 0;
            return (
              <section key={n} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
                <div className="flex items-start gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                    {n}
                  </span>
                  <p className="whitespace-pre-line text-[15px] font-semibold leading-relaxed text-slate-800 md:text-base">
                    {q.prompt}
                  </p>
                </div>
                <div className="mt-3 grid gap-2">
                  {(q.options || []).map((opt, idx) => {
                    const choice = idx + 1;
                    const mark = CHOICE_MARKS.find((c) => c.value === choice)?.mark || String(choice);
                    const isSelected = selected === choice;
                    return (
                      <button
                        key={choice}
                        type="button"
                        onClick={() => handleSelect(n, choice)}
                        aria-pressed={isSelected}
                        className={`flex w-full items-center gap-2 rounded-xl border-2 px-3 py-2.5 text-left text-sm transition ${
                          isSelected
                            ? "border-blue-600 bg-blue-50 font-semibold text-blue-800"
                            : "border-slate-200 bg-white text-slate-700 hover:border-blue-300"
                        }`}
                      >
                        <span className="text-base">{mark}</span>
                        <span className="min-w-0 flex-1 break-keep">{opt}</span>
                        {isSelected ? <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-600" /> : null}
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>

        <p className="mt-4 text-center text-[11px] text-slate-400">
          미응답 문항은 0점 처리됩니다. 제출하면 자동 채점되며 다시 응시할 수 없습니다.
        </p>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <div className="min-w-0 flex-1 text-xs text-slate-500">
            응답 <span className="font-bold text-slate-700">{answeredCount}</span> / {total}
            {answeredCount < total ? (
              <span className="ml-1.5">· 미응답 {total - answeredCount}문항</span>
            ) : (
              <span className="ml-1.5 text-emerald-600">모두 응답했습니다</span>
            )}
          </div>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={submitting}
            className="h-12 rounded-xl bg-blue-600 px-6 text-base font-bold text-white hover:bg-blue-700"
          >
            {submitting ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Send className="mr-1.5 h-4 w-4" />
            )}
            제출하고 채점받기
          </Button>
        </div>
      </div>
    </div>
  );
}
