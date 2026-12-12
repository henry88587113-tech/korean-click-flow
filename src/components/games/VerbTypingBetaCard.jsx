import React from "react";
import { Link } from "react-router-dom";
import { Clock, ArrowRight, Keyboard, FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/I18nContext";

export default function VerbTypingBetaCard() {
  const { t } = useI18n();
  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600"><Keyboard className="h-6 w-6" /></span>
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-700"><FlaskConical className="h-3 w-3" /> {t("p2.game.betaTag")}</span>
      </div>
      <h3 className="mt-4 text-lg font-bold text-slate-800">{t("p2.game.nameVerbTyping")}</h3>
      <p className="mt-2 flex-1 break-keep text-sm leading-relaxed text-slate-600">{t("p2.game.verbTypingDesc")}</p>
      <dl className="mt-4 space-y-1.5 text-xs text-slate-500">
        <div className="flex items-center gap-1.5"><span className="font-semibold text-slate-600">{t("p2.game.recommendedLevel")}</span><span>{t("p2.game.lvBeginner")}</span></div>
        <div className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" /><span className="font-semibold text-slate-600">{t("p2.game.estimatedTime")}</span><span>{t("p2.game.about3Min")}</span></div>
        <div className="flex items-center gap-1.5"><span className="font-semibold text-slate-600">{t("p2.game.questionCountLabel")}</span><span>10{t("common.unitQuestion")}</span></div>
      </dl>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">{t("p2.game.tagVocab")}</span>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">{t("p2.game.tagGrammar")}</span>
      </div>
      <Link to="/games/start/verb_typing" aria-label={`${t("p2.game.nameVerbTyping")} ${t("p2.common.start")}`}>
        <Button className="mt-5 w-full bg-blue-600 hover:bg-blue-700">{t("p2.common.start")} <ArrowRight className="ml-2 h-4 w-4" /></Button>
      </Link>
    </div>
  );
}