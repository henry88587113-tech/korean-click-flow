import React from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import FillBlankGameRunner from "@/components/games/FillBlankGameRunner";
import { usePracticeTypingQuestions } from "@/hooks/usePracticeTypingQuestions";
import { useI18n } from "@/i18n/I18nContext";
import { loadFillBlankSession } from "@/lib/fillBlankSession";

/**
 * 빈칸 채우기 게임 공통 페이지.
 * 초급·중급·고급이 모두 이 컴포넌트를 공유하며, 난이도는 difficulty prop으로 전달한다.
 * 게임 로직(판정·선택지 섞기·결과·저장·랭킹)은 FillBlankGameRunner에 일원화되어 있다.
 * 이번 단계에서는 초급 교재만 활성화되어 있어 초급만 실제 게임으로 동작하며,
 * 중급·고급은 활성 교재가 없으면 자동으로 교재 준비 안내 화면을 표시한다.
 */

const LEVEL_KEY = {
  beginner: "p2.game.lvBeginner",
  intermediate: "p2.game.lvIntermediate",
  advanced: "p2.game.lvAdvanced",
};

export default function FillBlankGamePage({ difficulty = "beginner" }) {
  const { t } = useI18n();
  const levelKey = LEVEL_KEY[difficulty] || LEVEL_KEY.beginner;
  const levelLabel = t(levelKey);
  const gameName = t("p2.wrapper.gameFillBlank");

  // 새로고침(F5)으로 들어와도 보던 판을 이어 간다 — 저장된 문제·진행·점수를 그대로 쓰고,
  // 이때는 새 문제를 받아 오지 않아도 되므로 로딩·문항 부족 화면에 막히지 않는다.
  const resumed = React.useMemo(() => loadFillBlankSession(difficulty), [difficulty]);

  const questionState = usePracticeTypingQuestions({
    gameType: "fill_blank",
    language: "korean",
    difficulty,
    count: 10,
  });

  if (!resumed && questionState.status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white px-4">
        <div className="text-center">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-blue-600" />
          <p className="mt-3 text-sm font-medium text-slate-600">{t("p2.wrapper.loadingQuestions")}</p>
        </div>
      </div>
    );
  }

  if (!resumed && questionState.status === "insufficient") {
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
            <Link to="/games/fill-blank">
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

  if (!resumed && questionState.status === "error") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <AlertCircle className="mx-auto h-10 w-10 text-red-500" />
          <h1 className="mt-4 text-xl font-bold text-slate-800">{t("p2.wrapper.loadFailTitle")}</h1>
          <p className="mt-2 break-keep text-sm text-slate-600">{t("p2.wrapper.loadFailDesc")}</p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link to="/games/fill-blank">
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

  const config = {
    level: difficulty,
    gameType: "fill_blank",
    title: `${levelLabel} ${gameName} ${t("p2.game.gameSuffix")}`,
    questions: resumed?.questions?.length ? resumed.questions : questionState.questions,
    questionSource: questionState.source,
    availableQuestionCount: questionState.availableCount,
    backTo: "/games/fill-blank",
  };

  return <FillBlankGameRunner config={config} initialSession={resumed} />;
}