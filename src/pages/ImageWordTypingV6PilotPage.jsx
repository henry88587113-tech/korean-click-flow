import React, { useMemo } from "react";
import { useParams, Link } from "react-router-dom";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import ImageSceneChoiceGameRunner from "@/components/games/ImageSceneChoiceGameRunner";
import ImageWordTypingErrorBoundary from "@/components/games/ImageWordTypingErrorBoundary";
import { PILOT_CHOICE_PUBLIC } from "@/data/imageChoicePilotPublic";
import { useI18n } from "@/i18n/I18nContext";

/**
 * V6 객관식 이미지게임 MINI PILOT 전용 페이지.
 * - 기존 image_word_typing intermediate/advanced 라우팅에 영향 없음(독립 라우트).
 * - fixture(공개 전용) 3문제를 난이도별로 로드.
 */
export default function ImageWordTypingV6PilotPage() {
  const { t } = useI18n();
  const { difficulty } = useParams();
  const level = difficulty === "advanced" ? "advanced" : "intermediate";

  const questions = useMemo(
    () => PILOT_CHOICE_PUBLIC.filter((q) => q.difficulty === level),
    [level]
  );

  if (questions.length === 0) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <AlertCircle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-4 text-xl font-bold text-slate-800">V6 파일럿 문제 준비 중</h1>
          <p className="mt-3 break-keep text-sm text-slate-600">해당 난이도의 파일럿 문제가 없습니다.</p>
          <Link to="/games/image-word-typing" className="mt-6 inline-block">
            <Button variant="outline" className="rounded-xl">{t("p2.wrapper.toGameList")}</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <ImageWordTypingErrorBoundary>
      <ImageSceneChoiceGameRunner
        config={{
          level,
          gameType: "image_word_typing",
          title: `V6 객관식 파일럿 · ${level === "advanced" ? "고급" : "중급"}`,
          questions,
          backTo: "/games/image-word-typing",
        }}
      />
    </ImageWordTypingErrorBoundary>
  );
}