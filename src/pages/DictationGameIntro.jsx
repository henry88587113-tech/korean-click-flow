import React from "react";
import { Link, useNavigate } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/I18nContext";
import { ArrowLeft, ListChecks, Check, Sparkles, Volume2, PenLine } from "lucide-react";

/**
 * 듣기 받아쓰기 게임 소개·난이도 선택 화면.
 * 초급·중급·고급 버튼을 모두 표시한다. 활성 교재가 없으면 게임 페이지에서 교재 준비 안내 화면을 표시한다.
 * 말문클릭은 한국어 전용이므로 영어 받아쓰기는 제공하지 않는다.
 */


const accentMap = {
  blue: { idle: "border-slate-100 bg-white hover:border-blue-300 hover:shadow-lg", btn: "bg-blue-600 hover:bg-blue-700 text-white" },
  amber: { idle: "border-slate-100 bg-white hover:border-amber-300 hover:shadow-lg", btn: "bg-amber-500 hover:bg-amber-600 text-white" },
  emerald: { idle: "border-slate-100 bg-white hover:border-emerald-300 hover:shadow-lg", btn: "bg-emerald-600 hover:bg-emerald-700 text-white" },
};



export default function DictationGameIntro() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const steps = [
    t("p2.intro.stepSelectLevel"),
    t("p2.intro.dictation.step2"),
    t("p2.intro.dictation.step3"),
    t("p2.intro.dictation.step4"),
    t("p2.intro.dictation.step5"),
  ];
  const difficulties = [
    { key: "beginner", title: t("p2.game.lvBeginner"), desc: t("p2.intro.dictation.descBeginner"), to: "/games/listening-dictation/beginner", accent: "blue" },
    { key: "intermediate", title: t("p2.game.lvIntermediate"), desc: t("p2.intro.dictation.descIntermediate"), to: "/games/listening-dictation/intermediate", accent: "amber" },
    { key: "advanced", title: t("p2.game.lvAdvanced"), desc: t("p2.intro.dictation.descAdvanced"), to: "/games/listening-dictation/advanced", accent: "emerald" },
  ];
  const handleSelect = (diff) => {
    if (diff.to) navigate(diff.to);
  };

  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />

      <section className="bg-gradient-to-b from-blue-50 to-white">
        <div className="mx-auto max-w-6xl px-4 py-12 md:py-16">
          <div className="text-center">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-4 py-1.5 text-sm font-semibold text-amber-700">
              <Sparkles className="h-4 w-4" />
              {t("p2.intro.dictation.badge")}
            </span>
            <h1 className="mt-5 flex items-center justify-center gap-3 text-3xl font-bold text-slate-800 md:text-5xl">
              <PenLine className="h-8 w-8 text-blue-600 md:h-10 md:w-10" />
              {t("p2.intro.dictation.heroTitle")}
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base font-medium text-slate-700 md:text-lg">
              {t("p2.intro.dictation.heroP1")}
            </p>
            <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-600 md:text-base">
              {t("p2.intro.dictation.heroP2")}
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="text-center text-2xl font-bold text-slate-800 md:text-3xl">{t("p2.intro.howToPlay")}</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {steps.map((step, idx) => (
            <div key={step} className="rounded-2xl border-2 border-slate-100 bg-white p-5 shadow-sm">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">{idx + 1}</span>
              <p className="mt-3 text-sm font-medium leading-snug text-slate-700">{step}</p>
            </div>
          ))}
        </div>
        <div className="mt-8 flex items-center justify-center gap-2 rounded-2xl border border-blue-100 bg-blue-50 px-4 py-4 text-sm text-blue-700">
          <Volume2 className="h-5 w-5 shrink-0" />
          {t("p2.intro.audioNote")}
        </div>
      </section>

      <section className="bg-slate-50 py-14">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-center text-2xl font-bold text-slate-800 md:text-3xl">{t("p2.game.stepDifficulty")}</h2>
          <p className="mt-3 text-center text-slate-600">{t("p2.intro.selectLevelDesc")}</p>
          <div className="mt-6 grid gap-4 md:mt-8 md:grid-cols-3 md:gap-6">
            {difficulties.map((diff) => {
              const accent = accentMap[diff.accent];
              return (
                <div key={diff.key} className={`flex flex-col rounded-2xl border-2 p-5 transition md:p-6 ${accent.idle}`}>
                  <div className="flex items-center gap-2">
                    <ListChecks className="h-5 w-5 text-slate-400" />
                    <h3 className="text-lg font-bold text-slate-800 md:text-xl">{diff.title}</h3>
                  </div>
                  <p className="mt-2 break-keep text-[15px] leading-snug text-slate-600 md:mt-3 md:text-sm">{diff.desc}</p>
                  <div className="mt-4 pt-1 md:mt-6 md:pt-2">
                    <Button onClick={() => handleSelect(diff)} className={`w-full min-h-[48px] rounded-xl py-3 ${accent.btn}`}>
                      <Check className="mr-2 h-4 w-4" />
                      {t("p2.common.start")}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-10 flex justify-center">
            <Link to="/games">
              <Button variant="outline" className="rounded-xl border-blue-200 px-6 py-3 text-blue-700 hover:bg-blue-50">
                <ArrowLeft className="h-5 w-5 mr-2" />
                {t("p2.result.backToGameList")}
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}