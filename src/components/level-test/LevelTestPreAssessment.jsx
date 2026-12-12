import React, { useState } from "react";
import { ClipboardCheck, PencilLine, Loader2, Check } from "lucide-react";
import {
  PRE_ASSESSMENT_QUESTIONS,
  EMPTY_PRE_ANSWERS,
  isPreAnswersComplete,
  needsHangulGuide,
} from "@/lib/levelTestPreAssessment";
import { savePreAssessment } from "@/services/levelTestPreAssessmentService";
import PreAssessmentAnswerRows from "@/components/level-test/PreAssessmentAnswerRows";

function pickAnswers(answers) {
  return {
    hangul: answers?.hangul || "",
    reading: answers?.reading || "",
    vocabulary: answers?.vocabulary || "",
    study: answers?.study || "",
  };
}

function fmtDate(value) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * 레벨테스트 시작 전 사전 학습 경험 확인(4문항).
 * - 아직 응답이 없으면 질문지를 보여 주고, 응답이 있으면 요약 + '답변 수정'을 제공한다(응답 재사용).
 * - 저장은 서버 함수(saveLevelTestPreAssessment)만 수행하며, 결과 판단(진행/안내 팝업)은 부모 화면이 담당한다.
 * - 저장된 값은 자기평가이며 시험 점수·자동 채점·레벨 판정에 사용하지 않는다.
 */
export default function LevelTestPreAssessment({
  preAssessment,
  hangulTextbookPath = "/textbooks",
  onSaved,
}) {
  const [editing, setEditing] = useState(!preAssessment?.answered);
  const [answers, setAnswers] = useState(pickAnswers(preAssessment?.latest || EMPTY_PRE_ANSWERS));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  const complete = isPreAnswersComplete(answers);

  async function handleSave() {
    if (!complete || saving) return;
    setSaving(true);
    setError(false);
    try {
      const next = await savePreAssessment(answers);
      setEditing(false);
      onSaved?.(next);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  // ── 응답 완료: 요약 + 답변 수정
  if (preAssessment?.answered && !editing) {
    return (
      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-800">
            <ClipboardCheck className="h-4 w-4 text-blue-600" /> 사전 학습 경험 확인
          </h2>
          <button
            type="button"
            onClick={() => {
              setAnswers(pickAnswers(preAssessment.latest));
              setEditing(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
          >
            <PencilLine className="h-3.5 w-3.5" /> 답변 수정
          </button>
        </div>

        <div className="mt-3">
          <PreAssessmentAnswerRows preAssessment={preAssessment} />
        </div>

        <p className="mt-3 text-xs text-slate-400">
          응답 {fmtDate(preAssessment.answeredAt)} · 응시 전 자기평가이며 실제 시험 점수와 별개입니다.
        </p>

        {needsHangulGuide(preAssessment.latest) ? (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3">
            <p className="text-xs font-semibold text-amber-800">
              한글을 모르거나 읽기 어렵다고 답하셨습니다. 말문클릭은 말하기 훈련 중심이라
              레벨테스트 전에 한글 자음·모음과 기초 읽기를 먼저 공부하시길 권장합니다.
            </p>
            <a
              href={hangulTextbookPath}
              className="mt-1.5 inline-flex items-center gap-1 text-xs font-bold text-amber-900 underline"
            >
              한글 교재로 먼저 공부하기 →
            </a>
          </div>
        ) : null}
      </div>
    );
  }

  // ── 질문지
  return (
    <div className="mt-6 rounded-2xl border border-blue-200 bg-white p-5">
      <h2 className="flex items-center gap-2 text-sm font-bold text-slate-800">
        <ClipboardCheck className="h-4 w-4 text-blue-600" /> 레벨테스트 전 사전 확인
      </h2>
      <p className="mt-1 break-keep text-xs text-slate-500">
        4문항 · 레벨테스트는 기본적인 한글 읽기가 가능한 학습자를 대상으로 합니다. 응답은 자기평가로만
        저장되며 시험 점수에는 영향을 주지 않습니다.
      </p>

      {PRE_ASSESSMENT_QUESTIONS.map((q, idx) => (
        <fieldset key={q.key} className="mt-4">
          <legend className="text-sm font-semibold text-slate-800">
            {idx + 1}. {q.title}
          </legend>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {q.options.map((option) => {
              const active = answers[q.key] === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setAnswers((prev) => ({ ...prev, [q.key]: option.value }))}
                  aria-pressed={active}
                  className={
                    active
                      ? "rounded-xl border border-blue-500 bg-blue-50 px-3.5 py-2.5 text-left text-xs font-bold text-blue-700"
                      : "rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs font-semibold text-slate-600 hover:border-blue-200 hover:bg-slate-50"
                  }
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}

      {error ? (
        <p className="mt-3 text-xs font-semibold text-red-600">
          답변을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.
        </p>
      ) : null}

      <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={handleSave}
          disabled={!complete || saving}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          저장하고 계속하기
        </button>
        {preAssessment?.answered ? (
          <button
            type="button"
            onClick={() => {
              setAnswers(pickAnswers(preAssessment.latest));
              setError(false);
              setEditing(false);
            }}
            className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            취소
          </button>
        ) : null}
      </div>
    </div>
  );
}