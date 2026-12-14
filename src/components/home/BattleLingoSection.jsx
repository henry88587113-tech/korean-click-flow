import { Link } from "react-router-dom";
import { Dumbbell, TrendingUp, Trophy, Swords, ArrowRight } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

// 모든 UI 문구는 공식 i18n(homeLanding.battle*)로 표시한다.
const STEPS = [
  { icon: "train", labelKey: "homeLanding.battleTrain" },
  { icon: "score", labelKey: "homeLanding.battleScore" },
  { icon: "rank", labelKey: "homeLanding.battleRank" },
  { icon: "compete", labelKey: "homeLanding.battleCompete" },
];

const ICONS = {
  train: Dumbbell,
  score: TrendingUp,
  rank: Trophy,
  compete: Swords,
};

export default function BattleLingoSection() {
  const { t } = useI18n();

  return (
    <section className="bg-gradient-to-br from-indigo-700 via-purple-700 to-indigo-900 py-14 md:py-20">
      <div className="mx-auto max-w-5xl px-4 text-center">
        <h2 className="break-keep text-2xl font-extrabold text-white md:text-4xl">
          {t("homeLanding.battleTitle")}
        </h2>
        <p className="mx-auto mt-4 max-w-2xl break-keep text-base leading-relaxed text-indigo-100 md:text-lg">
          {t("homeLanding.battleSub")}
        </p>

        {/* 단계 플로우 */}
        <div className="mt-10 flex flex-col items-stretch gap-3 md:flex-row md:flex-wrap md:items-center md:justify-center md:gap-2">
          {STEPS.map((s, i) => {
            const Icon = ICONS[s.icon];
            return (
              <div key={i} className="flex items-center gap-3 md:gap-2">
                <div className="flex flex-1 items-center gap-3 rounded-2xl bg-white/15 px-5 py-4 backdrop-blur md:flex-none">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 text-white">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="break-keep text-sm font-bold text-white md:text-base">{t(s.labelKey)}</span>
                </div>
                {i < STEPS.length - 1 && (
                  <span className="hidden text-2xl text-indigo-300 md:inline">→</span>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-10">
          <Link to="/rankings">
            <button className="inline-flex items-center gap-2 rounded-2xl bg-white px-6 py-3 text-base font-bold text-indigo-700 shadow-lg transition hover:scale-105">
              <Trophy className="h-5 w-5" />
              {t("homeLanding.battleRankCta")}
              <ArrowRight className="h-4 w-4" />
            </button>
          </Link>
        </div>
      </div>
    </section>
  );
}