import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { normalizeGameScore } from "@/lib/gameRulesConfig";
import SiteHeader from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  ArrowLeft,
  Loader2,
  AlertCircle,
  FileSearch,
  ListChecks,
  CheckCircle2,
  XCircle,
  Clock,
} from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import WordMatchPairReview, {
  buildWordMatchPairRowsFromGameAnswer,
} from "@/components/games/WordMatchPairReview";

function formatDateTime(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "-";
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${yyyy}.${mm}.${dd} ${hh}:${mi}`;
}

export default function GameAnswerReview({ clientSessionId, embedded = false }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const DIFFICULTY_LABELS = {
    beginner: t("p2.game.lvBeginner"),
    intermediate: t("p2.game.lvIntermediate"),
    advanced: t("p2.game.lvAdvanced"),
    // 중·고급 통합 난이도(문장 변신 등) — 기존에는 raw enum 값이 그대로 노출되었다.
    intermediate_advanced: "중·고급",
  };
  const GAME_TYPE_LABELS = {
    typing: t("p2.review.gameTypeLabel.typing"),
    fill_blank: t("p2.review.gameTypeLabel.fill_blank"),
    sentence_order: t("p2.review.gameTypeLabel.sentence_order"),
    card_flip: t("p2.review.gameTypeLabel.card_flip"),
    spelling: t("p2.review.gameTypeLabel.spelling"),
    image_click: t("p2.review.gameTypeLabel.image_click"),
    verb_typing: t("p2.review.gameTypeLabel.verb_typing"),
    tikitaka: t("p2.review.gameTypeLabel.tikitaka"),
    word_rush: t("p2.review.gameTypeLabel.word_rush"),
    listening: t("p2.review.gameTypeLabel.listening"),
    wrong_sentence: t("p2.review.gameTypeLabel.wrong_sentence"),
    listening_dictation: t("p2.review.gameTypeLabel.listening_dictation"),
    // 문장 변신 — 신규 게임 공식 명칭(오답노트·복습 화면 표시용)
    sentence_transform: "문장 변신",
    // 단어 매칭 — 오답노트·복습 화면 표시용
    word_match: "단어 매칭",
    // 📝 TOPIK I·II 실전 게임 — 오답노트·복습 화면 표시용
    topik_exam: "TOPIK 실전",
  };
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [session, setSession] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [viewMode, setViewMode] = useState("wrong");

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const sessions = await base44.entities.GameSession.filter(
          { client_session_id: clientSessionId },
          "-created_date",
          5
        );
        if (!mounted) return;
        if (!sessions || sessions.length === 0) {
          setError(t("p2.review.notFound"));
          setLoading(false);
          return;
        }
        const found = sessions[0];
        setSession(found);
        const ans = await base44.entities.GameAnswer.filter(
          { session_id: found.id },
          "question_index",
          50
        );
        if (!mounted) return;
        setAnswers(ans || []);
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
  }, [clientSessionId]);

  const wrongAnswers = answers.filter((a) => !a.is_correct);
  const displayAnswers =
    viewMode === "wrong" ? wrongAnswers : [...answers].sort((a, b) => a.question_index - b.question_index);

  const handleBack = () => {
    navigate("/my-learning", { replace: true });
  };

  if (loading) {
    return (
      <div className={embedded ? "" : "min-h-screen overflow-x-hidden bg-slate-50"}>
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
            <p className="mt-3 text-sm font-medium text-red-600">{error}</p>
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

  const difficultyLabel = DIFFICULTY_LABELS[session?.difficulty] ?? session?.difficulty ?? "-";
  const gameTypeLabel = GAME_TYPE_LABELS[session?.game_types?.[0]] ?? t("p2.review.gameTypeFallback");

  return (
    <div className={embedded ? "" : "min-h-screen overflow-x-hidden bg-slate-50"}>
      {!embedded && <SiteHeader />}
      <div className="mx-auto max-w-3xl px-4 py-10 md:py-14">
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-100">
            <FileSearch className="h-7 w-7 text-blue-600" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-800 md:text-3xl">{t("p2.review.title")}</h1>
        </div>

        <Card className="mt-6 border-blue-100">
          <CardContent className="p-5">
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
              <SummaryItem label={t("p2.review.gameName")} value={gameTypeLabel} />
              <SummaryItem label={t("p2.review.difficulty")} value={difficultyLabel} />
              <SummaryItem label={t("p2.review.totalScore")} value={`${normalizeGameScore(session?.raw_score ?? 0, undefined, session?.total_questions)}${t("p2.game.scoreUnit")}`} />
              <SummaryItem label={t("p2.review.correctCount")} value={`${session?.correct_count ?? 0}${t("p2.common.unitCount")}`} accent="emerald" />
              <SummaryItem label={t("p2.review.wrongCount")} value={`${session?.wrong_count ?? 0}${t("p2.common.unitCount")}`} accent="red" />
              <SummaryItem label={t("p2.review.accuracy")} value={`${session?.accuracy_percent ?? 0}%`} accent="blue" />
            </div>
            <div className="mt-4 flex items-center gap-2 rounded-xl bg-slate-50 px-4 py-3">
              <Clock className="h-4 w-4 shrink-0 text-slate-400" />
              <span className="text-sm text-slate-600">{t("p2.review.endedAt")}</span>
              <span className="ml-auto break-keep text-right text-sm font-medium text-slate-700">
                {formatDateTime(session?.ended_at)}
              </span>
            </div>
          </CardContent>
        </Card>

        <div className="mt-6 flex justify-center gap-2">
          <Button
            onClick={() => setViewMode("wrong")}
            variant={viewMode === "wrong" ? "default" : "outline"}
            className="h-11 rounded-xl px-4 text-sm"
          >
            <XCircle className="mr-2 h-4 w-4" />
            {t("p2.review.wrongOnly")}
          </Button>
          <Button
            onClick={() => setViewMode("all")}
            variant={viewMode === "all" ? "default" : "outline"}
            className="h-11 rounded-xl px-4 text-sm"
          >
            <ListChecks className="mr-2 h-4 w-4" />
            {t("p2.review.allAnswers")}
          </Button>
        </div>

        <div className="mt-6 space-y-3">
          {viewMode === "wrong" && wrongAnswers.length === 0 ? (
            <div className="rounded-2xl border-2 border-emerald-100 bg-emerald-50 p-8 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
              <p className="mt-3 text-base font-bold text-emerald-700">
                {t("p2.review.noWrongAll")}
              </p>
            </div>
          ) : displayAnswers.length === 0 ? (
            <div className="rounded-2xl border-2 border-slate-100 bg-slate-50 p-8 text-center">
              <p className="text-sm text-slate-500">{t("p2.review.noAnswers")}</p>
            </div>
          ) : (
            displayAnswers.map((answer, idx) => (
              <AnswerCard key={answer.id ?? idx} answer={answer} />
            ))
          )}
        </div>

        {!embedded && (
          <div className="mt-8 flex justify-center">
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

function SummaryItem({ label, value, accent = undefined }) {
  const accentClass =
    accent === "emerald"
      ? "text-emerald-700"
      : accent === "red"
      ? "text-red-700"
      : accent === "blue"
      ? "text-blue-700"
      : "text-slate-800";
  return (
    <div>
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1 text-lg font-bold ${accentClass}`}>{value}</p>
    </div>
  );
}

