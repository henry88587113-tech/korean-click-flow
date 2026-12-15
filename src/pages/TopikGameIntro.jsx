import React from "react";
import { Link, useNavigate } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/I18nContext";
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Check,
  Clock3,
  FileText,
  ListChecks,
  PenLine,
  Target,
} from "lucide-react";
import {
  TOPIK_LEVELS,
  TOPIK_POOL_SIZES,
  TOPIK_TYPE_COUNTS,
  TOPIK_TYPE_LABELS,
  TOPIK_TYPES,
} from "@/data/koreanTopikQuestions";
import { TOPIK_QUESTIONS_PER_ROUND } from "@/lib/topikGameUtils";

const TYPE_ICONS = {
  vocab: BookOpenCheck,
  blank: PenLine,
  order: ListChecks,
  main: Target,
  match: FileText,
};

const LEVEL_STYLE = {
  topik1: {
    iconWrap: "bg-blue-50 text-blue-600",
    card: "border-slate-100 bg-white hover:border-blue-300 hover:shadow-lg",
    button: "bg-blue-600 hover:bg-blue-700 text-white",
  },
  topik2: {
    iconWrap: "bg-violet-50 text-violet-600",
    card: "border-slate-100 bg-white hover:border-violet-300 hover:shadow-lg",
    button: "bg-violet-600 hover:bg-violet-700 text-white",
  },
};

/**
 * 📝 TOPIK I·II 실전 게임 소개·급수 선택 화면.
 * 라우트: /topik-game (소개) → /topik-game/topik1 | /topik-game/topik2 (실전)
 */
export default function TopikGameIntro() {
  const navigate = useNavigate();
  const { t } = useI18n();

  const steps = [
    t("topik.intro.step1"),
    t("topik.intro.step2"),
    t("topik.intro.step3"),
    t("topik.intro.step4"),
  ];

  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />

      {/* Hero */}
      <section className="bg-gradient-to-b from-violet-50 via-white to-white">
        <div className="mx-auto max-w-6xl px-4 py-12 md:py-16">
          <div className="text-center">
            <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-4 py-1.5 text-sm font-bold text-violet-700">
              {t("topik.intro.badge")}
            </span>
            <h1 className="mt-5 break-keep text-3xl font-black text-slate-800 md:text-5xl">
              📝 {t("topik.intro.heroTitle")}
            </h1>
            <p className="mx-auto mt-5 max-w-2xl break-keep text-base font-medium text-slate-700 md:text-lg">
              {t("topik.intro.heroDesc")}
            </p>
            <p className="mx-auto mt-3 max-w-2xl break-keep text-sm text-slate-500 md:text-base">
              {t("topik.intro.heroInfo", { total: TOPIK_QUESTIONS_PER_ROUND })}
            </p>
          </div>
        </div>
      </section>

      {/* 급수 선택 */}
      <section className="bg-slate-50 py-14">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-center text-2xl font-bold text-slate-800 md:text-3xl">
            {t("topik.intro.selectLevelTitle")}
          </h2>
          <p className="mt-3 break-keep text-center text-slate-600">{t("topik.intro.selectLevelDesc")}</p>

          <div className="mt-8 grid gap-4 md:grid-cols-2 md:gap-6">
            {TOPIK_LEVELS.map((level) => {
              const style = LEVEL_STYLE[level.id] || LEVEL_STYLE.topik1;
              const poolSize = TOPIK_POOL_SIZES[level.id] || 0;
              return (
                <div key={level.id} className={`flex flex-col rounded-2xl border-2 p-5 transition md:p-6 ${style.card}`}>
                  <div className="flex items-center gap-3">
                    <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${style.iconWrap}`}>
                      <BookOpenCheck className="h-5 w-5" />
                    </span>
                    <div>
                      <h3 className="text-lg font-bold text-slate-800 md:text-xl">{level.label}</h3>
                      <p className="text-xs font-semibold text-slate-500">{level.gradeHint}</p>
                    </div>
                  </div>
                  <p className="mt-3 break-keep text-sm leading-snug text-slate-600">
                    {level.id === "topik1" ? t("topik.intro.level1Desc") : t("topik.intro.level2Desc")}
                  </p>

                  <ul className="mt-4 space-y-1.5 text-xs text-slate-500">
                    <li className="flex items-center gap-1.5">
                      <Clock3 className="h-3.5 w-3.5" />
                      {t("topik.intro.secondsLine", { n: level.secondsPerQuestion })}
                    </li>
                    <li className="flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5" />
                      {t("topik.intro.poolLine", { n: poolSize, total: TOPIK_QUESTIONS_PER_ROUND })}
                    </li>
                  </ul>

                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {TOPIK_TYPES.map((type) => (
                      <span
                        key={type}
                        className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600"
                      >
                        {TOPIK_TYPE_LABELS[type]} {TOPIK_TYPE_COUNTS[level.id]?.[type] || 0}
                      </span>
                    ))}
                  </div>

                  <div className="mt-5">
                    <Button
                      onClick={() => navigate(`/topik-game/${level.id}`)}
                      className={`w-full min-h-[48px] rounded-xl py-3 font-bold ${style.button}`}
                    >
                      <Check className="mr-2 h-4 w-4" />
                      {t("topik.intro.start")}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-10 flex justify-center">
            <Link to="/games">
              <Button variant="outline" className="rounded-xl border-violet-200 px-6 py-3 text-violet-700 hover:bg-violet-50">
                <ArrowLeft className="mr-2 h-5 w-5" />
                {t("topik.intro.backToLearning")}
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* 유형 안내 */}
      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="text-center text-2xl font-bold text-slate-800 md:text-3xl">
          {t("topik.intro.typesTitle")}
        </h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {TOPIK_TYPES.map((type) => {
            const Icon = TYPE_ICONS[type] || FileText;
            return (
              <div key={type} className="rounded-2xl border-2 border-slate-100 bg-white p-5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                  <Icon className="h-5 w-5" />
                </span>
                <p className="mt-3 text-sm font-bold text-slate-800">{TOPIK_TYPE_LABELS[type]}</p>
                <p className="mt-1 break-keep text-xs leading-snug text-slate-500">
                  {t(`topik.intro.type.${type}`)}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 푸는 방법 */}
      <section className="bg-slate-50 py-14">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-center text-2xl font-bold text-slate-800 md:text-3xl">
            {t("topik.intro.howTitle")}
          </h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((step, idx) => (
              <div key={step} className="rounded-2xl border-2 border-slate-100 bg-white p-5 shadow-sm">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-violet-600 text-sm font-bold text-white">
                  {idx + 1}
                </span>
                <p className="mt-3 break-keep text-sm font-medium leading-snug text-slate-700">{step}</p>
              </div>
            ))}
          </div>

          <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button
              onClick={() => navigate("/topik-game/topik2")}
              className="min-h-[48px] rounded-xl bg-violet-600 px-7 font-bold text-white hover:bg-violet-700"
            >
              {t("topik.intro.startLevel2")} <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
            <Button
              onClick={() => navigate("/topik-game/topik1")}
              variant="outline"
              className="min-h-[48px] rounded-xl px-7 font-bold"
            >
              {t("topik.intro.startLevel1")}
            </Button>
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
