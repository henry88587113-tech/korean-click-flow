import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/I18nContext";
import {
  Keyboard,
  ArrowLeft,
  BookOpen,
  SpellCheck,
  Zap,
  Target,
  CheckCircle2,
  ListChecks,
  Timer,
  RotateCcw,
  Check,
  Sparkles,
} from "lucide-react";



const accentMap = {
  blue: {
    selected: "border-blue-500 bg-blue-50 ring-2 ring-blue-200",
    idle: "border-slate-100 bg-white hover:border-blue-300 hover:shadow-lg",
    btn: "bg-blue-600 hover:bg-blue-700 text-white",
  },
  amber: {
    selected: "border-amber-500 bg-amber-50 ring-2 ring-amber-200",
    idle: "border-slate-100 bg-white hover:border-amber-300 hover:shadow-lg",
    btn: "bg-amber-500 hover:bg-amber-600 text-white",
  },
  emerald: {
    selected: "border-emerald-500 bg-emerald-50 ring-2 ring-emerald-200",
    idle: "border-slate-100 bg-white hover:border-emerald-300 hover:shadow-lg",
    btn: "bg-emerald-600 hover:bg-emerald-700 text-white",
  },
};

export default function TypingGameIntro() {
  const [selected] = useState(null);
  const navigate = useNavigate();
  const { t } = useI18n();

  const steps = [
    t("p2.intro.stepSelectLevel"),
    t("p2.intro.typing.step2"),
    t("p2.intro.typing.step3"),
    t("p2.intro.typing.step4"),
    t("p2.intro.typing.step5"),
  ];

  const effects = [
    { title: t("p2.intro.typing.effect1"), icon: BookOpen },
    { title: t("p2.intro.typing.effect2"), icon: SpellCheck },
    { title: t("p2.intro.typing.effect3"), icon: Zap },
    { title: t("p2.intro.typing.effect4"), icon: Target },
  ];

  const difficulties = [
    {
      key: "beginner",
      title: t("p2.game.lvBeginner"),
      desc: t("p2.intro.typing.descBeginner"),
      to: "/practice?game=typing&difficulty=beginner",
      criteria: [
        { icon: ListChecks, text: t("p2.intro.typing.critTotal10") },
        { icon: Timer, text: t("p2.intro.typing.critTime60") },
        { icon: RotateCcw, text: t("p2.intro.typing.critRetryOnce") },
        { icon: CheckCircle2, text: t("p2.intro.typing.critExact") },
      ],
      accent: "blue",
    },
    {
      key: "intermediate",
      title: t("p2.game.lvIntermediate"),
      desc: t("p2.intro.typing.descIntermediate"),
      to: "/practice?game=typing&difficulty=intermediate",
      criteria: [
        { icon: ListChecks, text: t("p2.intro.typing.critTotal10") },
        { icon: Timer, text: t("p2.intro.typing.critTime45") },
        { icon: RotateCcw, text: t("p2.intro.typing.critRetryNext") },
        { icon: CheckCircle2, text: t("p2.intro.typing.critExact") },
      ],
      accent: "amber",
    },
    {
      key: "advanced",
      title: t("p2.game.lvAdvanced"),
      desc: t("p2.intro.typing.descAdvanced"),
      to: "/practice?game=typing&difficulty=advanced",
      criteria: [
        { icon: ListChecks, text: t("p2.intro.typing.critTotal10") },
        { icon: Timer, text: t("p2.intro.typing.critTime30") },
        { icon: RotateCcw, text: t("p2.intro.typing.critRetryNext") },
        { icon: CheckCircle2, text: t("p2.intro.typing.critExact") },
      ],
      accent: "emerald",
    },
  ];

  const handleSelect = (diff) => {
    if (diff.to) {
      navigate(diff.to);
      return;
    }
  };

  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />

      {/* Hero */}
      <section className="bg-gradient-to-b from-blue-50 to-white">
        <div className="mx-auto max-w-6xl px-4 py-12 md:py-16">
          <div className="text-center">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-4 py-1.5 text-sm font-semibold text-amber-700">
              <Sparkles className="h-4 w-4" />
              {t("p2.intro.typing.badge")}
            </span>
            <h1 className="mt-5 flex items-center justify-center gap-3 text-3xl font-bold text-slate-800 md:text-5xl">
              <Keyboard className="h-8 w-8 text-blue-600 md:h-10 md:w-10" />
              {t("p2.intro.typing.heroTitle")}
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base font-medium text-slate-700 md:text-lg">
              {t("p2.intro.typing.heroP1")}
            </p>
            <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-600 md:text-base">
              {t("p2.intro.typing.heroP2")}
            </p>
          </div>
        </div>
      </section>

      {/* How to play */}
      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="text-center text-2xl font-bold text-slate-800 md:text-3xl">{t("p2.intro.howToPlay")}</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {steps.map((step, idx) => (
            <div
              key={step}
              className="rounded-2xl border-2 border-slate-100 bg-white p-5 shadow-sm"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">
                {idx + 1}
              </span>
              <p className="mt-3 text-sm font-medium leading-snug text-slate-700">{step}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Learning effects */}
      <section className="bg-slate-50 py-14">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-center text-2xl font-bold text-slate-800 md:text-3xl">{t("p2.intro.learningEffect")}</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {effects.map((e) => {
              const Icon = e.icon;
              return (
                <div
                  key={e.title}
                  className="rounded-2xl border-2 border-white bg-white p-5 text-center shadow-sm"
                >
                  <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-600">
                    <Icon className="h-6 w-6" />
                  </span>
                  <h3 className="mt-4 text-sm font-semibold leading-snug text-slate-800">{e.title}</h3>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Difficulty selection */}
      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="text-center text-2xl font-bold text-slate-800 md:text-3xl">{t("p2.game.stepDifficulty")}</h2>
            <p className="mt-3 text-center text-slate-600">{t("p2.intro.selectLevelDesc")}</p>

        <div className="mt-6 grid gap-4 md:mt-8 md:grid-cols-3 md:gap-6">
          {difficulties.map((diff) => {
            const accent = accentMap[diff.accent];
            const isSelected = selected === diff.key;
            return (
              <div
                key={diff.key}
                className={`flex flex-col rounded-2xl border-2 p-5 transition md:p-6 ${isSelected ? accent.selected : accent.idle}`}
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-slate-800 md:text-xl">{diff.title}</h3>
                  {isSelected && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm">
                      <Check className="h-3.5 w-3.5" />
                      {t("p2.game.selected")}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-[15px] leading-snug text-slate-600 md:mt-3 md:text-sm">{diff.desc}</p>

                <ul className="mt-3 space-y-1.5 md:mt-4 md:space-y-2">
                  {diff.criteria.map((c) => {
                    const Icon = c.icon;
                    return (
                      <li key={c.text} className="flex items-start gap-2 text-[15px] text-slate-700 md:text-sm">
                        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        <span className="leading-snug">{c.text}</span>
                      </li>
                    );
                  })}
                </ul>

                <div className="mt-4 pt-1 md:mt-6 md:pt-2">
                  <Button
                    onClick={() => handleSelect(diff)}
                    className={`w-full min-h-[48px] rounded-xl py-3 ${accent.btn}`}
                  >
                    {t("p2.common.start")}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Back to games */}
        <div className="mt-10 flex justify-center">
          <Link to="/#games">
            <Button variant="outline" className="rounded-xl border-blue-200 px-6 py-3 text-blue-700 hover:bg-blue-50">
              <ArrowLeft className="h-5 w-5 mr-2" />
              {t("p2.result.backToGameList")}
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
}