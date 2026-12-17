import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Check, X, RotateCcw, ListChecks } from "lucide-react";
import WrongAnswerPractice from "@/components/games/WrongAnswerPractice";
import { useI18n } from "@/i18n/I18nContext";
import { WrongNotebookRecorder } from "@/components/games/WrongAnswerNotebook";
import ResultCelebration from "@/components/games/ResultCelebration";

function formatElapsed(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

export default function DictationResultScreen({ records, score, correctCount, wrongCount, totalQuestions, elapsedSeconds, averageResponseSeconds, saveState, onRetry, backTo }) {
  const { t } = useI18n();
  const [view, setView] = useState("wrong");
  const accuracy = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
  const shownRecords = useMemo(() => view === "all" ? records : records.filter((r) => !r.isCorrect), [records, view]);
  const saveLabel = saveState === "saving" ? t("p2.common.saving") : saveState === "saved" ? t("p2.result.savedHistory") : saveState === "error" ? t("common.error") : null;

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <WrongNotebookRecorder records={records} gameType="listening_dictation" />
      <div className="mx-auto max-w-2xl px-4 py-6 md:py-10">
        <div className="flex items-center justify-between gap-2">
          <Link to={backTo} className="inline-flex shrink-0 items-center text-sm text-slate-500 hover:text-slate-700"><ListChecks className="mr-1 h-4 w-4" />{t("p2.game.backToGames")}</Link>
          {saveLabel && (
            <span className={`rounded-full px-3 py-1 text-xs font-medium ${saveState === "saved" ? "bg-emerald-50 text-emerald-700" : saveState === "error" ? "bg-red-50 text-red-700" : "bg-slate-100 text-slate-600"}`}>{saveLabel}</span>
          )}
        </div>
        <div className="mt-4 rounded-2xl border-2 border-blue-100 bg-white p-6 text-center shadow-sm">
          <p className="text-sm font-medium text-slate-500">{t("p2.game.nameDictation")} {t("p2.game.resultSuffix")}</p>
          <p className="mt-1 text-5xl font-extrabold text-blue-700" dir="ltr">{score}<span className="text-2xl text-slate-400">/100{t("p2.game.scoreUnit")}</span></p>
          <ResultCelebration gameKey="listening_dictation" accuracy={accuracy} score={score} />
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <SummaryItem label={t("game.correct")} value={`${correctCount}${t("p2.common.unitCount")}`} valueClass="text-emerald-600" />
            <SummaryItem label={t("game.wrong")} value={`${wrongCount}${t("p2.common.unitCount")}`} valueClass="text-red-600" />
            <SummaryItem label={t("p2.result.accuracy")} value={`${accuracy}%`} />
            <SummaryItem label={t("p2.result.totalTime")} value={formatElapsed(elapsedSeconds)} />
          </div>
          <div className="mt-3 text-xs text-slate-500">{t("p2.result.avgTimeLabel")} {Number(averageResponseSeconds || 0).toFixed(1)}{t("p2.common.unitSeconds")}</div>
        </div>
        <div className="mt-5 flex gap-2">
          <button type="button" onClick={() => setView("wrong")} className={`flex-1 rounded-xl px-4 py-3 text-sm font-bold transition ${view === "wrong" ? "bg-blue-600 text-white" : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>{t("p2.result.viewWrongOnly")}</button>
          <button type="button" onClick={() => setView("all")} className={`flex-1 rounded-xl px-4 py-3 text-sm font-bold transition ${view === "all" ? "bg-blue-600 text-white" : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>{t("p2.result.viewAllAnswers")}</button>
        </div>
        <div className="mt-4 space-y-3">
          {shownRecords.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500">{view === "wrong" ? t("p2.result.noWrong") : t("p2.result.noAnswers")}</div>
          ) : shownRecords.map((r) => <ReviewCard key={r.questionIndex} record={r} t={t} />)}
        </div>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <WrongAnswerPractice records={records} />
          <button type="button" onClick={onRetry} className="inline-flex flex-1 items-center justify-center rounded-xl bg-blue-600 px-5 py-4 text-base font-bold text-white hover:bg-blue-700"><RotateCcw className="mr-2 h-5 w-5" />{t("game.retry")}</button>
          <Link to={backTo} className="inline-flex flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 py-4 text-base font-bold text-slate-600 hover:bg-slate-50"><ListChecks className="mr-2 h-5 w-5" />{t("p2.result.backToGameList")}</Link>
        </div>
      </div>
    </div>
  );
}

function SummaryItem({ label, value, valueClass = "text-slate-800" }) {
  return (<div className="rounded-xl bg-slate-50 px-3 py-2"><p className="text-xs text-slate-500">{label}</p><p className={`mt-0.5 text-sm font-bold ${valueClass}`} dir="ltr">{value}</p></div>);
}

function ReviewCard({ record, t }) {
  const isCorrect = !!record.isCorrect;
  return (
    <div className={`rounded-2xl border-2 p-4 ${isCorrect ? "border-emerald-100 bg-white" : "border-red-100 bg-white"}`}>
      <div className="flex items-center gap-2">
        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${isCorrect ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
          {isCorrect ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}{isCorrect ? t("game.correct") : t("game.wrong")}
        </span>
        {record.meaning && <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-medium text-blue-700" dir="auto">{record.meaning}</span>}
      </div>
      <div className="mt-3 space-y-2 text-sm">
        <div className="rounded-xl bg-slate-50 px-4 py-3"><p className="text-slate-500">{t("p2.result.myAnswer")}</p><p className="mt-1 break-keep font-semibold text-slate-800" dir="auto">{record.userAnswer || t("p2.result.noSelection")}</p></div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-800"><p className="font-bold">{t("p2.result.correctAnswer")}</p><p className="mt-1 break-keep font-semibold" dir="auto">{record.correctAnswer}</p></div>
      </div>
    </div>
  );
}