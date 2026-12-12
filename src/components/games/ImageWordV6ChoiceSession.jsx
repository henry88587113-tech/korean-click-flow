import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { base44 } from "@/api/base44Client";
import { useI18n } from "@/i18n/I18nContext";
import ImageSceneChoiceGameRunner from "@/components/games/ImageSceneChoiceGameRunner";
import ImageWordTypingErrorBoundary from "@/components/games/ImageWordTypingErrorBoundary";

/**
 * IMAGE GAME V6 — PRODUCTION 객관식 세션.
 * intermediate(텍스트 4지선다) / advanced(음성 4지선다) 공용.
 * - getV6ChoiceQuestions 로 48 pool에서 random 10 발급(중복 없이).
 * - 각 문제 내부 options(A/B/C/D) 순서는 서버 canonical 그대로, 런타임 shuffle 금지.
 * - 다시 하기 시 새 random 10 재발급.
 */
export default function ImageWordV6ChoiceSession({ difficulty }) {
  const { t } = useI18n();
  const level = difficulty === "advanced" ? "advanced" : "intermediate";
  const levelLabel = t(level === "advanced" ? "p2.game.lvAdvanced" : "p2.game.lvIntermediate");
  const gameName = t("p2.wrapper.gameImageWord");

  const [state, setState] = useState({ status: "loading", questions: [], error: null, round: 1 });
  const [runnerKey, setRunnerKey] = useState(1);

  const fetchQuestions = useCallback(async () => {
    setState((s) => ({ ...s, status: "loading", error: null }));
    try {
      const res = await base44.functions.invoke("getV6ChoiceQuestions", { difficulty: level });
      const data = res?.data ?? res;
      if (!data || !data.ok || !Array.isArray(data.questions) || data.questions.length !== 10) {
        setState({ status: "error", questions: [], error: "invalid_response", round: 1 });
        return;
      }
      setState({ status: "ready", questions: data.questions, error: null, round: 1 });
      setRunnerKey((k) => k + 1);
    } catch (e) {
      setState({ status: "error", questions: [], error: e?.message || "fetch_failed", round: 1 });
    }
  }, [level]);

  useEffect(() => { fetchQuestions(); }, [fetchQuestions]);

  const handleRetry = useCallback(() => {
    fetchQuestions();
  }, [fetchQuestions]);

  if (state.status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white px-4">
        <div className="text-center">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-blue-600" />
          <p className="mt-3 text-sm font-medium text-slate-600">{t("p2.wrapper.loadingQuestions")}</p>
        </div>
      </div>
    );
  }

  if (state.status === "error" || state.questions.length === 0) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <AlertCircle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-4 text-xl font-bold text-slate-800">
            {t("p2.wrapper.preparingTitle", { game: gameName, level: levelLabel })}
          </h1>
          <p className="mt-3 break-keep text-sm text-slate-600">{t("p2.wrapper.imageLoadFailDesc")}</p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link to="/games/image-word-typing">
              <Button variant="outline" className="rounded-xl">{t("p2.wrapper.toGameList")}</Button>
            </Link>
            <Button variant="outline" className="rounded-xl" onClick={() => window.location.reload()}>
              {t("p2.wrapper.retryCheck")}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <ImageWordTypingErrorBoundary>
      <ImageSceneChoiceGameRunner
        key={runnerKey}
        config={{
          level,
          questions: state.questions,
          backTo: "/games/image-word-typing",
        }}
        onRequestRetry={handleRetry}
      />
    </ImageWordTypingErrorBoundary>
  );
}