import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { X, ListChecks, CheckCircle2, XCircle, LogIn } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

export default function GuestAnswerReviewModal({ open, onClose, answerRecords }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [viewMode, setViewMode] = useState("wrong");

  if (!open) return null;

  const records = answerRecords || [];
  const wrongAnswers = records.filter((r) => !r.isCorrect);
  const displayAnswers = viewMode === "wrong" ? wrongAnswers : [...records].sort((a, b) => a.questionIndex - b.questionIndex);

  const ERROR_TYPE_LABELS = {
    none: t("p2.review.errorNone"), empty: t("p2.review.errorEmpty"), spacing: t("p2.review.errorSpacing"),
    missing_character: t("p2.review.errorMissing"), extra_character: t("p2.review.errorExtra"),
    typo_or_order: t("p2.review.errorTypo"), timeout: t("p2.review.errorTimeout"),
  };

  const handleLogin = () => { onClose(); navigate("/login"); };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between">
          <h2 className="pr-8 text-lg font-bold text-slate-800">{t("p2.result.viewWrong")}</h2>
          <button onClick={onClose} aria-label={t("common.close")} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"><X className="h-5 w-5" /></button>
        </div>
        <p className="mt-2 text-sm text-slate-500">{t("p2.review.guestReviewDesc")}</p>
        <div className="mt-4 flex justify-center gap-2">
          <Button onClick={() => setViewMode("wrong")} variant={viewMode === "wrong" ? "default" : "outline"} className="h-11 rounded-xl px-4 text-sm"><XCircle className="mr-2 h-4 w-4" />{t("p2.result.viewWrongOnly")}</Button>
          <Button onClick={() => setViewMode("all")} variant={viewMode === "all" ? "default" : "outline"} className="h-11 rounded-xl px-4 text-sm"><ListChecks className="mr-2 h-4 w-4" />{t("p2.result.viewAllAnswers")}</Button>
        </div>
        <div className="mt-4 space-y-3">
          {viewMode === "wrong" && wrongAnswers.length === 0 ? (
            <div className="rounded-xl border-2 border-emerald-100 bg-emerald-50 p-6 text-center"><CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" /><p className="mt-2 text-sm font-bold text-emerald-700">{t("p2.result.noWrong")}</p></div>
          ) : displayAnswers.length === 0 ? (
            <div className="rounded-xl border-2 border-slate-100 bg-slate-50 p-6 text-center"><p className="text-sm text-slate-500">{t("p2.result.noAnswers")}</p></div>
          ) : (
            displayAnswers.map((r, idx) => {
              const errorLabel = ERROR_TYPE_LABELS[r.errorType] ?? t("p2.review.errorOther");
              return (
                <div key={idx} className={`rounded-xl border-2 p-3 ${r.isCorrect ? "border-emerald-100 bg-emerald-50" : "border-red-100 bg-red-50"}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-700">{t("p2.result.questionNumber", { n: r.questionIndex + 1 })}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${r.isCorrect ? "bg-emerald-200 text-emerald-700" : "bg-red-200 text-red-700"}`}>{r.isCorrect ? t("game.correct") : t("game.wrong")}</span>
                    {!r.isCorrect && <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-600">{errorLabel}</span>}
                  </div>
                  <p className="mt-1 break-keep text-sm text-slate-600" dir="auto">{t("p2.review.questionLabel")}: {r.prompt}</p>
                  <p className="mt-1 break-keep text-sm text-slate-600" dir="auto">{t("p2.result.myAnswer")}: {r.userAnswer || t("p2.review.errorEmpty")}</p>
                  <p className="mt-1 break-keep text-sm font-medium text-slate-700" dir="auto">{t("p2.result.correctAnswer")}: {r.correctAnswer}</p>
                  {r.errorDetail && <p className="mt-1 break-keep text-xs text-slate-500">{t("p2.review.explanationLabel")}: {r.errorDetail}</p>}
                </div>
              );
            })
          )}
        </div>
        <div className="mt-5 flex flex-col gap-2">
          <Button onClick={handleLogin} className="h-11 w-full rounded-xl bg-blue-600 text-white hover:bg-blue-700"><LogIn className="mr-2 h-4 w-4" />{t("p2.review.loginToSave")}</Button>
          <Button onClick={onClose} variant="ghost" className="h-11 w-full rounded-xl text-slate-500 hover:bg-slate-100">{t("common.close")}</Button>
        </div>
      </div>
    </div>
  );
}