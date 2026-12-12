import React, { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Activity, Loader2, AlertCircle, RotateCcw, Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAdminLearningActivity } from "@/hooks/useAdminLearningActivity";
import ActivityAnalyticsFilters from "@/components/admin/learning-activity/ActivityAnalyticsFilters";
import AnalyticsSummaryCards from "@/components/admin/learning-activity/AnalyticsSummaryCards";
import WeekdayStatsCard from "@/components/admin/learning-activity/WeekdayStatsCard";
import HourlyStatsCard from "@/components/admin/learning-activity/HourlyStatsCard";
import StudentActivityTable from "@/components/admin/learning-activity/StudentActivityTable";
import StudentActivityDetailDialog from "@/components/admin/learning-activity/StudentActivityDetailDialog";
import {
  normalizeCompletedSessions,
  buildGameTypeOptions,
  buildCountryOptions,
  filterStudentRows,
  sortStudentRows,
  DEFAULT_TIMEZONE,
} from "@/lib/learningActivityStats";
import {
  buildUnifiedActivity,
  filterRowsBySource,
  filterRowsByDateRange,
  buildUnifiedStudentRows,
  computeUnifiedActivitySummary,
  toChartSessions,
  SOURCE_GAME,
} from "@/lib/unifiedLearningActivity";
import { buildExtraLearningRows } from "@/lib/adminExtraLearningSources";
import { normalizeGameType } from "@/lib/learningStatsUtils";
import { exportStudentActivityCsv } from "@/lib/studentActivityCsv";

const DEFAULT_FILTERS = {
  source: "all",
  dateFrom: "",
  dateTo: "",
  mode: "all",
  difficulty: "all",
  gameType: "all",
  country: "all",
  studentQuery: "",
};

const MIN_WINDOW_DAYS = 92;

/** 게임 전용 필터(진행방식/난이도/게임 종류) — 듣기 행에는 적용하지 않는다. */
function gameRowMatches(row, filters) {
  if (filters.mode !== "all" && row.sessionMode !== filters.mode) return false;
  if (filters.difficulty !== "all" && row.difficulty !== filters.difficulty) return false;
  if (filters.gameType !== "all") {
    const target = filters.gameType;
    if (!row.gameTypes.some((g) => normalizeGameType(g) === target)) return false;
  }
  return true;
}

