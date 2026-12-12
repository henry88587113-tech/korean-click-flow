import React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Trophy, CheckCircle2, Target, FileText, Loader2, Clock, Calendar } from "lucide-react";
import {
  formatNumberWithCommas,
  formatDuration,
  formatDateTime,
} from "@/lib/learningStatsUtils";
import { useI18n } from "@/i18n/I18nContext";

export default function LearningSummaryCards({ stats, loading }) {
  const { t } = useI18n();
  if (loading && !stats) {
    return (
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Card key={i} className="border-blue-100">
            <CardContent className="p-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100">
                <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
              </div>
              <p className="mt-3 text-xs font-medium text-slate-400">{t("p4.mypage.loading")}</p>
              <p className="mt-1 text-lg font-bold text-slate-300">—</p>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  const cards = [
    {
      label: t("p4.summary.totalLearningPoints"),
      value: `${formatNumberWithCommas(stats?.totalLearningPoints ?? 0)}${t("p4.summary.points")}`,
      icon: Trophy,
      accent: "text-amber-600 bg-amber-50",
    },
    {
      label: t("p4.summary.completedGames"),
      value: `${formatNumberWithCommas(stats?.completedGames ?? 0)}${t("p4.summary.count")}`,
      icon: CheckCircle2,
      accent: "text-emerald-600 bg-emerald-50",
    },
    {
      label: t("p4.summary.averageAccuracy"),
      value: `${stats?.averageAccuracy ?? 0}%`,
      icon: Target,
      accent: "text-blue-600 bg-blue-50",
    },
    {
      label: t("p4.summary.totalQuestions"),
      value: `${formatNumberWithCommas(stats?.totalQuestions ?? 0)}${t("p4.summary.count")}`,
      icon: FileText,
      accent: "text-purple-600 bg-purple-50",
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} className="border-blue-100">
              <CardContent className="p-5">
                <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${item.accent}`}>
                  <Icon className="h-5 w-5" />
                </span>
                <p className="mt-3 text-xs font-medium text-slate-500">{item.label}</p>
                <p className="mt-1 text-lg font-bold text-slate-800">{item.value}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* 추가 통계 */}
      <Card className="border-blue-100">
        <CardContent className="p-5">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <ExtraStat label={t("p4.summary.totalCorrect")} value={`${formatNumberWithCommas(stats?.totalCorrect ?? 0)}${t("p4.summary.count")}`} />
            <ExtraStat label={t("p4.summary.totalWrong")} value={`${formatNumberWithCommas(stats?.totalWrong ?? 0)}${t("p4.summary.count")}`} />
            <ExtraStat
              icon={Clock}
              label={t("p4.summary.totalLearningTime")}
              value={formatDuration(stats?.totalActiveSeconds ?? 0)}
            />
            <ExtraStat
              icon={Calendar}
              label={t("p4.summary.lastLearningDay")}
              value={stats?.lastLearningAt ? formatDateTime(stats.lastLearningAt) : t("p4.mypage.noData")}
            />
          </div>
          <div className="mt-4 rounded-lg bg-slate-50 px-4 py-2.5 text-center">
            <span className="text-xs font-medium text-slate-500">{t("p4.summary.rankingReflected")}: </span>
            <span className="text-xs font-bold text-slate-400">{t("p4.summary.notYet")}</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ExtraStat({ label, value, icon: Icon = undefined }) {
  return (
    <div className="flex items-center gap-2">
      {Icon && (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100">
          <Icon className="h-4 w-4 text-slate-400" />
        </span>
      )}
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <p className="truncate text-sm font-bold text-slate-700">{value}</p>
      </div>
    </div>
  );
}