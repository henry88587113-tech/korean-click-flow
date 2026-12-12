import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { effectiveOwnerId } from "@/lib/ownerId";
import SiteHeader from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from "@/components/ui/collapsible";
import {
  ArrowLeft,
  Loader2,
  AlertCircle,
  FileSearch,
  ListChecks,
  CheckCircle2,
  XCircle,
  Info,
  ChevronDown,
} from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

const WRONG_ANSWER_CAP = 30;

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function formatDurationMs(ms) {
  const s = Math.max(0, Math.floor(Number(ms || 0) / 1000));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

// result_summary: 문자열이면 JSON.parse, 객체면 그대로, 실패 시 null
function parseResultSummary(raw) {
  if (!raw) return null;
  if (typeof raw === "object") return raw;
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * 릴레이 학습 이력 오답보기.
 * - LearningSession.result_summary(wrong_answers, game_results) 기반.
 * - 일반 학생: 본인 기록만 (created_by_id === auth.me().id).
 * - 관리자: targetUserId 지정 시 해당 학생 기록만, 미지정 시 관리자 권한으로 조회.
 * - embedded=true면 관리자 Dialog 내부용(헤더·뒤로가기 없음).
 */
export default function RelayAnswerReview({ learningSessionId, targetUserId, embedded = false }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const GAME_LABELS = {
    typing: t("p2.relay.gameLabel.typing"),
    fill_blank: t("p2.relay.gameLabel.fill_blank"),
    sentence_order: t("p2.relay.gameLabel.sentence_order"),
    tikitaka: t("p2.relay.gameLabel.tikitaka"),
    listening: t("p2.relay.gameLabel.listening"),
    listening_dictation: t("p2.relay.gameLabel.listening_dictation"),
    verb_typing: t("p2.relay.gameLabel.verb_typing"),
    wrong_sentence: t("p2.relay.gameLabel.wrong_sentence"),
  };
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [summary, setSummary] = useState(null);
  const [parseError, setParseError] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        setParseError(false);
        const me = await base44.auth.me();
        let record = null;
        try {
          record = await base44.entities.LearningSession.get(learningSessionId);
        } catch {
          record = null;
        }
        if (!mounted) return;
        if (!record) {
          setError(t("p2.review.relayNotFound"));
          setLoading(false);
          return;
        }
        if (record.session_mode !== "relay") {
          setError(t("p2.review.notRelay"));
          setLoading(false);
          return;
        }
        const isOwner = effectiveOwnerId(record) === me.id;
        const isAdmin = me.role === "admin";
        if (!isOwner && !isAdmin) {
          setError(t("p2.review.noPermission"));
          setLoading(false);
          return;
        }
        if (targetUserId && effectiveOwnerId(record) !== targetUserId) {
          setError(t("p2.review.notTargetUser"));
          setLoading(false);
          return;
        }
        const parsed = parseResultSummary(record.result_summary);
        if (parsed === null && record.result_summary) setParseError(true);
        setSummary(parsed || {});
        setLoading(false);
      } catch {
        if (!mounted) return;
        setError(t("p2.review.loadError"));
        setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [learningSessionId, targetUserId]);

  const gameResults = Array.isArray(summary?.game_results) ? summary.game_results : [];
  const wrongAnswers = Array.isArray(summary?.wrong_answers) ? summary.wrong_answers : [];

  // 오답을 relay_game_index(없으면 game_type) 기준으로 그룹화
  const grouped = useMemo(() => {
    const map = new Map();
    for (const ans of wrongAnswers) {
      const key =
        typeof ans.relay_game_index === "number" && ans.relay_game_index >= 0
          ? ans.relay_game_index
          : ans.game_type || "unknown";
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(ans);
    }
    return [...map.entries()].sort((a, b) => {
      const ai = typeof a[0] === "number" ? a[0] : 99;
      const bi = typeof b[0] === "number" ? b[0] : 99;
      return ai - bi;
    });
  }, [wrongAnswers]);

  const handleBack = () => navigate("/my-learning", { replace: true });

  const body = (
    <>
      <Card className="border-blue-100">
        <CardContent className="p-5">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            <SummaryItem label={t("p2.review.selectedGames")} value={`${num(summary?.game_count)}${t("p2.common.unitCount")}`} />
            <SummaryItem label={t("p2.review.totalQuestions")} value={`${num(summary?.total_question_count)}${t("p2.common.unitCount")}`} />
            <SummaryItem label={t("p2.review.scoreMax")} value={`${num(summary?.total_score)} / ${num(summary?.max_score)}${t("p2.game.scoreUnit")}`} accent="amber" />
            <SummaryItem label={t("p2.review.correctShort")} value={`${num(summary?.correct_count)}${t("p2.common.unitCount")}`} accent="emerald" />
            <SummaryItem label={t("p2.review.wrongShort")} value={`${num(summary?.incorrect_count)}${t("p2.common.unitCount")}`} accent="red" />
            <SummaryItem label={t("p2.review.accuracy")} value={`${num(summary?.accuracy)}%`} accent="blue" />
            <SummaryItem label={t("p2.review.duration")} value={formatDurationMs(summary?.total_elapsed_ms)} />
          </div>
        </CardContent>
      </Card>

      {parseError && (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-700 break-keep">
          {t("p2.review.partialLoadFail")}
        </div>
      )}

      {gameResults.length > 0 && (
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-700">
            <ListChecks className="h-4 w-4" />{t("p2.review.byGame")}
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {gameResults.map((gr, i) => (
              <span key={i} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 break-keep">
                {t("p2.review.gameResultFmt", { i: i + 1, game: GAME_LABELS[gr.game_type] || gr.game_type, correct: num(gr.correct_count), score: num(gr.score), max: num(gr.max_score) })}
              </span>
            ))}
          </div>
        </div>
      )}

      {wrongAnswers.length >= WRONG_ANSWER_CAP && (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-xs font-medium text-blue-700 break-keep">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          {t("p2.review.wrongCap")}
        </div>
      )}

      <div className="mt-6 space-y-3">
        {wrongAnswers.length === 0 ? (
          <div className="rounded-2xl border-2 border-emerald-100 bg-emerald-50 p-8 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
            <p className="mt-3 text-base font-bold text-emerald-700">{t("p2.review.noWrong")}</p>
          </div>
        ) : (
          grouped.map(([key, list]) => {
            const gameType = typeof key === "number" ? list[0]?.game_type || "" : key;
            const label = GAME_LABELS[gameType] || gameType || t("p2.review.gameTypeFallback");
            const idx = typeof key === "number" ? key : -1;
            return (
              <Collapsible key={String(key)} defaultOpen className="group rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex items-center justify-between gap-2 p-4">
                  <CollapsibleTrigger asChild>
                    <button type="button" className="flex flex-1 items-center gap-2 text-left focus-visible:outline-none">
                      <ChevronDown className="h-4 w-4 text-slate-500 transition-transform group-data-[state=closed]:-rotate-90" />
                      <h3 className="text-sm font-bold text-slate-800 md:text-base">
                        {idx >= 0 ? `${idx + 1}. ` : ""}
                        {label}
                      </h3>
                    </button>
                  </CollapsibleTrigger>
                  <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-600">{t("p2.run.wrongLabel")} {list.length}</span>
                </div>
                <CollapsibleContent>
                  <div className="space-y-3 border-t border-slate-100 px-4 pb-4 pt-3">
                    {list.map((ans, ai) => (
                      <WrongAnswerCard key={ai} ans={ans} index={ai} />
                    ))}
                  </div>
                </CollapsibleContent>
              </Collapsible>
            );
          })
        )}
      </div>
    </>
  );

  if (loading) {
    return (
      <div className={embedded ? "flex items-center justify-center py-16" : "min-h-screen overflow-x-hidden bg-slate-50"}>
        {!embedded && <SiteHeader />}
        <div className="mx-auto flex max-w-3xl items-center justify-center px-4 py-20">
          <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={embedded ? "" : "min-h-screen overflow-x-hidden bg-slate-50"}>
        {!embedded && <SiteHeader />}
        <div className="mx-auto max-w-2xl px-4 py-12">
          <div className="rounded-2xl border-2 border-red-100 bg-red-50 p-6 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-red-400" />
            <p className="mt-3 text-sm font-medium text-red-600 break-keep">{error}</p>
          </div>
          {!embedded && (
            <div className="mt-6 flex justify-center">
              <Button onClick={handleBack} variant="outline" className="h-11 rounded-xl px-6">
                <ArrowLeft className="mr-2 h-4 w-4" />
                {t("p2.review.toMyLearning")}
              </Button>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (embedded) {
    return <div className="space-y-4">{body}</div>;
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <SiteHeader />
      <div className="mx-auto max-w-3xl px-4 py-10 md:py-14">
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-100">
            <FileSearch className="h-7 w-7 text-blue-600" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-800 md:text-3xl">{t("p2.review.relayTitle")}</h1>
        </div>
        <div className="mt-6 space-y-4">{body}</div>
        <div className="mt-8 flex justify-center">
          <Button onClick={handleBack} variant="outline" className="h-11 rounded-xl px-6">
            <ArrowLeft className="mr-2 h-4 w-4" />
            {t("p2.review.toMyLearning")}
          </Button>
        </div>
      </div>
    </div>
  );
}

function SummaryItem({ label, value, accent }) {
  const accentClass =
    accent === "emerald"
      ? "text-emerald-700"
      : accent === "red"
      ? "text-red-700"
      : accent === "blue"
      ? "text-blue-700"
      : accent === "amber"
      ? "text-amber-700"
      : "text-slate-800";
  return (
    <div>
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1 text-lg font-bold ${accentClass}`}>{value}</p>
    </div>
  );
}

function WrongAnswerCard({ ans, index }) {
  const { t } = useI18n();
  return (
    <div className="rounded-xl border-2 border-red-200 bg-red-50 p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-500">{t("p2.review.questionPrefix", { n: num(ans.question_index) || index + 1 })}</span>
        <span className="flex items-center gap-1 text-xs font-bold text-red-600">
          <XCircle className="h-4 w-4" />{t("p2.review.wrongShort")}
        </span>
      </div>
      {ans.prompt && <p className="mt-2 break-keep text-sm font-semibold text-slate-800">{t("p2.review.questionLabel2")} {ans.prompt}</p>}
      <div className="mt-2 space-y-1 text-sm">
        <p className="text-slate-600">{t("p2.review.myAnswer")} <span className="font-semibold text-slate-800">{ans.user_answer || t("p2.review.emptyAnswer")}</span></p>
        <p className="text-slate-600">{t("p2.relay.correctAnswerLabel")} <span className="font-semibold text-emerald-700">{ans.correct_answer || ""}</span></p>
      </div>
      {ans.translation && <p className="mt-1 text-xs text-slate-500 break-keep">{t("p2.review.meaningLabel")} {ans.translation}</p>}
      {ans.pronunciation && <p className="mt-1 text-xs text-slate-500 break-keep">{t("p2.review.pronunciationLabel")} {ans.pronunciation}</p>}
      {ans.corrected_sentence && <p className="mt-1 text-xs text-slate-500 break-keep">{t("p2.review.correctedSentenceLabel")} {ans.corrected_sentence}</p>}
      {ans.explanation && <p className="mt-2 break-keep text-xs text-slate-600"><span className="font-bold">{t("p2.review.explanationPrefix")}</span>{ans.explanation}</p>}
    </div>
  );
}