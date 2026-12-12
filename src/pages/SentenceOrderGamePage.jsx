import React from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import SentenceOrderGameRunner from "@/components/games/SentenceOrderGameRunner";
import { usePracticeTypingQuestions } from "@/hooks/usePracticeTypingQuestions";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 문장 나열 게임 공통 페이지.
 * 초급·중급·고급이 모두 이 컴포넌트를 공유하며, 난이도는 difficulty prop으로 전달한다.
 * 게임 로직(판정·자동 제출·결과·저장·랭킹)은 SentenceOrderGameRunner에 일원화되어 있다.
 */

const LEVEL_KEY = {
  beginner: "p2.game.lvBeginner",
  intermediate: "p2.game.lvIntermediate",
  advanced: "p2.game.lvAdvanced",
};

export default function SentenceOrderGamePage({ difficulty = "beginner" }) {
  const { t } = useI18n();
  const levelKey = LEVEL_KEY[difficulty] || LEVEL_KEY.beginner;
  const levelLabel = t(levelKey);
  const gameName = t("p2.wrapper.gameSentenceOrder");

  const questionState = usePracticeTypingQuestions({
    gameType: "sentence_order",
    language: "korean",
    difficulty,
    count: 10,
  });

  if (questionState.status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white px-4">
        <div className="text-center">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-blue-600" />
          <p className="mt-3 text-sm font-medium text-slate-600">{t("p2.wrapper.loadingQuestions")}</p>
        </div>
      </div>
    );
  }

  if (questionState.status === "insufficient") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <AlertCircle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-4 text-xl font-bold text-slate-800">
            {t("p2.wrapper.preparingTitle", { game: gameName, level: levelLabel })}
          </h1>
          <p className="mt-3 break-keep text-sm text-slate-600">
            {t("p2.wrapper.preparingDesc")}
            <br />
            {t("p2.wrapper.preparingDescCount")}
          </p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link to="/games/sentence-order">
              <Button variant="outline" className="rounded-xl">{t("p2.wrapper.toGameList")}</Button>
            </Link>
            <Button
              variant="outline"
              className="rounded-xl"
              onClick={() => window.location.reload()}
            >
              {t("p2.wrapper.retryCheck")}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (questionState.status === "error") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <AlertCircle className="mx-auto h-10 w-10 text-red-500" />
          <h1 className="mt-4 text-xl font-bold text-slate-800">{t("p2.wrapper.loadFailTitle")}</h1>
          <p className="mt-2 break-keep text-sm text-slate-600">{t("p2.wrapper.loadFailDesc")}</p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link to="/games/sentence-order">
              <Button variant="outline" className="rounded-xl">{t("p2.wrapper.toGameList")}</Button>
            </Link>
            <Button
              variant="outline"
              className="rounded-xl"
              onClick={() => window.location.reload()}
            >
              {t("p2.wrapper.retryCheck")}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const config = {
    level: difficulty,
    gameType: "sentence_order",
    title: `${levelLabel} ${gameName} ${t("p2.game.gameSuffix")}`,
    questions: questionState.questions,
    questionSource: questionState.source,
    availableQuestionCount: questionState.availableCount,
    backTo: "/games/sentence-order",
  };

  return <SentenceOrderGameRunner config={config} />;
}