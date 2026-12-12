import React from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import Reveal from "@/components/home/Reveal";
import { useI18n } from "@/i18n/I18nContext";

export default function HomeLevelProcess() {
  const { t } = useI18n();
  const LEVELS = [
    {
      key: "beginner",
      title: t("p2.home.levelBeginnerTitle"),
      goal: t("p2.home.levelBeginnerGoal"),
      desc: t("p2.home.levelBeginnerDesc"),
      topics: [t("p2.home.levelBeginnerTopic1"), t("p2.home.levelBeginnerTopic2"), t("p2.home.levelBeginnerTopic3")],
    },
    {
      key: "intermediate",
      title: t("p2.home.levelIntermediateTitle"),
      goal: t("p2.home.levelIntermediateGoal"),
      desc: t("p2.home.levelIntermediateDesc"),
      topics: [t("p2.home.levelIntermediateTopic1"), t("p2.home.levelIntermediateTopic2"), t("p2.home.levelIntermediateTopic3")],
    },
    {
      key: "advanced",
      title: t("p2.home.levelAdvancedTitle"),
      goal: t("p2.home.levelAdvancedGoal"),
      desc: t("p2.home.levelAdvancedDesc"),
      topics: [t("p2.home.levelAdvancedTopic1"), t("p2.home.levelAdvancedTopic2"), t("p2.home.levelAdvancedTopic3")],
    },
  ];

  return (
    <section id="levels" className="scroll-mt-20 bg-slate-50 py-16 md:py-24">
      <div className="mx-auto max-w-6xl px-4">
        <Reveal className="text-center">
          <h2 className="break-keep text-2xl font-bold text-slate-800 md:text-3xl">{t("p2.home.levelTitle")}</h2>
          <p className="mt-4 break-keep text-base text-slate-600">
            {t("p2.home.levelDesc")}
          </p>
        </Reveal>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {LEVELS.map((lv, i) => (
            <Reveal key={lv.key} delay={i * 70}>
              <div className="flex h-full flex-col rounded-2xl border border-slate-100 bg-white p-7 shadow-sm">
                <h3 className="text-lg font-bold text-slate-800">{lv.title}</h3>
                <p className="mt-1 text-sm font-semibold text-blue-700">{lv.goal}</p>
                <p className="mt-3 break-keep text-sm leading-relaxed text-slate-600">{lv.desc}</p>
                <ul className="mt-4 space-y-2">
                  {lv.topics.map((topic) => (
                    <li key={topic} className="flex items-center gap-2 text-sm text-slate-600">
                      <span className="h-1.5 w-1.5 rounded-full bg-blue-300" />
                      {topic}
                    </li>
                  ))}
                </ul>
                <div className="mt-6 flex-1" />
                <Link to="/games">
                  <Button
                    variant="outline"
                    className="w-full rounded-xl border-blue-200 text-blue-700 hover:bg-blue-50"
                  >
                    {t("p2.home.levelStart")}
                  </Button>
                </Link>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}