function AnswerCard({ answer }) {
  const { t } = useI18n();
  const ERROR_TYPE_LABELS = {
    none: t("p2.review.errorType.none"),
    empty: t("p2.review.errorType.empty"),
    timeout: t("p2.review.errorType.timeout"),
    typo: t("p2.review.errorType.typo"),
    missing_character: t("p2.review.errorType.missing_character"),
    extra_character: t("p2.review.errorType.extra_character"),
    spacing: t("p2.review.errorType.spacing"),
    punctuation: t("p2.review.errorType.punctuation"),
    word_order: t("p2.review.errorType.word_order"),
    grammar: t("p2.review.errorType.grammar"),
    wrong_choice: t("p2.review.errorType.wrong_choice"),
    wrong_image: t("p2.review.errorType.wrong_image"),
    wrong_listening: t("p2.review.errorType.wrong_listening"),
    other: t("p2.review.errorType.other"),
  };
  const errorLabel = ERROR_TYPE_LABELS[answer.error_type] ?? t("p2.review.errorType.other");
  // 단어 매칭: user_answer는 {pairs, mistakes, pairs_text} JSON — 학생 화면에는 읽을 수 있는 연결 요약만 표시한다.
  const wordMatchPairs = (() => {
    if (String(answer.game_type || "") !== "word_match") return null;
    try {
      const parsed = JSON.parse(answer.user_answer || "");
      const texts = Array.isArray(parsed?.pairs_text) ? parsed.pairs_text : [];
      return texts
        .map((pair) => (Array.isArray(pair) && pair.length >= 2 ? `${pair[0]} ↔ ${pair[1]}` : ""))
        .filter(Boolean);
    } catch {
      return null;
    }
  })();
  return (
    <div
      className={`rounded-xl border-2 p-4 ${
        answer.is_correct ? "border-emerald-100 bg-emerald-50" : "border-red-100 bg-red-50"
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-bold text-slate-700">{t("p2.review.questionPrefix", { n: answer.question_index })}</span>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-bold ${
            answer.is_correct ? "bg-emerald-200 text-emerald-700" : "bg-red-200 text-red-700"
          }`}
        >
          {answer.is_correct ? t("p2.review.correctShort") : t("p2.review.wrongShort")}
        </span>
        {!answer.is_correct && (
          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-600">
            {errorLabel}
          </span>
        )}
      </div>
      <p className="mt-2 break-keep text-sm text-slate-600">{t("p2.review.questionLabel2")} {answer.prompt}</p>
      {wordMatchPairs ? (
        <div className="mt-2">
          <p className="break-keep text-sm text-slate-600">
            {t("p2.review.myAnswer")}{" "}
            {wordMatchPairs.length > 0 ? wordMatchPairs.join(" · ") : t("p2.review.noInput")}
          </p>
          <div className="mt-1 rounded-lg bg-white px-2.5 py-2">
            <p className="text-[11px] font-bold text-slate-400">pair별 결과</p>
            <WordMatchPairReview rows={buildWordMatchPairRowsFromGameAnswer(answer)} className="mt-1" />
          </div>
        </div>
      ) : (
        <p className="mt-1 break-keep text-sm text-slate-600">
          {t("p2.review.myAnswer")} {answer.user_answer || t("p2.review.noInput")}
        </p>
      )}
      <p className="mt-1 break-keep text-sm font-medium text-slate-700">
        {t("p2.review.correctAnswerPrefix")} {answer.correct_answer}
      </p>
      {answer.explanation && (
        <p className="mt-2 break-keep text-xs text-slate-500">{t("p2.review.explanationPrefix")} {answer.explanation}</p>
      )}
    </div>
  );
}