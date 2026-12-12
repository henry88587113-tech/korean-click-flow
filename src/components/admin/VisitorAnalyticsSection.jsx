import React, { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Globe, Loader2, AlertCircle, Database } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAdminVisitorAnalytics, fetchUserDetail } from "@/hooks/useAdminVisitorAnalytics";
import MemberDetailSheet from "@/components/admin/MemberDetailSheet";
import VisitorAnalyticsToolbar from "@/components/admin/visitor-analytics/VisitorAnalyticsToolbar";
import LiveVisitorCards from "@/components/admin/visitor-analytics/LiveVisitorCards";
import CoreMetricsCards from "@/components/admin/visitor-analytics/CoreMetricsCards";
import VisitorTrendCharts from "@/components/admin/visitor-analytics/VisitorTrendCharts";
import PopularPagesSection from "@/components/admin/visitor-analytics/PopularPagesSection";
import ReferrerAnalyticsSection from "@/components/admin/visitor-analytics/ReferrerAnalyticsSection";
import CountryDeviceSection from "@/components/admin/visitor-analytics/CountryDeviceSection";
import CurrentVisitorsSection from "@/components/admin/visitor-analytics/CurrentVisitorsSection";
import VisitorDetailDialog from "@/components/admin/visitor-analytics/VisitorDetailDialog";
import TodayFunnelSection from "@/components/admin/visitor-analytics/TodayFunnelSection";
import RecentSessionsSection from "@/components/admin/visitor-analytics/RecentSessionsSection";
import MemberVisitSection from "@/components/admin/visitor-analytics/MemberVisitSection";
import AdConversionCards from "@/components/admin/visitor-analytics/AdConversionCards";
import AdCampaignFunnelSection from "@/components/admin/visitor-analytics/AdCampaignFunnelSection";
import { useSignupAttributions } from "@/hooks/useSignupAttributions";
import { computeAdConversionStats, computeCampaignFunnel } from "@/lib/attributionStats";
import {
  DEFAULT_TIMEZONE, computePeriodRange, dedupLiveVisitors, computeLiveStats,
  computeCoreMetrics, computeDailyTrend, computeHourlyTrend, computeWeekdayTrend,
  computeNewReturningTrend, computePopularPages, computeReferrerAnalytics,
  computeCountryDevice, computeFunnel, filterSessions,
} from "@/lib/visitorAnalyticsStats";

const DEFAULT_PERIOD = { preset: "30", from: "", to: "" };
const DEFAULT_FILTERS = { auth: "all", role: "all", country: "all", device: "all", referrer: "all", page: "all" };

