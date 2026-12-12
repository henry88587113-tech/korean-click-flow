import React from "react";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 난이도별 정확도 분해(표시 전용).
 * 엔진 difficultyBreakdown(beginner/intermediate/advanced) 그대로 표시.
 * 표본 부족(insufficient) 시 "판정할 기록이 부족합니다" 표시.
 */
export default function DifficultyAccuracySection({ breakdown }) {
  const { t } = useI18n();
  if (!breakdown) return null;

  const rows = [
    { label: `${t("p4.level.shortBeginner")} ${t("p4.ranking.accuracy")}`, stat: breakdown.beginner },
    { label: `${t("p4.level.shortIntermediate")} ${t("p4.ranking.accuracy")}`, stat: breakdown.intermediate },
    { label: `${t("p4.level.shortAdvanced")} ${t("p4.ranking.accuracy")}`, stat: breakdown.advanced },
  ];

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold text-slate-800">{t("p4.diffAccuracy.title") || t("p4.mission.difficultyAccuracy")}</h3>
      <p className="text-xs text-slate-500">
        {t("p4.studentCard.accuracyNote") || t("p4.diffAccuracy.note")}
      </p>
      <div className="grid gap-2 sm:grid-cols-3">
        {rows.map((r) => {
          const ins = r.stat.insufficient;
          return (
            <div key={r.label} className="rounded-lg border border-slate-100 bg-white p-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-700">{r.label}</span>
                <span className={`text-sm font-semibold ${ins ? "text-slate-400" : "text-slate-800"}`}>
                  {ins ? "—" : `${r.stat.accuracy}%`}
                </span>
              </div>
              <div className="mt-1.5 grid grid-cols-3 gap-1 text-[11px] text-slate-500">
                <span>{t("p4.mission.questionsCount")} {r.stat.questions}</span>
                <span>{t("p4.mission.gamesCount")} {r.stat.games}</span>
                <span>{t("p4.mission.daysCount")} {r.stat.days}</span>
              </div>
              {ins && <p className="mt-1 text-[11px] text-amber-500">{t("p4.mission.insufficientSamples")}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}