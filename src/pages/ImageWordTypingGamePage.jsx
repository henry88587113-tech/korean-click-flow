import React from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import ImageWordTypingGameRunner from "@/components/games/ImageWordTypingGameRunner";
import ImageSceneSentenceGameRunner from "@/components/games/ImageSceneSentenceGameRunner";
import ImageWordTypingErrorBoundary from "@/components/games/ImageWordTypingErrorBoundary";
import ImageWordV6ChoiceSession from "@/components/games/ImageWordV6ChoiceSession";
import { usePracticeTypingQuestions } from "@/hooks/usePracticeTypingQuestions";
import { useI18n } from "@/i18n/I18nContext";
import { IMAGE_WORD_TYPING_DEV_SAMPLE, normalizeImageWordTypingQuestion } from "@/lib/imageWordTypingUtils";
import { normalizeImageSceneQuestion } from "@/lib/imageSceneTypingUtils";

/**
 * 이미지 단어 찾기 게임 공통 페이지.
 * 초·중·고급이 모두 이 컴포넌트를 공유하며, 난이도는 difficulty prop으로 전달한다.
 * 게임 로직(판정·입력·결과·저장·랭킹)은 ImageWordTypingGameRunner에 일원화되어 있다.
 * 활성 교재가 없으면 교재 준비 안내 화면을 표시한다(개발 환경에서는 체험용 샘플로 동작).
 */
const LEVEL_KEY = {
  beginner: "p2.game.lvBeginner",
  intermediate: "p2.game.lvIntermediate",
  advanced: "p2.game.lvAdvanced",
  intermediate_advanced: "p2.wrapper.levelIntermediateAdvanced",
};

export default function ImageWordTypingGamePage({ difficulty = "beginner" }) {
  const { t } = useI18n();
  const levelKey = LEVEL_KEY[difficulty] || LEVEL_KEY.beginner;
  const levelLabel = t(levelKey);
  const gameName = t("p2.wrapper.gameImageWord");

  const questionState = usePracticeTypingQuestions({
    gameType: "image_word_typing",
    language: "korean",
    difficulty,
    count: 10,
  });

  const isDev = /** @type {any} */ (import.meta).env?.DEV === true;
  // intermediate/advanced는 V6 PRODUCTION 객관식(choice mode)으로 전환.
  // beginner는 기존 러너 100% 보존. free-text scene runner는 휴면 보존(삭제 금지).
  const isV6ChoiceMode = difficulty === "intermediate" || difficulty === "advanced";
  const isSceneMode = false;

  if (isV6ChoiceMode) {
    // V6 PRODUCTION route — 48 pool random 10, 클라이언트 정답 정보 없이 서버 발급.
    // 기존 free-text 발급(usePracticeTypingQuestions)을 기다리지 않고 즉시 V6 세션 마운트.
    return <ImageWordV6ChoiceSession difficulty={difficulty} />;
  }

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

  if (questionState.status === "ready") {
    if (isSceneMode) {
      const sceneQuestions = (questionState.questions || []).map(normalizeImageSceneQuestion).filter(Boolean);
      if (sceneQuestions.length > 0) {
        return (
          <ImageWordTypingErrorBoundary>
            <ImageSceneSentenceGameRunner
              config={{
                level: difficulty,
                gameType: "image_word_typing",
                title: `${levelLabel} ${gameName}`,
                questions: sceneQuestions,
                questionSource: questionState.source,
                availableQuestionCount: questionState.availableCount,
                backTo: "/games/image-word-typing",
              }}
            />
          </ImageWordTypingErrorBoundary>
        );
      }
    } else {
      const questions = (questionState.questions || []).map(normalizeImageWordTypingQuestion).filter(Boolean);
      if (questions.length > 0) {
        return (
          <ImageWordTypingErrorBoundary>
            <ImageWordTypingGameRunner
              config={{
              level: difficulty,
              gameType: "image_word_typing",
              title: `${levelLabel} ${gameName}`,
              questions,
              questionSource: questionState.source,
              availableQuestionCount: questionState.availableCount,
                backTo: "/games/image-word-typing",
              }}
            />
          </ImageWordTypingErrorBoundary>
        );
      }
    }
  }

  // insufficient 또는 error: 개발 환경에서는 체험용 샘플로 동작(beginner 전용 — scene mode는 샘플 없음)
  if (isDev && !isSceneMode) {
    const sample = IMAGE_WORD_TYPING_DEV_SAMPLE.map(normalizeImageWordTypingQuestion).filter(Boolean);
    if (sample.length > 0) {
      return (
        <ImageWordTypingErrorBoundary>
          <ImageWordTypingGameRunner
            config={{
            level: difficulty,
            gameType: "image_word_typing",
            title: `${levelLabel} ${gameName} ${t("p2.wrapper.trialSuffix")}`,
            questions: sample,
              backTo: "/games/image-word-typing",
            }}
          />
        </ImageWordTypingErrorBoundary>
      );
    }
  }

  const isError = questionState.status === "error";

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <AlertCircle className={`mx-auto h-10 w-10 ${isError ? "text-red-500" : "text-amber-500"}`} />
        <h1 className="mt-4 text-xl font-bold text-slate-800">
          {t("p2.wrapper.preparingTitle", { game: gameName, level: levelLabel })}
        </h1>
        <p className="mt-3 break-keep text-sm text-slate-600">
          {isError
            ? t("p2.wrapper.imageLoadFailDesc")
            : t("p2.wrapper.imagePreparingDesc")}
        </p>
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