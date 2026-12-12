import React from "react";
import { Link, useNavigate } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/I18nContext";
import { ArrowLeft, ArrowLeftRight, Headphones, Keyboard, Check, Repeat } from "lucide-react";

/**
 * 문장 변신(sentence_transform) 소개·모드 선택 화면.
 * 초급(듣기 + 5지선다) / 중·고급(듣고 직접 입력) 2가지 방식만 제공한다.
 * 1게임 = 서로 다른 문장 10개 × 각 1개 랜덤 변신 목표 = 10문제, 최대 100점.
 * UI 문구는 공식 i18n(p2.intro.sentenceTransform.*)로 표시하며, 라우트·게임 로직은 변경하지 않는다.
 */
export default function SentenceTransformGameIntro() {
  const navigate = useNavigate();
  const { t } = useI18n();

  const steps = [
    t("p2.intro.sentenceTransform.step1"),
    t("p2.intro.sentenceTransform.step2"),
    t("p2.intro.sentenceTransform.step3"),
    t("p2.intro.sentenceTransform.step4"),
    t("p2.intro.sentenceTransform.step5"),
  ];

  const modes = [
    {
      key: "beginner",
      title: t("p2.game.lvBeginner"),
      desc: t("p2.intro.sentenceTransform.modeBegDesc"),
      to: "/games/sentence-transform/beginner",
      icon: Headphones,
      accent: {
        idle: "border-slate-100 bg-white hover:border-violet-300 hover:shadow-lg",
        btn: "bg-violet-600 hover:bg-violet-700 text-white",
      },
    },
    {
      key: "intermediate_advanced",
      title: t("p2.game.lvIntAdv"),
      desc: t("p2.intro.sentenceTransform.modeIntAdvDesc"),
      to: "/games/sentence-transform/intermediate_advanced",
      icon: Keyboard,
      accent: {
        idle: "border-slate-100 bg-white hover:border-amber-300 hover:shadow-lg",
        btn: "bg-amber-500 hover:bg-amber-600 text-white",
      },
    },
  ];

  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />

      {/* Hero */}
      <section className="bg-gradient-to-b from-violet-50 to-white">
        <div className="mx-auto max-w-6xl px-4 py-12 md:py-16">
          <div className="text-center">
            <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-4 py-1.5 text-sm font-semibold text-violet-700">
              <Repeat className="h-4 w-4" />
              {t("p2.intro.sentenceTransform.badge")}
            </span>
            <h1 className="mt-5 flex items-center justify-center gap-3 text-3xl font-bold text-slate-800 md:text-5xl">
              <ArrowLeftRight className="h-8 w-8 text-violet-600 md:h-10 md:w-10" />
              {t("game.catalog.sentence_transform.name")}
            </h1>
            <p className="mx-auto mt-5 max-w-2xl break-keep text-base font-medium text-slate-700 md:text-lg">
              {t("p2.intro.sentenceTransform.heroDesc")}
            </p>
            <p className="mx-auto mt-3 max-w-2xl break-keep text-sm text-slate-600 md:text-base">
              {t("p2.intro.sentenceTransform.heroInfo")}
            </p>
          </div>
        </div>
      </section>

      {/* How to play */}
      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="text-center text-2xl font-bold text-slate-800 md:text-3xl">{t("p2.intro.howToPlay")}</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {steps.map((step, idx) => (
            <div key={step} className="rounded-2xl border-2 border-slate-100 bg-white p-5 shadow-sm">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-violet-600 text-sm font-bold text-white">
                {idx + 1}
              </span>
              <p className="mt-3 break-keep text-sm font-medium leading-snug text-slate-700">{step}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Mode selection */}
      <section className="bg-slate-50 py-14">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-center text-2xl font-bold text-slate-800 md:text-3xl">{t("p2.intro.selectMode")}</h2>
          <p className="mt-3 break-keep text-center text-slate-600">{t("p2.intro.sentenceTransform.selectModeDesc")}</p>

          <div className="mt-6 grid gap-4 md:mt-8 md:grid-cols-2 md:gap-6">
            {modes.map((mode) => {
              const Icon = mode.icon;
              return (
                <div
                  key={mode.key}
                  className={`flex flex-col rounded-2xl border-2 p-5 transition md:p-6 ${mode.accent.idle}`}
                >
                  <div className="flex items-center gap-2">
                    <Icon className="h-5 w-5 text-slate-400" />
                    <h3 className="text-lg font-bold text-slate-800 md:text-xl">{mode.title}</h3>
                  </div>
                  <p className="mt-2 break-keep text-[15px] leading-snug text-slate-600 md:mt-3 md:text-sm">
                    {mode.desc}
                  </p>
                  <div className="mt-4 pt-1 md:mt-6 md:pt-2">
                    <Button
                      onClick={() => navigate(mode.to)}
                      className={`w-full min-h-[48px] rounded-xl py-3 ${mode.accent.btn}`}
                    >
                      <Check className="me-2 h-4 w-4" />
                      {t("p2.common.start")}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-10 flex justify-center">
            <Link to="/games">
              <Button variant="outline" className="rounded-xl border-violet-200 px-6 py-3 text-violet-700 hover:bg-violet-50">
                <ArrowLeft className="me-2 h-5 w-5" />
                {t("p2.intro.sentenceTransform.backToLearning")}
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}