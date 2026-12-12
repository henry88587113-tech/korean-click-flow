import React from "react";
import { Link, useParams } from "react-router-dom";
import { AlertCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePracticeTypingQuestions } from "@/hooks/usePracticeTypingQuestions";
import WrongSentenceGameRunner from "@/components/games/WrongSentenceGameRunner";
import { useI18n } from "@/i18n/I18nContext";

// BEGINNER/ADVANCED 단판 지원. 라우트 :difficulty 파라미터로 초급/중급/고급을 모두 처리.
// 허용 값이 아니면 기존 동작 보존을 위해 intermediate로 폴백.
const ALLOWED_DIFFICULTIES = new Set(["beginner", "intermediate", "advanced"]);

export default function WrongSentenceGamePage() {
  const { t } = useI18n();
  const { difficulty: difficultyParam } = useParams();
  const difficulty = ALLOWED_DIFFICULTIES.has(difficultyParam) ? difficultyParam : "intermediate";
  const state = usePracticeTypingQuestions({
    gameType: "wrong_sentence",
    language: "korean",
    difficulty,
    count: 10,
  });

  if (state.status === "loading") {
    return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-blue-600" /></div>;
  }
  if (state.status !== "ready") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="max-w-md rounded-2xl border bg-white p-8 text-center shadow-sm">
          <AlertCircle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-4 text-xl font-bold">{t("p2.wrapper.wrongPreparingTitle")}</h1>
          <p className="mt-2 text-sm text-slate-600">{t("p2.wrapper.wrongPreparingDesc")}</p>
          <Link to="/games"><Button variant="outline" className="mt-5">{t("p2.wrapper.toGameList")}</Button></Link>
        </div>
      </div>
    );
  }

  return <WrongSentenceGameRunner questions={state.questions} difficulty={difficulty} />;
}