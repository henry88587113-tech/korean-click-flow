import React from "react";
import { PRE_ASSESSMENT_QUESTIONS, preAnswerLabel } from "@/lib/levelTestPreAssessment";

/**
 * 사전 학습 경험 확인(자기평가) 응답 요약.
 * 마이페이지·관리자 회원 상세에서 같은 표기를 쓰기 위한 공용 표시 컴포넌트.
 * 최초 응답과 달라진 항목이 있으면 '최초 → 최근'으로 함께 보여 준다.
 */
export default function PreAssessmentAnswerRows({ preAssessment }) {
  const latest = preAssessment?.latest;
  if (!latest) return null;

  return (
    <div className="space-y-1.5">
      {PRE_ASSESSMENT_QUESTIONS.map((q) => (
        <div key={q.key} className="flex items-start justify-between gap-3 text-xs">
          <span className="shrink-0 text-slate-500">{q.short}</span>
          <span className="text-right font-semibold text-slate-700">
            {preAnswerLabel(q.key, latest[q.key])}
          </span>
        </div>
      ))}

      {preAssessment.changed ? (
        <div className="mt-2 space-y-1 border-t border-slate-100 pt-2">
          {preAssessment.changes.map((c) => (
            <p key={c.key} className="text-[11px] text-slate-500">
              {c.short}: {c.from} → <span className="font-semibold text-slate-700">{c.to}</span>
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}