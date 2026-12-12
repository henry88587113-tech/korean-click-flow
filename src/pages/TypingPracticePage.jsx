import React from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import TypingGameRunner from "@/components/games/TypingGameRunner";
import { usePracticeTypingQuestions } from "@/hooks/usePracticeTypingQuestions";
import { useI18n } from "@/i18n/I18nContext";

const EMPTY_QUESTIONS = [];

const LEVEL_SETTINGS = {
  beginner: { timeLimit: 60, allowRetry: true, levelKey: "p2.game.lvBeginner" },
  intermediate: { timeLimit: 45, allowRetry: false, levelKey: "p2.game.lvIntermediate" },
  advanced: { timeLimit: 30, allowRetry: false, levelKey: "p2.game.lvAdvanced" },
};

export default function TypingPracticePage({
  gameType = "typing",
  level,
  fallbackQuestions = EMPTY_QUESTIONS,
}) {
  const { t } = useI18n();
  const settings = LEVEL_SETTINGS[level] ?? LEVEL_SETTINGS.beginner;
  const levelLabel = t(settings.levelKey);
  const gameLabel = gameType === "verb_typing" ? t("p2.wrapper.gameVerbTyping") : t("p2.wrapper.gameTyping");
  const questionState = usePracticeTypingQuestions({
    gameType,
    language: "korean",
    difficulty: level,
    count: 10,
    fallbackQuestions,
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

  // active CSV 교재가 1~9개이거나 동사 타이핑 교재가 0개인 경우: 게임 시작 차단
  if (questionState.status === "insufficient") {
    const currentCount = questionState.availableCount || 0;
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <AlertCircle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-4 text-xl font-bold text-slate-800">{t("p2.wrapper.insufficientTitle")}</h1>
          <p className="mt-2 break-keep text-sm text-slate-600">
            {t("p2.wrapper.insufficientDesc", { count: currentCount })}
          </p>
          <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-left text-xs text-slate-500">
            <p>{t("p2.wrapper.metaGame")}: {gameType}</p>
            <p>{t("p2.wrapper.metaLanguage")}: korean</p>
            <p>{t("p2.wrapper.metaDifficulty")}: {levelLabel}</p>
            <p>{t("p2.wrapper.metaCurrentCount")}: {currentCount}</p>
          </div>
          <Link to="/practice">
            <Button variant="outline" className="mt-6 rounded-xl">{t("p2.wrapper.toPractice")}</Button>
          </Link>
        </div>
      </div>
    );
  }

  // Backend 논리 오류 또는 동사 타이핑 통신 오류: 오류 표시, 하드코딩 fallback 금지
  if (questionState.status === "error") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <AlertCircle className="mx-auto h-10 w-10 text-red-500" />
          <h1 className="mt-4 text-xl font-bold text-slate-800">{t("p2.wrapper.loadFailTitle")}</h1>
          <p className="mt-2 break-keep text-sm text-slate-600">{t("p2.wrapper.loadFailDesc")}</p>
          <Link to="/practice">
            <Button variant="outline" className="mt-6 rounded-xl">{t("p2.wrapper.toPractice")}</Button>
          </Link>
        </div>
      </div>
    );
  }

  const config = {
    level,
    gameType,
    title: `${levelLabel} ${gameLabel} ${t("p2.game.gameSuffix")}`,
    questions: questionState.questions,
    timeLimit: settings.timeLimit,
    allowRetry: settings.allowRetry,
    scorePerQuestion: 100,
    questionSource: questionState.source,
    availableQuestionCount: questionState.availableCount,
  };

  return <TypingGameRunner config={config} />;
}