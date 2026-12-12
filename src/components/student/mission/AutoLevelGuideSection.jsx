import React from "react";
import { Award, Lock } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 자동 한국어 레벨 안내(표시 전용).
 * 엔진 autoLevelGuide(currentLevel/highestDifficulty/nextLevelCandidate/missingForNext) 그대로 표시.
 * 인증시험 미구현 → certificationTestReady=false, missingForNext에 "학생증 인증시험(준비 중)" 포함.
 */
export default function AutoLevelGuideSection({ guide }) {
  const { t } = useI18n();
  if (!guide) return null;

  const DIFF_LABEL = {
    beginner: t("p4.level.shortBeginner"),
    intermediate: t("p4.level.shortIntermediate"),
    advanced: t("p4.level.shortAdvanced"),
  };

  return (
    <div className="rounded-xl border border-indigo-100 bg-indigo-50/30 p-4">
      <div className="flex items-center gap-2 text-indigo-700">
        <Award className="h-4 w-4" />
        <h3 className="text-sm font-semibold">{t("p4.autoLevel.title") || t("p4.level.myTest")}</h3>
      </div>
      <p className="mt-1 text-xs text-slate-500">
        {t("p4.autoLevel.desc") || t("p4.autoLevel.description")}
      </p>
      <div className="mt-3 space-y-2 text-sm">
        <div className="flex items-center justify-between">
          <span className="text-slate-500">{t("p4.autoLevel.currentLevel") || t("p4.level.currentRegistered")}</span>
          <span className="font-semibold text-slate-800">{guide.currentLevel || t("p4.autoLevel.notJudged")}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">{t("p4.autoLevel.highestDifficulty")}</span>
          <span className="font-medium text-slate-700">
            {guide.highestDifficulty ? DIFF_LABEL[guide.highestDifficulty] || guide.highestDifficulty : t("common.none")}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">{t("p4.autoLevel.nextCandidate")}</span>
          <span className="font-medium text-indigo-600">{guide.nextLevelCandidate || "—"}</span>
        </div>
      </div>
      {guide.missingForNext && guide.missingForNext.length > 0 && (
        <div className="mt-3 rounded-lg bg-white/70 p-3">
          <p className="text-xs font-medium text-slate-600">{t("p4.autoLevel.missingForNext")}</p>
          <ul className="mt-1.5 space-y-1">
            {guide.missingForNext.map((m, i) => (
              <li key={i} className="flex items-center gap-1.5 text-xs text-slate-500">
                <Lock className="h-3 w-3 shrink-0 text-slate-400" />
                {m}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}