import React from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft, Check, X, AlertTriangle, Timer, Flame, Gauge,
  RotateCcw, HelpCircle, WifiOff, Clock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/I18nContext";
import ResultCelebration from "@/components/games/ResultCelebration";

export default function WordRushResultScreen({ result, onRetry, onExit }) {
  const { t } = useI18n();
  const internalAccepted = asArray(result?.accepted_words);
  const dictionaryAccepted = asArray(result?.theme_accepted_words);
  const accepted = uniqueWords([...internalAccepted, ...dictionaryAccepted]);
  const themeRejected = asArray(result?.theme_rejected_words);
  const themeUncertain = asArray(result?.theme_uncertain_words);
  const notFound = asArray(result?.dictionary_not_found_words);
  const duplicates = asArray(result?.duplicate_words);
  const rejected = asArray(result?.rejected_words);
  const checkFailed = asArray(result?.check_failed_words);
  const unresolved = asArray(result?.unresolved_words);

  const officialCount = Number(result?.official_count ?? accepted.length);
  const totalInput = Number(result?.total_input_count ?? 0);
  const accuracy = Number(result?.accuracy ?? 0);
  const bestCombo = Number(result?.max_combo ?? 0);
  const avgResponseMs = Number(result?.average_response_time_ms ?? 0);

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <div className="mx-auto max-w-3xl px-4 py-8 md:py-12">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-slate-800">{t("p2.game.nameWordRush")} {t("p2.game.resultSuffix")}</h1>
          <Button variant="outline" className="rounded-xl" onClick={onExit}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            {t("common.exit")}
          </Button>
        </div>

        <div className="mt-6 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-6 text-center">
          <p className="text-sm font-semibold text-emerald-700">{t("p2.result.finalScore")}</p>
          <p className="mt-1 text-4xl font-black text-emerald-700" dir="ltr">{officialCount}{t("common.unitWord")}</p>
          <ResultCelebration gameKey="word_rush" accuracy={accuracy} score={officialCount} />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat icon={Check} label={t("p2.wordRush.statAccepted")} value={`${officialCount}${t("common.unitWord")}`} color="emerald" />
          <Stat icon={Timer} label={t("p2.wordRush.statTotalInput")} value={`${totalInput}${t("common.unitWord")}`} color="slate" />
          <Stat icon={Flame} label={t("p2.wordRush.statBestCombo")} value={`${bestCombo}`} color="orange" />
          <Stat icon={Gauge} label={t("p2.wordRush.statAccuracy")} value={`${accuracy}%`} color="blue" />

          {themeRejected.length > 0 && <Stat icon={X} label={t("p2.wordRush.statOtherTheme")} value={`${themeRejected.length}${t("common.unitWord")}`} color="slate" />}
          {notFound.length > 0 && <Stat icon={X} label={t("p2.wordRush.statNotFound")} value={`${notFound.length}${t("common.unitWord")}`} color="red" />}
          {duplicates.length > 0 && <Stat icon={AlertTriangle} label={t("p2.wordRush.statDuplicate")} value={`${duplicates.length}${t("common.unitWord")}`} color="amber" />}
          {rejected.length > 0 && <Stat icon={X} label={t("p2.wordRush.statInputError")} value={`${rejected.length}${t("common.unitWord")}`} color="red" />}
          {themeUncertain.length > 0 && <Stat icon={HelpCircle} label={t("p2.wordRush.statNeedCheck")} value={`${themeUncertain.length}${t("common.unitWord")}`} color="blue" />}
          {checkFailed.length > 0 && <Stat icon={WifiOff} label={t("p2.wordRush.statCheckFail")} value={`${checkFailed.length}${t("common.unitWord")}`} color="slate" />}
          {unresolved.length > 0 && <Stat icon={Clock} label={t("p2.wordRush.statChecking")} value={`${unresolved.length}${t("common.unitWord")}`} color="blue" />}
        </div>

        <p className="mt-3 text-xs text-slate-500">
          {t("p2.wordRush.avgResponseNote", { sec: (avgResponseMs / 1000).toFixed(2) })}
        </p>

        {accepted.length > 0 && <WordList title={t("p2.wordRush.listAccepted")} words={accepted} tone="emerald" t={t} />}
        {themeRejected.length > 0 && <WordList title={t("p2.wordRush.listOtherTheme")} words={themeRejected} tone="slate" t={t} />}
        {notFound.length > 0 && <WordList title={t("p2.wordRush.listNotFound")} words={notFound} tone="red" t={t} />}
        {duplicates.length > 0 && <WordList title={t("p2.wordRush.listDuplicate")} words={duplicates} tone="amber" t={t} />}
        {rejected.length > 0 && <WordList title={t("p2.wordRush.listInputError")} words={rejected} tone="red" t={t} />}
        {themeUncertain.length > 0 && <WordList title={t("p2.wordRush.listNeedCheck")} words={themeUncertain} tone="blue" t={t} />}
        {checkFailed.length > 0 && <WordList title={t("p2.wordRush.listCheckFail")} words={checkFailed} tone="slate" t={t} />}
        {unresolved.length > 0 && <WordList title={t("p2.wordRush.listChecking")} words={unresolved} tone="blue" t={t} />}

        <div className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-center text-sm font-medium text-amber-700">
          {t("p2.wordRush.testVersionNote")}
        </div>

        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button className="rounded-xl bg-blue-600 hover:bg-blue-700" onClick={onRetry}>
            <RotateCcw className="mr-2 h-4 w-4" />
            {t("game.retry")}
          </Button>
          <Link to="/games">
            <Button variant="outline" className="rounded-xl">
              <ArrowLeft className="mr-2 h-4 w-4" />
              {t("p2.result.backToGameList")}
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}

