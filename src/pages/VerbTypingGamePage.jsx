import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import VerbTypingGameRunner from "@/components/games/VerbTypingGameRunner";
import { AlertCircle, Loader2 } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 동사 타이핑(verb_typing) 일반 사용자용 게임 페이지.
 * - difficulty prop(beginner/intermediate/advanced) 에 따라 해당 난이도 문제 로드.
 * - 백엔드가 해당 난이도의 active Batch 전체 pool 에서 매 호출마다 랜덤 10문항 반환.
 * - 새 게임 시작(첫 시작·재도전)마다 새 API 결과를 사용하도록 onNewGame 로 재요청.
 */
export default function VerbTypingGamePage({ difficulty = "beginner" }) {
  const { t } = useI18n();
  const safeDifficulty = ["beginner", "intermediate", "advanced"].includes(difficulty)
    ? difficulty
    : "beginner";
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [rawQuestions, setRawQuestions] = useState([]);

  const loadQuestions = useCallback(
    async (silent) => {
      try {
        const res = await base44.functions.invoke("getVerbTypingSampleQuestions", { difficulty: safeDifficulty });
        const data = res?.data ?? res;
        if (!data?.ok) {
          if (!silent) setLoadError(data?.error || t("p2.wrapper.verbLoadFailFallback"));
          return;
        }
        const qs = Array.isArray(data.questions)
          ? data.questions.filter((q) => q && q.correct_answer)
          : [];
        setRawQuestions(qs);
      } catch (e) {
        if (!silent) setLoadError(e?.message || t("p2.wrapper.verbLoadFailFallback"));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [t, safeDifficulty]
  );

  useEffect(() => {
    setLoading(true);
    setLoadError(null);
    let alive = true;
    (async () => {
      await loadQuestions(false);
      if (!alive) return;
    })();
    return () => {
      alive = false;
    };
  }, [loadQuestions]);

  const handleNewGame = useCallback(() => {
    loadQuestions(true);
  }, [loadQuestions]);

  const questions = useMemo(() => rawQuestions.slice(0, 10), [rawQuestions]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
      </div>
    );
  }

  if (loadError || questions.length === 0) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white px-4">
        <div className="max-w-md rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-red-500" />
          <h2 className="mt-3 text-lg font-bold text-slate-800">{t("p2.wrapper.verbLoadFailTitle")}</h2>
          <p className="mt-2 text-sm text-slate-600">
            {loadError || t("p2.wrapper.verbNotReady")}
          </p>
          <Link to="/games" className="mt-5 inline-block">
            <Button variant="outline" className="rounded-xl">{t("p2.wrapper.toGameList")}</Button>
          </Link>
        </div>
      </div>
    );
  }

  const difficultyBadge = safeDifficulty === "beginner"
    ? t("p2.wrapper.verbBadge")
    : safeDifficulty === "intermediate"
    ? t("p2.wrapper.verbBadgeIntermediate")
    : t("p2.wrapper.verbBadgeAdvanced");

  return (
    <VerbTypingGameRunner
      questions={questions}
      onNewGame={handleNewGame}
      config={{
        title: t("p2.wrapper.gameVerbTyping"),
        resultTitle: t("p2.wrapper.verbResultTitle"),
        subtitle: t("p2.wrapper.verbSubtitle"),
        backLink: "/games",
        backLabel: t("p2.wrapper.toGameList"),
        badgeText: difficultyBadge,
        difficulty: safeDifficulty,
      }}
    />
  );
}