export default function VisitorAnalyticsSection() {
  const [period, setPeriod] = useState(DEFAULT_PERIOD);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [excludeAdminLive, setExcludeAdminLive] = useState(false);
  const [excludeAdminPages, setExcludeAdminPages] = useState(false);
  const [selectedVisitor, setSelectedVisitor] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [memberDetail, setMemberDetail] = useState(null);
  const [memberSheetOpen, setMemberSheetOpen] = useState(false);

  const periodRange = useMemo(
    () => computePeriodRange(period.preset, period.from, period.to, DEFAULT_TIMEZONE),
    [period]
  );
  const { sessions, presence, learningSessions, loading, error, entityNotReady, refetch, lastUpdated } = useAdminVisitorAnalytics(periodRange);
  const { attributions: signupAttributions, events: attributionEvents } = useSignupAttributions(periodRange);

  const liveList = useMemo(() => dedupLiveVisitors(presence), [presence]);
  const liveStats = useMemo(() => computeLiveStats(liveList), [liveList]);
  const filteredSessions = useMemo(() => filterSessions(sessions, filters), [sessions, filters]);
  const coreMetrics = useMemo(() => computeCoreMetrics(filteredSessions, periodRange, DEFAULT_TIMEZONE), [filteredSessions, periodRange]);
  const dailyTrend = useMemo(() => computeDailyTrend(filteredSessions, periodRange, DEFAULT_TIMEZONE), [filteredSessions, periodRange]);
  const hourlyTrend = useMemo(() => computeHourlyTrend(filteredSessions, periodRange, DEFAULT_TIMEZONE), [filteredSessions, periodRange]);
  const weekdayTrend = useMemo(() => computeWeekdayTrend(filteredSessions, periodRange, DEFAULT_TIMEZONE), [filteredSessions, periodRange]);
  const newReturning = useMemo(() => computeNewReturningTrend(filteredSessions, periodRange, DEFAULT_TIMEZONE), [filteredSessions, periodRange]);
  const popularPages = useMemo(() => computePopularPages(filteredSessions, periodRange, DEFAULT_TIMEZONE, excludeAdminPages), [filteredSessions, periodRange, excludeAdminPages]);
  const referrerAnalytics = useMemo(() => computeReferrerAnalytics(filteredSessions, periodRange), [filteredSessions, periodRange]);
  const countryDevice = useMemo(() => computeCountryDevice(filteredSessions, periodRange), [filteredSessions, periodRange]);
  const funnel = useMemo(() => computeFunnel(sessions, learningSessions, DEFAULT_TIMEZONE), [sessions, learningSessions]);
  const adStats = useMemo(() => computeAdConversionStats(sessions, signupAttributions, periodRange), [sessions, signupAttributions, periodRange]);
  const campaignFunnel = useMemo(() => computeCampaignFunnel(sessions, attributionEvents, signupAttributions, periodRange), [sessions, attributionEvents, signupAttributions, periodRange]);

  const handleRowClick = (v) => { setSelectedVisitor(v); setDetailOpen(true); };
  const handleSelectMember = async (userId) => {
    setDetailOpen(false);
    const u = await fetchUserDetail(userId);
    setMemberDetail(u ? { ...u, id: userId } : { id: userId });
    setMemberSheetOpen(true);
  };

  const renderPastAnalytics = () => {
    if (entityNotReady)
      return (
        <Card><CardContent className="flex flex-col items-center py-12">
          <Database className="h-8 w-8 text-amber-400" />
          <p className="mt-3 text-sm text-amber-600">방문 이력 기능은 Publish 후 활성화됩니다.</p>
          <Button onClick={refetch} variant="outline" className="mt-4 h-10">다시 시도</Button>
        </CardContent></Card>
      );
    if (loading)
      return (
        <Card><CardContent className="flex items-center gap-2 py-12 text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin" /><span className="text-sm">방문자 데이터를 불러오는 중...</span>
        </CardContent></Card>
      );
    if (error)
      return (
        <Card><CardContent className="flex flex-col items-center py-12">
          <AlertCircle className="h-8 w-8 text-red-400" />
          <p className="mt-3 text-sm text-red-600">데이터를 불러오지 못했습니다.</p>
          <Button onClick={refetch} variant="outline" className="mt-4 h-10">다시 불러오기</Button>
        </CardContent></Card>
      );
    if (sessions.length === 0)
      return (
        <Card><CardContent className="flex flex-col items-center py-12">
          <Globe className="h-8 w-8 text-slate-300" />
          <p className="mt-3 text-sm text-slate-500">아직 방문 이력이 없습니다.</p>
          <p className="mt-1 text-xs text-slate-400">방문자가 접속하면 분석 데이터가 표시됩니다.</p>
        </CardContent></Card>
      );
    return (
      <>
        <CoreMetricsCards m={coreMetrics} />
        <AdConversionCards stats={adStats} />
        <VisitorTrendCharts daily={dailyTrend} hourly={hourlyTrend} weekday={weekdayTrend} newReturning={newReturning} />
        <div className="grid gap-4 lg:grid-cols-2">
          <PopularPagesSection pages={popularPages} excludeAdmin={excludeAdminPages} onToggleExcludeAdmin={() => setExcludeAdminPages(!excludeAdminPages)} />
          <ReferrerAnalyticsSection referrers={referrerAnalytics} />
        </div>
        <AdCampaignFunnelSection rows={campaignFunnel} />
        <CountryDeviceSection data={countryDevice} />
        <TodayFunnelSection funnel={funnel} />
        <RecentSessionsSection sessions={filteredSessions} />
      </>
    );
  };

  return (
    <div className="space-y-5">
      <Card className="border-slate-200">
        <CardHeader><CardTitle className="flex items-center gap-2 text-slate-800"><Globe className="h-5 w-5 text-blue-600" />방문자 분석</CardTitle></CardHeader>
        <CardContent>
          <VisitorAnalyticsToolbar period={period} onPeriodChange={setPeriod} filters={filters} onFiltersChange={setFilters} onRefresh={refetch} lastUpdated={lastUpdated} />
        </CardContent>
      </Card>
      <LiveVisitorCards liveStats={liveStats} />
      {renderPastAnalytics()}
      <CurrentVisitorsSection liveList={liveList} onRowClick={handleRowClick} excludeAdmin={excludeAdminLive} onToggleExcludeAdmin={() => setExcludeAdminLive(!excludeAdminLive)} />
      <MemberVisitSection sessions={sessions} />
      <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-4 py-3 text-xs text-slate-500">
        <Database className="h-4 w-4 shrink-0" />
        <span>VisitorSession 데이터 보존 기간: 365일 권장. 자동 삭제는 미실행. 현재 Entity 직접 조회 방식 — 세션 데이터 약 2,000건 이상 시 Backend 집계 권장.</span>
      </div>
      <VisitorDetailDialog visitor={selectedVisitor} open={detailOpen} onOpenChange={setDetailOpen} sessions={sessions} learningSessions={learningSessions} onSelectMember={handleSelectMember} />
      <MemberDetailSheet member={memberDetail} open={memberSheetOpen} onOpenChange={setMemberSheetOpen} />
    </div>
  );
}