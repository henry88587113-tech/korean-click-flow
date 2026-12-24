import React from "react";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 🏛️ OMR 답안지 — 현재 교시 문제 번호 격자
 *   · 푼 문제(파랑) / 안 푼 문제(흰색) / 지금 보는 문제(노란 테두리)
 *   · 번호를 누르면 그 문항으로 즉시 이동.
 */
export default function TopikMockOmr({ exam, sectionIndex, answers = {}, currentIndex = 0, onJump }) {
  const { t } = useI18n();
  const sec = exam?.sections?.[sectionIndex];
  const qs = sec?.questions || [];
  const isAnswered = (q) => {
    const v = answers[q.id];
    if (q.kind === "writing") return !!String(v || "").trim();
    if (q.kind === "order") return Array.isArray(v) && v.length > 0;
    return v !== undefined && v !== null && String(v) !== "";
  };
  const doneCount = qs.filter(isAnswered).length;

  return (
    <div data-testid="topik-omr" data-section={sec?.id || ""} className="rounded-2xl border-2 border-indigo-200 bg-white p-3 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-black text-slate-800">🟦 {t("p17.topikMock.omrTitle")}</h3>
        <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-black text-indigo-700" data-testid="topik-omr-count">
          {doneCount}/{qs.length}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3 text-[10.5px] font-black text-slate-500">
        <span className="inline-flex items-center gap-1"><span className="inline-block h-3 w-3 rounded bg-indigo-600" /> {t("p17.topikMock.omrDone")}</span>
        <span className="inline-flex items-center gap-1"><span className="inline-block h-3 w-3 rounded border-2 border-slate-300 bg-white" /> {t("p17.topikMock.omrTodo")}</span>
        <span data-testid="topik-omr-points-hint" className="inline-flex items-center gap-1">🏷️ {t("p17.topikMock.omrPointsHint")}</span>
      </div>
      <div className="mt-2 grid grid-cols-6 gap-1.5 sm:grid-cols-6 md:grid-cols-5">
        {qs.map((q, i) => {
          const done = isAnswered(q);
          const cur = i === currentIndex;
          return (
            <button
              key={q.id}
              type="button"
              data-testid="topik-omr-cell"
              data-number={i + 1}
              data-answered={done ? "1" : "0"}
              data-current={cur ? "1" : "0"}
              data-points={q.points}
              onClick={() => onJump && onJump(i)}
              aria-label={`${i + 1}`}
              aria-current={cur ? "true" : undefined}
              className={`flex h-12 flex-col items-center justify-center gap-0.5 rounded-lg text-[13px] font-black leading-none transition ${
                done
                  ? "bg-indigo-600 text-white shadow-sm hover:bg-indigo-700"
                  : "border-2 border-slate-200 bg-white text-slate-600 hover:border-indigo-400"
              } ${cur ? "ring-2 ring-amber-400 ring-offset-1" : ""}`}
            >
              <span>{i + 1}</span>
              <span data-testid="topik-omr-points" className={`text-[9px] font-bold ${done ? "text-indigo-100" : "text-slate-400"}`}>
                {t("p17.topikMock.pointsShort", { n: q.points })}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
