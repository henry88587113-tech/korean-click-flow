import React, { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { GraduationCap, AlertCircle, RotateCcw, Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { base44 } from "@/api/base44Client";
import { useAdminLearningActivity } from "@/hooks/useAdminLearningActivity";
import MemberDetailSheet from "@/components/admin/MemberDetailSheet";
import LearningAnalyticsToolbar from "@/components/admin/learning-analytics/LearningAnalyticsToolbar";
import LearningAnalyticsCards from "@/components/admin/learning-analytics/LearningAnalyticsCards";
import UnifiedLearningSummaryCards from "@/components/admin/learning-analytics/UnifiedLearningSummaryCards";
import LearningAnalyticsStudentDialog from "@/components/admin/learning-analytics/LearningAnalyticsStudentDialog";
import GameTypeAnalyticsSection from "@/components/admin/learning-analytics/GameTypeAnalyticsSection";
import AdminStudentGrowthSection from "@/components/admin/student-growth/AdminStudentGrowthSection";
import {
  buildGameTypeOptions,
  buildCountryOptions,
} from "@/lib/learningActivityStats";
import {
  DEFAULT_TIMEZONE,
  PERIOD_PRESETS,
  computePeriodRange,
  normalizeCountedSessions,
  filterCountedSessions,
  getUserEligibleIds,
  aggregateStudentPeriods,
  computeIncreaseStudents,
  computeDecreaseStudents,
  computeScoreUpStudents,
  computeInactiveStudents,
  computeGameTypeAnalytics,
  computeGameStudentRows,
  computeGameTrend,
  buildMemberForSheet,
} from "@/lib/learningAnalyticsStats";
import {
  buildUnifiedActivity,
  rowsInPeriod,
  summarizeUnifiedActivity,
  compareListenActivity,
} from "@/lib/unifiedLearningActivity";
import {
  buildExtraLearningRows,
  extraRowsInPeriod,
  mergeLastActivityIntoAllTime,
  buildLastActivityMap,
} from "@/lib/adminExtraLearningSources";

const DEFAULT_PERIOD = { preset: "30", from: "", to: "" };
const DEFAULT_FILTERS = {
  mode: "all",
  gameType: "all",
  country: "all",
  level: "all",
  premium: "all",
  freeEducation: "all",
  studentQuery: "",
  excludeAdmins: true,
  scoreDifficulty: "all",
};

const CARD_TITLES = {
  increase: "학습 증가 학생",
  decrease: "학습 감소 학생",
  scoreUp: "점수(정확도) 상승 학생",
  inactive: "장기 미접속 학생",
};

const MIN_WINDOW_DAYS = 92;

/** 관리자 학습 분석(게임 LearningSession + 듣기 ListenRepeatLearningSession, 읽기 전용). */
export default function LearningAnalyticsSection() {
  const [period, setPeriod] = useState(DEFAULT_PERIOD);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [scoreDifficulty, setScoreDifficulty] = useState("all");
  const [card, setCard] = useState(null); // { type, title, rows, gameTrend? }
  const [selectedMemberId, setSelectedMemberId] = useState(null);
  const [memberSessions, setMemberSessions] = useState(null);

  const tz = DEFAULT_TIMEZONE;

  // 기간(현재+비교)을 모두 포함하는 조회 창 — 기간을 길게 잡으면 그만큼만 조회한다.
  const periodRange = useMemo(() => {
    const r = computePeriodRange(period.preset, period.from, period.to, tz);
    return r || computePeriodRange(30, "", "", tz);
  }, [period, tz]);

  const windowDays = useMemo(
    () => Math.min(730, Math.max(MIN_WINDOW_DAYS, (periodRange?.days || 30) * 2)),
    [periodRange]
  );

  const {
    sessions,
    listenSessions,
    textbookSessions,
    examAttempts,
    allTimeGameMap,
    userInfoMap,
    users,
    profilesMap,
    accountStatusMap,
    loading,
    refreshing,
    error,
    refetch,
    lastUpdated,
  } = useAdminLearningActivity({ windowDays });

  const counted = useMemo(() => normalizeCountedSessions(sessions), [sessions]);
  const unifiedRows = useMemo(
    () => buildUnifiedActivity({ gameSessions: sessions, listenSessions, timezone: tz }),
    [sessions, listenSessions, tz]
  );
  const periodRows = useMemo(() => rowsInPeriod(unifiedRows, periodRange), [unifiedRows, periodRange]);
  // 일반교재 읽기 / 시험·레벨테스트 — 기존 게임·듣기 지표는 그대로 두고 별도 항목으로만 더한다.
  const extraRows = useMemo(
    () => buildExtraLearningRows({ textbookSessions, examAttempts, timezone: tz }).rows,
    [textbookSessions, examAttempts, tz]
  );
  const extraPeriodRows = useMemo(
    () => extraRowsInPeriod(extraRows, periodRange),
    [extraRows, periodRange]
  );
  const unifiedSummary = useMemo(
    () =>
      summarizeUnifiedActivity(periodRows, {
        recentDays: 7,
        timezone: tz,
        extraRows: extraPeriodRows,
      }),
    [periodRows, extraPeriodRows, tz]
  );
  const listenGrowth = useMemo(
    () => compareListenActivity(unifiedRows, periodRange, tz),
    [unifiedRows, periodRange, tz]
  );
  const periodLabel = useMemo(() => {
    const preset = PERIOD_PRESETS.find((p) => String(p.value) === String(period.preset));
    return preset ? preset.label : "선택 기간";
  }, [period.preset]);

  const gameOptions = useMemo(() => buildGameTypeOptions(counted), [counted]);
  const countryOptions = useMemo(() => buildCountryOptions(userInfoMap), [userInfoMap]);

  const effectiveFilters = { ...filters, scoreDifficulty };

  const eligibleIds = useMemo(
    () => getUserEligibleIds(users, userInfoMap, accountStatusMap, filters),
    [users, userInfoMap, accountStatusMap, filters]
  );

  const filteredCounted = useMemo(
    () => filterCountedSessions(counted, filters),
    [counted, filters]
  );

  const aggMap = useMemo(
    () => aggregateStudentPeriods(filteredCounted, periodRange, tz, eligibleIds),
    [filteredCounted, periodRange, eligibleIds, tz]
  );

  const increase = useMemo(
    () => computeIncreaseStudents(aggMap, userInfoMap),
    [aggMap, userInfoMap]
  );
  const decrease = useMemo(
    () => computeDecreaseStudents(aggMap, userInfoMap, accountStatusMap),
    [aggMap, userInfoMap, accountStatusMap]
  );
  const scoreUp = useMemo(
    () => computeScoreUpStudents(aggMap, userInfoMap, accountStatusMap, effectiveFilters),
    [aggMap, userInfoMap, accountStatusMap, effectiveFilters]
  );
  // 최근 학습일/미접속 판정: 게임 전체 누적(무기간) + 교재·듣기·시험의 마지막 활동 시각을 합친다.
  const mergedAllTimeMap = useMemo(
    () => mergeLastActivityIntoAllTime(allTimeGameMap, [...unifiedRows, ...extraRows]),
    [allTimeGameMap, unifiedRows, extraRows]
  );
  const inactive = useMemo(
    () =>
      computeInactiveStudents(
        users,
        eligibleIds,
        aggMap,
        userInfoMap,
        accountStatusMap,
        tz,
        new Date(),
        mergedAllTimeMap
      ).filter((r) => r.status !== "ok"),
    [users, eligibleIds, aggMap, userInfoMap, accountStatusMap, tz, mergedAllTimeMap]
  );
  const gameStats = useMemo(
    () => computeGameTypeAnalytics(filteredCounted, periodRange, tz),
    [filteredCounted, periodRange, tz]
  );

  // 선택한 학생의 전체 학습 기록은 클릭 시점에만 조회한다(요약 수치 정확도 유지).
  useEffect(() => {
    if (!selectedMemberId) {
      setMemberSessions(null);
      return undefined;
    }
    let alive = true;
    (async () => {
      try {
        const rows = [];
        const seen = new Set();
        for (let page = 0; page < 20; page++) {
          const batch = await base44.entities.LearningSession.filter(
            { owner_user_id: selectedMemberId },
            "-created_date",
            1000,
            page * 1000
          );
          const safe = Array.isArray(batch) ? batch : [];
          for (const r of safe) {
            if (r?.id && !seen.has(r.id)) {
              seen.add(r.id);
              rows.push(r);
            }
          }
          if (safe.length < 1000) break;
        }
        if (alive) setMemberSessions(rows);
      } catch {
        if (alive) setMemberSessions(null);
      }
    })();
    return () => {
      alive = false;
    };
  }, [selectedMemberId]);

  const openCard = (type) => {
    const rowsMap = { increase, decrease, scoreUp, inactive };
    setCard({ type, title: CARD_TITLES[type], rows: rowsMap[type] || [] });
  };

  const handleGameClick = (game, label) => {
    const rows = computeGameStudentRows(filteredCounted, periodRange, tz, game).map((r) => ({
      ...r,
      nickname: userInfoMap[r.userId]?.nickname || "(닉네임 없음)",
    }));
    const trend = computeGameTrend(filteredCounted, periodRange, tz, game);
    setCard({ type: "game", title: `${label} 학생 목록`, rows, gameTrend: trend });
  };

  const handleSelectUser = (userId) => {
    setSelectedMemberId(userId);
  };

  // 학생별 마지막 학습 시각(게임·교재·듣기·시험 중 최댓값).
  const lastActivityMap = useMemo(
    () => buildLastActivityMap([...unifiedRows, ...extraRows]),
    [unifiedRows, extraRows]
  );

  const selectedMember = useMemo(() => {
    if (!selectedMemberId) return null;
    const sheet = buildMemberForSheet(
      selectedMemberId,
      users,
      profilesMap,
      accountStatusMap,
      memberSessions || sessions
    );
    if (!sheet) return null;
    const ms = lastActivityMap[selectedMemberId];
    return ms ? { ...sheet, lastLearningAt: new Date(ms).toISOString() } : sheet;
  }, [
    selectedMemberId,
    users,
    profilesMap,
    accountStatusMap,
    memberSessions,
    sessions,
    lastActivityMap,
  ]);

  const hasAnyData = unifiedRows.length > 0 || extraRows.length > 0;

  const handleRefetch = () => {
    setMemberSessions(null);
    refetch();
  };

  return (
    <div className="space-y-5">
      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-slate-800">
            <GraduationCap className="h-5 w-5 text-blue-600" />
            학습 분석
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-32 animate-pulse rounded-xl bg-slate-100" />
                ))}
              </div>
              <div className="h-48 animate-pulse rounded-xl bg-slate-100" />
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <AlertCircle className="h-8 w-8 text-red-400" />
              <p className="mt-3 text-sm font-medium text-red-600">
                학습 데이터를 불러오지 못했습니다.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                잠시 후 다시 시도해 주세요. (기존에 표시된 데이터는 그대로 유지됩니다)
              </p>
              <Button onClick={handleRefetch} variant="outline" className="mt-4 h-10 rounded-xl px-5">
                <RotateCcw className="mr-2 h-4 w-4" />
                다시 불러오기
              </Button>
            </div>
          ) : !hasAnyData ? (
            <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50">
              <div className="text-center">
                <Inbox className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-3 text-sm text-slate-400">아직 학습 기록이 없습니다.</p>
                <p className="mt-1 text-xs text-slate-400">
                  게임·교재·듣기·시험 학습이 기록되면 이 화면에 자동으로 표시됩니다.
                </p>
              </div>
            </div>
          ) : (
            <LearningAnalyticsToolbar
              period={period}
              onPeriodChange={setPeriod}
              filters={filters}
              onFiltersChange={setFilters}
              gameOptions={gameOptions}
              countryOptions={countryOptions}
              onRefresh={handleRefetch}
              lastUpdated={lastUpdated}
              refreshing={refreshing}
            />
          )}
        </CardContent>
      </Card>

      {!loading && !error && hasAnyData && (
        <>
          <UnifiedLearningSummaryCards
            summary={unifiedSummary}
            listenGrowth={listenGrowth}
            periodLabel={periodLabel}
          />

          <LearningAnalyticsCards
            increase={increase}
            decrease={decrease}
            scoreUp={scoreUp}
            inactive={inactive}
            scoreDifficulty={scoreDifficulty}
            onScoreDifficultyChange={setScoreDifficulty}
            onOpenCard={openCard}
          />

          <GameTypeAnalyticsSection
            items={gameStats.items}
            totals={{
              totalSecondsOverall: gameStats.totalSecondsOverall,
              distributedTotal: gameStats.distributedTotal,
            }}
            onGameClick={handleGameClick}
          />

          <AdminStudentGrowthSection
            sessions={sessions}
            users={users}
            userInfoMap={userInfoMap}
            accountStatusMap={accountStatusMap}
          />
        </>
      )}

      <LearningAnalyticsStudentDialog
        open={!!card}
        onOpenChange={(o) => !o && setCard(null)}
        cardType={card?.type}
        title={card?.title}
        rows={card?.rows || []}
        userInfoMap={userInfoMap}
        onSelectUser={handleSelectUser}
        gameTrend={card?.gameTrend}
      />

      <MemberDetailSheet
        member={selectedMember}
        open={!!selectedMember}
        onOpenChange={(v) => !v && setSelectedMemberId(null)}
        onSaved={handleRefetch}
      />
    </div>
  );
}