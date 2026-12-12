import { Link } from "react-router-dom";
import { Dumbbell, TrendingUp, Trophy, Swords, ArrowRight } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

// BattleLingo — 기존 공개 BattleLingo 섹션(homeLanding.battle*) 문구와
// 공식 랜딩(/rankings)만 재사용한다. BattleLingo component/function은 수정하지 않는다.
const STEPS = [
  { icon: Dumbbell, labelKey: "homeLanding.battleTrain" },
  { icon: TrendingUp, labelKey: "homeLanding.battleScore" },
  { icon: Trophy, labelKey: "homeLanding.battleRank" },
  { icon: Swords, labelKey: "homeLanding.battleCompete" },
];

export default function AboutBattleLingo() {
  const { t } = useI18n();

  return (
    <section className="bg-gradient-to-b from-white to-purple-50/70 py-14 md:py-20">
      <div className="mx-auto max-w-6xl px-4">
        <div className="mx-auto max-w-4xl rounded-3xl border border-indigo-100 bg-white p-8 text-center shadow-sm md:p-12">
          <h2 className="break-keep text-2xl font-extrabold text-slate-800 md:text-3xl">
            {t("p5.about.battleTitle")}
          </h2>
          <p className="mx-auto mt-4 max-w-2xl break-keep text-sm leading-relaxed text-slate-600 md:text-base">
            {t("p5.about.battleDesc")}
          </p>

          {/* 단계 플로우 — 기존 공개 문구 재사용 */}
          <div className="mt-8 flex flex-col items-stretch gap-3 md:flex-row md:items-center md:justify-center md:gap-2">
            {STEPS.map((s, i) => {
              const Icon = s.icon;
              return (
                <div key={i} className="flex items-center gap-2 md:gap-1">
                  <div className="flex flex-1 items-center gap-3 rounded-2xl bg-indigo-50 px-5 py-4 md:flex-none">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="break-keep text-sm font-bold text-indigo-900">{t(s.labelKey)}</span>
                  </div>
                  {i < STEPS.length - 1 && (
                    <span className="hidden text-xl text-indigo-300 md:inline" aria-hidden="true">→</span>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-8">
            <Link
              to="/rankings"
              className="inline-flex items-center gap-2 rounded-xl border-2 border-indigo-200 bg-white px-6 py-3 text-base font-bold text-indigo-700 transition hover:bg-indigo-50"
            >
              <Trophy className="h-5 w-5" aria-hidden="true" />
              {t("homeLanding.battleRankCta")}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}