/** 관리자 학습 활동 분석 (게임 + 듣고 따라 말하기 통합, 읽기 전용). */
export default function LearningActivityAnalyticsSection() {
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [sortKey, setSortKey] = useState("time");
  const [detailUser, setDetailUser] = useState(null);

  // 시작일 필터가 조회 창보다 과거면 창을 넓힌다(기본 92일).
  const windowDays = useMemo(() => {
    if (!filters.dateFrom) return MIN_WINDOW_DAYS;
    const startMs = new Date(`${filters.dateFrom}T00:00:00+09:00`).getTime();
    if (!Number.isFinite(startMs)) return MIN_WINDOW_DAYS;
    const diff = Math.ceil((Date.now() - startMs) / 86400000) + 2;
    return Math.min(730, Math.max(MIN_WINDOW_DAYS, diff));
  }, [filters.dateFrom]);

  const {
    sessions,
    listenSessions,
    textbookSessions,
    examAttempts,
    userInfoMap,
    loading,
    refreshing,
    error,
    refetch,
  } = useAdminLearningActivity({ windowDays });

  const completed = useMemo(() => normalizeCompletedSessions(sessions), [sessions]);
  const gameOptions = useMemo(() => buildGameTypeOptions(completed), [completed]);
  const countryOptions = useMemo(() => buildCountryOptions(userInfoMap), [userInfoMap]);

  const unifiedRows = useMemo(
    () => buildUnifiedActivity({ gameSessions: sessions, listenSessions }),
    [sessions, listenSessions]
  );

  // 일반교재 읽기 / 시험·레벨테스트 — 기존 게임·듣기 지표·차트에는 넣지 않고
  // 학생별 '최근 학습일'과 별도 항목(교재 시간·시험 응시)에만 반영한다.
  const extraRows = useMemo(
    () => buildExtraLearningRows({ textbookSessions, examAttempts, timezone: DEFAULT_TIMEZONE }).rows,
    [textbookSessions, examAttempts]
  );
  const filteredExtraRows = useMemo(() => {
    let rows = filterRowsByDateRange(extraRows, filters.dateFrom, filters.dateTo);
    if (filters.country !== "all") {
      rows = rows.filter((r) => (userInfoMap[r.ownerUserId]?.country_code || "") === filters.country);
    }
    return rows;
  }, [extraRows, filters.dateFrom, filters.dateTo, filters.country, userInfoMap]);

  const filteredRows = useMemo(() => {
    let rows = filterRowsBySource(unifiedRows, filters.source);
    rows = filterRowsByDateRange(rows, filters.dateFrom, filters.dateTo);
    if (filters.mode !== "all" || filters.difficulty !== "all" || filters.gameType !== "all") {
      rows = rows.filter((r) => r.source === SOURCE_GAME && gameRowMatches(r, filters));
    }
    if (filters.country !== "all") {
      rows = rows.filter((r) => (userInfoMap[r.ownerUserId]?.country_code || "") === filters.country);
    }
    return rows;
  }, [unifiedRows, filters, userInfoMap]);

  const summary = useMemo(
    () => computeUnifiedActivitySummary(filteredRows, DEFAULT_TIMEZONE),
    [filteredRows]
  );

  const chartSessions = useMemo(() => toChartSessions(filteredRows), [filteredRows]);

  const allRows = useMemo(
    () =>
      buildUnifiedStudentRows(filteredRows, {
        userInfoMap,
        timezone: DEFAULT_TIMEZONE,
        extraRows: filteredExtraRows,
      }),
    [filteredRows, filteredExtraRows, userInfoMap]
  );
  const rows = useMemo(
    () => sortStudentRows(filterStudentRows(allRows, filters.studentQuery), sortKey),
    [allRows, filters.studentQuery, sortKey]
  );

  const detailRows = useMemo(() => {
    if (!detailUser) return [];
    return filteredRows.filter((r) => (r.ownerUserId || "") === detailUser.userId);
  }, [detailUser, filteredRows]);
  const detailUserInfo = detailUser
    ? { nickname: detailUser.nickname, email: detailUser.email }
    : null;

  const handleExport = () => exportStudentActivityCsv(rows);

  const hasAnyData = unifiedRows.length > 0 || extraRows.length > 0;

  return (
    <div className="space-y-6">
      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-slate-800">
            <Activity className="h-5 w-5 text-blue-600" />
            학습 활동 분석
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <AlertCircle className="h-8 w-8 text-red-400" />
              <p className="mt-3 text-sm font-medium text-red-600">데이터를 불러오지 못했습니다.</p>
              <Button onClick={refetch} variant="outline" className="mt-4 h-10 rounded-xl px-5">
                <RotateCcw className="mr-2 h-4 w-4" />다시 불러오기
              </Button>
            </div>
          ) : !hasAnyData ? (
            <div className="flex h-40 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50">
              <Inbox className="h-8 w-8 text-slate-300" />
              <p className="mt-3 text-sm text-slate-400">아직 학습 기록이 없습니다.</p>
              <p className="mt-1 text-xs text-slate-400">
                게임·교재·듣기·시험 학습이 기록되면 학생별 활동이 여기에 표시됩니다.
              </p>
            </div>
          ) : (
            <>
              <ActivityAnalyticsFilters
                filters={filters}
                onChange={setFilters}
                gameOptions={gameOptions}
                countryOptions={countryOptions}
                onReset={() => setFilters(DEFAULT_FILTERS)}
              />
              {refreshing && (
                <p className="text-xs text-slate-400">
                  백그라운드에서 최신 데이터를 확인하는 중입니다.
                </p>
              )}
              {filteredRows.length === 0 ? (
                <div className="flex h-32 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50">
                  <p className="text-sm text-slate-400">선택한 조건의 학습 기록이 없습니다.</p>
                </div>
              ) : (
                <>
                  <AnalyticsSummaryCards summary={summary} />
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <WeekdayStatsCard sessions={chartSessions} timezone={DEFAULT_TIMEZONE} />
                    <HourlyStatsCard sessions={chartSessions} timezone={DEFAULT_TIMEZONE} />
                  </div>
                  <StudentActivityTable
                    rows={rows}
                    source={filters.source}
                    sortKey={sortKey}
                    onSortChange={setSortKey}
                    onExport={handleExport}
                    onOpenDetail={setDetailUser}
                  />
                </>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <StudentActivityDetailDialog
        open={!!detailUser}
        onOpenChange={(o) => {
          if (!o) setDetailUser(null);
        }}
        userSessions={toChartSessions(detailRows)}
        userRow={detailUser}
        source={filters.source}
        userInfo={detailUserInfo}
      />
    </div>
  );
}