import React, { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RefreshCw, Loader2, AlertCircle } from "lucide-react";
import SignupTrendChart from "@/components/admin/overview/SignupTrendChart";
import LearningActivityChart from "@/components/admin/overview/LearningActivityChart";
import MemberCompositionSection from "@/components/admin/overview/MemberCompositionSection";
import TodayHourlyChart from "@/components/admin/overview/TodayHourlyChart";
import LiveVisitorList from "@/components/admin/overview/LiveVisitorList";
import TodayLearnerList from "@/components/admin/overview/TodayLearnerList";
import {
  computeSignupTrend,
  computeLearningActivity,
  computeMemberComposition,
  computeTodayHourly,
  computeLiveVisitors,
  computeTodayLearners,
} from "@/lib/adminOverviewUtils";

export default function AdminOverviewInsights({ membersData, overviewData }) {
  const members = membersData?.members || [];
  const users = useMemo(() => members.map((m) => m.user), [members]);
  const sessions = overviewData?.sessions || [];
  const presence = overviewData?.presence || [];

  const signup = useMemo(() => computeSignupTrend(users), [users]);
  const activity = useMemo(() => computeLearningActivity(sessions), [sessions]);
  const composition = useMemo(() => computeMemberComposition(members), [members]);
  const hourly = useMemo(() => computeTodayHourly(sessions), [sessions]);
  const liveVisitors = useMemo(() => computeLiveVisitors(presence, members), [presence, members]);
  const todayLearners = useMemo(() => computeTodayLearners(sessions, members), [sessions, members]);

  const initialLoading = overviewData?.loading && sessions.length === 0 && presence.length === 0;
  const showError = overviewData?.error && sessions.length === 0 && presence.length === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-800">운영 현황 시각화</h2>
        <div className="flex items-center gap-3">
          {overviewData?.lastUpdated && (
            <span className="text-xs text-slate-500">
              마지막 갱신: {overviewData.lastUpdated.toLocaleTimeString("ko-KR")}
            </span>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => overviewData?.refetch?.()}
            disabled={overviewData?.refreshing}
            className="h-9"
          >
            {overviewData?.refreshing ? (
              <Loader2 className="mr-1 h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="mr-1 h-4 w-4" />
            )}
            새로고침
          </Button>
        </div>
      </div>

      {showError ? (
        <Card className="border-red-200">
          <CardContent className="flex flex-col items-start gap-3 p-6">
            <div className="flex items-center gap-2 text-red-600">
              <AlertCircle className="h-5 w-5" />
              <span className="text-sm font-medium">현황 데이터를 불러오지 못했습니다.</span>
            </div>
            <Button variant="outline" size="sm" onClick={() => overviewData?.refetch?.()}>
              <RefreshCw className="mr-1 h-4 w-4" /> 다시 시도
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <SignupTrendChart data={signup} loading={initialLoading} />
            <LearningActivityChart data={activity} loading={initialLoading} />
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <MemberCompositionSection data={composition} loading={initialLoading} />
            <TodayHourlyChart data={hourly} loading={initialLoading} />
          </div>
          <LiveVisitorList visitors={liveVisitors} loading={initialLoading} />
          <TodayLearnerList learners={todayLearners} loading={initialLoading} />
        </>
      )}
    </div>
  );
}