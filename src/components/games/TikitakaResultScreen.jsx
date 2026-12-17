import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CheckCircle2, XCircle, ListChecks, RotateCcw, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import WrongAnswerPractice from "@/components/games/WrongAnswerPractice";
import { useI18n } from "@/i18n/I18nContext";
import { WrongNotebookRecorder } from "@/components/games/WrongAnswerNotebook";
import ResultCelebration from "@/components/games/ResultCelebration";

function formatElapsed(seconds, t) {
  const s = Math.max(0, Number(seconds) || 0);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}${t("p2.common.unitMinutes")} ${r}${t("p2.common.unitSeconds")}`;
}

export default function TikitakaResultScreen({ records, score, correctCount, wrongCount, totalQuestions, elapsedSeconds, averageResponseSeconds, saveState, onRetry, backTo = "/games/tikitaka" }) {
  const { t } = useI18n();
  const [viewMode, setViewMode] = React.useState("wrong");
  const wrongAnswers = useMemo(() => records.filter((r) => !r.isCorrect), [records]);
  const displayAnswers = viewMode === "wrong" ? wrongAnswers : [...records].sort((a, b) => a.questionIndex - b.questionIndex);
  const accuracy = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <WrongNotebookRecorder records={records} gameType="tikitaka" />
      <div className="mx-auto max-w-2xl px-4 py-8 md:py-12">
        <div className="rounded-2xl border-2 border-blue-100 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-100"><Trophy className="h-7 w-7 text-blue-600" /></div>
          <h1 className="mt-4 text-2xl font-bold text-slate-800">{t("p2.game.nameTikitaka")} {t("p2.game.resultSuffix")}</h1>
          <p className="mt-1 text-4xl font-extrabold text-blue-700" dir="ltr">{score}{t("p2.game.scoreUnit")}</p>
          <ResultCelebration gameKey="tikitaka" accuracy={accuracy} score={score} />
          {saveState === "saving" && <p className="mt-2 text-xs text-slate-400">{t("p2.result.savingHistory")}</p>}
          {saveState === "saved" && <p className="mt-2 text-xs text-emerald-600">{t("p2.result.savedHistory")}</p>}
          {saveState === "error" && <p className="mt-2 text-xs text-red-500">{t("p2.result.saveFailHistory")}</p>}
          {saveState === "idle" && <p className="mt-2 text-xs text-slate-400">{t("p2.game.guestNotSaved")}</p>}
          <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-5">
            <SummaryItem label={t("p2.result.correctCount")} value={`${correctCount}${t("p2.common.unitCount")}`} accent="emerald" />
            <SummaryItem label={t("p2.result.wrongCount")} value={`${wrongCount}${t("p2.common.unitCount")}`} accent="red" />
            <SummaryItem label={t("p2.result.accuracy")} value={`${accuracy}%`} accent="blue" />
            <SummaryItem label={t("p2.result.elapsedLabel")} value={formatElapsed(elapsedSeconds, t)} />
            <SummaryItem label={t("p2.result.avgTimeLabel")} value={`${averageResponseSeconds}${t("p2.common.unitSeconds")}`} />
          </div>
        </div>
        <div className="mt-6 flex justify-center gap-2">
          <Button onClick={() => setViewMode("wrong")} variant={viewMode === "wrong" ? "default" : "outline"} className="h-11 rounded-xl px-4 text-sm"><XCircle className="mr-2 h-4 w-4" />{t("p2.result.viewWrongOnly")}</Button>
          <Button onClick={() => setViewMode("all")} variant={viewMode === "all" ? "default" : "outline"} className="h-11 rounded-xl px-4 text-sm"><ListChecks className="mr-2 h-4 w-4" />{t("p2.result.viewAllAnswers")}</Button>
        </div>
        <div className="mt-6 space-y-3">
          {viewMode === "wrong" && wrongAnswers.length === 0 ? (
            <div className="rounded-2xl border-2 border-emerald-100 bg-emerald-50 p-8 text-center"><CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" /><p className="mt-3 text-base font-bold text-emerald-700">{t("p2.result.noWrong")}</p></div>
          ) : displayAnswers.length === 0 ? (
            <div className="rounded-2xl border-2 border-slate-100 bg-white p-8 text-center"><p className="text-sm text-slate-500">{t("p2.result.noAnswers")}</p></div>
          ) : displayAnswers.map((record) => <ReviewCard key={record.questionIndex} record={record} t={t} />)}
        </div>
        <div className="mt-8 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <WrongAnswerPractice records={records} />
          <Button onClick={onRetry} className="h-11 rounded-xl bg-blue-600 hover:bg-blue-700 px-6"><RotateCcw className="mr-2 h-4 w-4" />{t("game.retry")}</Button>
          <Link to={backTo}><Button variant="outline" className="h-11 rounded-xl px-6"><ArrowLeft className="mr-2 h-4 w-4" />{t("p2.game.backToGames")}</Button></Link>
        </div>
      </div>
    </div>
  );
}

function SummaryItem({ label, value, accent = "slate" }) {
  const accentClass = accent === "emerald" ? "text-emerald-700" : accent === "red" ? "text-red-700" : accent === "blue" ? "text-blue-700" : "text-slate-800";
  return (<div className="rounded-xl bg-slate-50 px-3 py-2"><p className="text-xs font-medium text-slate-500">{label}</p><p className={`mt-1 text-lg font-bold ${accentClass}`} dir="ltr">{value}</p></div>);
}

function ReviewCard({ record, t }) {
  return (
    <div className={`rounded-xl border-2 p-4 ${record.isCorrect ? "border-emerald-100 bg-emerald-50" : "border-red-100 bg-red-50"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-bold text-slate-700">{t("p2.result.questionNumber", { n: record.questionIndex + 1 })}</span>
        <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${record.isCorrect ? "bg-emerald-200 text-emerald-700" : "bg-red-200 text-red-700"}`}>{record.isCorrect ? t("game.correct") : t("game.wrong")}</span>
      </div>
      <p className="mt-2 break-keep text-sm font-medium text-slate-800" dir="auto">{record.prompt}</p>
      <div className="mt-2 rounded-lg bg-white px-3 py-2"><p className="text-xs font-medium text-slate-500">{t("p2.result.myChoice")}</p><p className="mt-1 break-keep text-sm text-slate-800" dir="auto">{record.userAnswer || t("p2.result.noSelection")}</p></div>
      <div className="mt-2 rounded-lg bg-emerald-50 px-3 py-2"><p className="text-xs font-medium text-emerald-700">{t("p2.result.correctAnswer")}</p><p className="mt-1 break-keep text-sm font-medium text-emerald-800" dir="auto">{record.correctAnswer}</p></div>
      {record.meaning && <p className="mt-2 break-keep text-xs text-slate-500" dir="auto">{t("p2.result.meaningLabel")}: {record.meaning}</p>}
      {record.hint && <p className="mt-1 break-keep text-xs text-slate-500">{t("p2.result.hintLabel")}: {record.hint}</p>}
    </div>
  );
}