function asArray(value) { return Array.isArray(value) ? value : []; }
function wordOf(value) { return typeof value === "string" ? value : String(value?.original_word ?? value?.normalized_word ?? ""); }
function uniqueWords(values) {
  const seen = new Set(); const output = [];
  for (const value of values) {
    const key = wordOf(value).normalize("NFKC").replace(/\s+/g, "");
    if (!key || seen.has(key)) continue;
    seen.add(key); output.push(value);
  }
  return output;
}

function Stat({ icon: Icon, label, value, color }) {
  const map = {
    emerald: "text-emerald-600 bg-emerald-50", red: "text-red-600 bg-red-50",
    amber: "text-amber-600 bg-amber-50", slate: "text-slate-600 bg-slate-100",
    blue: "text-blue-600 bg-blue-50", orange: "text-orange-600 bg-orange-50",
  };
  const cls = map[color] || map.slate;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-sm">
      <span className={`mx-auto flex h-10 w-10 items-center justify-center rounded-xl ${cls}`}><Icon className="h-5 w-5" /></span>
      <p className="mt-2 text-lg font-bold text-slate-800" dir="ltr">{value}</p>
      <p className="text-xs text-slate-500">{label}</p>
    </div>
  );
}

function WordList({ title, words, tone, t }) {
  const toneClass = {
    emerald: "border-emerald-100 bg-emerald-50/50", red: "border-red-100 bg-red-50/50",
    amber: "border-amber-100 bg-amber-50/50", slate: "border-slate-200 bg-slate-50/60", blue: "border-blue-100 bg-blue-50/50",
  }[tone];
  const chipClass = {
    emerald: "bg-emerald-100 text-emerald-700", red: "bg-red-100 text-red-700",
    amber: "bg-amber-100 text-amber-700", slate: "bg-slate-200 text-slate-600", blue: "bg-blue-100 text-blue-700",
  }[tone];
  return (
    <div className={`mt-6 rounded-2xl border p-4 ${toneClass}`}>
      <h3 className="text-sm font-bold text-slate-800">
        {title} <span className="font-normal text-slate-500">({words.length}{t("p2.common.unitCount")})</span>
      </h3>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {words.map((word, index) => (
          <span key={`${wordOf(word)}-${index}`} dir="auto" className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${chipClass}`}>
            {wordOf(word)}
          </span>
        ))}
      </div>
    </div>
  );
}