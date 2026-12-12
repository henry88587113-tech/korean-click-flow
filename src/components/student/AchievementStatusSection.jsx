import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  CheckCircle2,
  Calendar,
  CalendarDays,
  Clock,
  FileText,
  Target,
  Trophy,
  Medal,
} from "lucide-react";
import { getRankingKeyLabel } from "@/lib/rankingUtils";
import {
  formatNumberWithCommas,
  formatDuration,
  formatDateTime,
} from "@/lib/learningStatsUtils";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 학습 성취 현황.
 * - 본인 LearningSession 공통 집계(summary) 기반: 완료 게임/학습일/연속일/학습시간/문제/정확도/최근학습일.
 * - 종합 랭킹 점수·게임별 최고점: ranking(useMyRanking) 전달.
 * - 학생증·수료증 발급 준비 상태는 StudentIdStatusSection(별도)에서 "기준 준비 중" 유지.
 *
 * Props: { summary, ranking }
 * summary: computeStudentSummary 결과. ranking: useMyRanking 반환의 ranking.
 */
export default function AchievementStatusSection({ summary, ranking }) {
  const { t } = useI18n();
  const s = summary || {};
  const comprehensiveScore = ranking?.myRank?.comprehensiveScore || 0;
  const bestRecords = ranking?.myBestRecords || [];

  const cards = [
    { label: t("p4.achievement.completedGames"), value: `${formatNumberWithCommas(s.completedGames ?? 0)}${t("p4.summary.count")}`, icon: CheckCircle2, accent: "text-emerald-600 bg-emerald-50" },
    { label: t("p4.achievement.learningDays"), value: `${formatNumberWithCommas(s.learningDays ?? 0)}${t("p4.summary.days")}`, icon: Calendar, accent: "text-blue-600 bg-blue-50" },
    { label: t("p4.achievement.currentStreak"), value: `${s.currentStreak ?? 0}${t("p4.summary.days")}`, icon: CalendarDays, accent: "text-amber-600 bg-amber-50" },
    { label: t("p4.achievement.totalLearningTime"), value: formatDuration(s.totalActiveSeconds ?? 0), icon: Clock, accent: "text-purple-600 bg-purple-50" },
    { label: t("p4.achievement.totalQuestions"), value: `${formatNumberWithCommas(s.totalQuestions ?? 0)}${t("p4.summary.count")}`, icon: FileText, accent: "text-amber-600 bg-amber-50" },
    { label: t("p4.achievement.averageAccuracy"), value: `${s.averageAccuracy ?? 0}%`, icon: Target, accent: "text-rose-600 bg-rose-50" },
    { label: t("p4.achievement.comprehensiveScore"), value: `${formatNumberWithCommas(comprehensiveScore)}${t("p4.ranking.score")}`, icon: Trophy, accent: "text-amber-600 bg-amber-50" },
  ];

  return (
    <Card className="border-blue-100">
      <CardHeader>
        <CardTitle className="text-slate-800">{t("p4.achievement.title")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {cards.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.label} className="rounded-xl border border-slate-100 bg-white p-4">
                <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${item.accent}`}>
                  <Icon className="h-4 w-4" />
                </span>
                <p className="mt-2.5 text-xs font-medium text-slate-500">{item.label}</p>
                <p className="mt-0.5 text-base font-bold text-slate-800">{item.value}</p>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between rounded-lg bg-slate-50 px-4 py-3">
          <span className="text-sm font-medium text-slate-500">{t("p4.achievement.lastLearningDay")}</span>
          <span className="text-sm font-bold text-slate-700">
            {s.lastLearningAt ? formatDateTime(s.lastLearningAt) : t("p4.ranking.noRecord")}
          </span>
        </div>

        {bestRecords.length > 0 && (
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-700">
              <Medal className="h-4 w-4 text-amber-500" />
              {t("p4.achievement.bestScores")}
            </h3>
            <div className="mt-3 space-y-2">
              {bestRecords.map((record, index) => (
                <div
                  key={record.rankingKey || index}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-white px-4 py-2.5"
                >
                  <span className="text-sm font-medium text-slate-700">
                    {getRankingKeyLabel(record.rankingKey)}
                  </span>
                  <span className="text-sm font-bold text-amber-600">
                    {Number(record.rankingPoints || 0).toLocaleString("ko-KR")}{t("p4.ranking.score")}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}