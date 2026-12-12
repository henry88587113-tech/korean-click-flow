import React, { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BarChart3 } from "lucide-react";
import ActivityFilters from "@/components/student/activity/ActivityFilters";
import ActivitySummaryCards from "@/components/student/activity/ActivitySummaryCards";
import SevenDayTimeChart from "@/components/student/activity/SevenDayTimeChart";
import ThirtyDayHeatmap from "@/components/student/activity/ThirtyDayHeatmap";
import GameTimeDistribution from "@/components/student/activity/GameTimeDistribution";
import AccuracyTrendChart from "@/components/student/activity/AccuracyTrendChart";
import {
  normalizeCompletedSessions,
  applyActivityFilters,
  buildGameTypeOptions,
  computeActivitySummary,
  DEFAULT_TIMEZONE,
} from "@/lib/learningActivityStats";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 학생 학습 활동 분석 섹션 (growth 탭).
 * - 상위에서 로드한 sessions(useMyLearningStats) 재사용 (추가 조회 없음).
 * - 필터(기간/진행방식/게임)는 클라이언트에서 적용.
 * - 요약 카드는 전체 completed 기준 고정 시간창, 그래프는 필터 적용 결과 사용.
 */
export default function LearningActivitySection({ sessions }) {
  const { t } = useI18n();
  const [filters, setFilters] = useState({ range: 30, mode: "all", gameType: "all" });

  const completed = useMemo(() => normalizeCompletedSessions(sessions), [sessions]);
  const gameOptions = useMemo(() => buildGameTypeOptions(completed), [completed]);
  const filtered = useMemo(
    () => applyActivityFilters(completed, filters, DEFAULT_TIMEZONE),
    [completed, filters]
  );
  const summary = useMemo(
    () => computeActivitySummary(completed, DEFAULT_TIMEZONE),
    [completed]
  );

  return (
    <Card className="border-blue-100">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-slate-800">
          <BarChart3 className="h-5 w-5 text-blue-600" />
          {t("p4.activity.title")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <ActivityFilters filters={filters} onChange={setFilters} gameOptions={gameOptions} />
        <ActivitySummaryCards summary={summary} />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <SevenDayTimeChart sessions={filtered} timezone={DEFAULT_TIMEZONE} />
          <ThirtyDayHeatmap sessions={filtered} timezone={DEFAULT_TIMEZONE} />
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <GameTimeDistribution sessions={filtered} />
          <AccuracyTrendChart sessions={filtered} />
        </div>
      </CardContent>
    </Card>
  );
}