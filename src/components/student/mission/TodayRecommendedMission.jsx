import React from "react";
import { Link } from "react-router-dom";
import { Sparkles, ChevronRight } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 오늘의 추천 미션.
 * 남은 비율이 가장 작은 미완료(비게이트) 미션을 자동 추천.
 * 엔진 missingRequirements에서만 선별 — 별도 계산 금지.
 */
export default function TodayRecommendedMission({ eligibility, missionLinks }) {
  const { t } = useI18n();

  const LABELS = {
    signup: t("p4.studentCard.mission.signupName"),
    days180: t("p4.studentCard.mission.days180Name"),
    days30: t("p4.studentCard.mission.days30Name"),
    seconds: t("p4.studentCard.mission.secondsName"),
    games: t("p4.studentCard.mission.gamesName"),
    questions: t("p4.studentCard.mission.questionsName"),
    gameTypes: t("p4.studentCard.mission.gameTypesName"),
    accuracy: t("p4.studentCard.mission.accuracyName"),
    recentAccuracy: t("p4.studentCard.mission.recentAccuracyName"),
    profile: t("p4.profile.edit"),
    level: t("p4.level.myTest"),
  };

  const missing = (eligibility?.missingRequirements || []).filter(
    (r) =>
      r.key !== "gate" &&
      typeof r.target !== "boolean" &&
      r.current !== null &&
      r.current !== undefined
  );
  if (!missing.length) return null;

  let best = null;
  let bestRatio = Infinity;
  for (const r of missing) {
    const cur = Number(r.current);
    const tgt = Number(r.target);
    if (!Number.isFinite(cur) || !Number.isFinite(tgt) || tgt <= 0) continue;
    const ratio = cur / tgt;
    if (ratio < bestRatio) {
      bestRatio = ratio;
      best = r;
    }
  }
  if (!best) return null;

  const rem = Math.max(0, Number(best.target) - Number(best.current));
  const unit = best.unit || "";
  const label = LABELS[best.key] || best.label;
  const link = missionLinks?.[best.key];

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
      <div className="flex items-center gap-2 text-amber-700">
        <Sparkles className="h-4 w-4" />
        <span className="text-sm font-semibold">{t("p4.mission.todayRecommended")}</span>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-slate-700">
        {t("p4.mission.recommendedDesc", { label, target: best.target, unit, rem })}
      </p>
      {link && (
        <Link
          to={link.to}
          className="mt-2.5 inline-flex h-9 min-h-[44px] items-center gap-1 rounded-md bg-amber-500 px-3 text-xs font-medium text-white hover:bg-amber-600"
        >
          {link.label}
          <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  );
}