import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "@/i18n/I18nContext";
import { loadRewards, subscribeRewards, getWeeklyXp } from "@/lib/rewards";

/**
 * 🏆 학습 보상 입구 배너 (2026-12-28) — 홈에서 #/rewards 로 가는 큰 버튼.
 *   연속 출석 불꽃 · 학습 별 · 이번 주 XP 를 실시간(localStorage 이벤트)으로 보여 준다.
 *   별·불꽃·XP 는 비환전·꾸미기 전용.
 */
export default function HomeRewardsBanner() {
  const { t } = useI18n();
  const [rewards, setRewards] = useState(() => loadRewards());

  useEffect(() => subscribeRewards(setRewards), []);

  const weeklyXp = getWeeklyXp(rewards);

  return (
    <section data-testid="home-rewards-banner" className="mx-auto w-full max-w-6xl px-4 py-3">
      <Link
        to="/rewards"
        className="flex flex-col gap-3 rounded-3xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 via-orange-50 to-rose-50 p-4 shadow-sm transition hover:shadow-md sm:flex-row sm:items-center sm:justify-between sm:p-5"
      >
        <div className="min-w-0">
          <p className="break-keep text-base font-black text-slate-900 sm:text-lg">{t("p22.rewards.homeTitle")}</p>
          <p className="mt-1 break-keep text-xs font-semibold text-slate-600 sm:text-sm">
            {t("p22.rewards.homeDesc")}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-white px-2.5 py-1 text-xs font-black text-orange-700 ring-1 ring-orange-200">
            🔥 {rewards.streak}
          </span>
          <span className="rounded-full bg-white px-2.5 py-1 text-xs font-black text-amber-700 ring-1 ring-amber-200">
            ★ {rewards.stars}
          </span>
          <span className="rounded-full bg-white px-2.5 py-1 text-xs font-black text-indigo-700 ring-1 ring-indigo-200">
            ⚡ {weeklyXp}
          </span>
          <span className="rounded-full bg-slate-900 px-3 py-2 text-xs font-black text-white sm:text-sm">
            {t("p22.rewards.homeCta")} →
          </span>
        </div>
      </Link>
    </section>
  );
}
