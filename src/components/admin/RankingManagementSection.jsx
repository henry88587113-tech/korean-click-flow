import React, { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Trophy, RefreshCw, AlertTriangle, Clock } from "lucide-react";
import {
  RankingSummaryCards,
  RankingTable,
  CountryRankingTable,
  GameTypeRankingCard,
  EmptyRankingState,
  ErrorRankingState,
  RankBadge,
} from "./ranking/RankingShared";
import { formatDateTime } from "@/lib/learningStatsUtils";
import { getLevelLabel } from "@/lib/levelLabels";
import {
  computeExclusionReasons,
  computeOverallRanking as _computeOverall,
  computeSingleRanking as _computeSingle,
  computeRelayRanking as _computeRelay,
  computeCountryRanking as _computeCountry,
  computeGameTypeRanking as _computeGameType,
  computeDifficultyRanking as _computeDifficulty,
  computeRankingSummaryCards as _computeSummary,
} from "@/lib/adminRankingStats";

const PERIOD_OPTIONS = [
  { value: "all", label: "전체" },
  { value: "today", label: "오늘" },
  { value: "7d", label: "최근 7일" },
  { value: "30d", label: "최근 30일" },
  { value: "90d", label: "최근 90일" },
  { value: "this_month", label: "이번 달" },
];

export default function RankingManagementSection({ rankingData, onMemberClick }) {
  const { allSessions, adminIds, profileMap, levelMap, loading, error, lastUpdated, stats, refetch } = rankingData;
  const [activeTab, setActiveTab] = useState("overall");
  const [period, setPeriod] = useState("all");
  const [excludeUnsetCountry, setExcludeUnsetCountry] = useState(false);

  // 기간 필터
  const periodSessions = useMemo(() => {
    if (period === "all") return allSessions;
    const now = new Date();
    const seoulOffset = 9 * 60 * 60 * 1000;
    const seoulNow = new Date(now.getTime() + seoulOffset);
    let startMs;
    switch (period) {
      case "today": {
        const d = new Date(seoulNow); d.setHours(0, 0, 0, 0);
        startMs = d.getTime() - seoulOffset; break;
      }
      case "7d": startMs = now.getTime() - 7 * 24 * 60 * 60 * 1000; break;
      case "30d": startMs = now.getTime() - 30 * 24 * 60 * 60 * 1000; break;
      case "90d": startMs = now.getTime() - 90 * 24 * 60 * 60 * 1000; break;
      case "this_month": {
        const d = new Date(seoulNow); d.setDate(1); d.setHours(0, 0, 0, 0);
        startMs = d.getTime() - seoulOffset; break;
      }
      default: return allSessions;
    }
    return allSessions.filter((s) => {
      const t = s.ended_at || s.created_date;
      return t && new Date(t).getTime() >= startMs;
    });
  }, [allSessions, period]);

  // 랭킹 계산
  const overallRanking = useMemo(() => {
    if (periodSessions.length === 0) return [];
    return _computeOverall(periodSessions, adminIds);
  }, [periodSessions, adminIds]);

  const singleRanking = useMemo(() => {
    if (periodSessions.length === 0) return [];
    return _computeSingle(periodSessions, adminIds);
  }, [periodSessions, adminIds]);

  const relayRanking = useMemo(() => {
    if (periodSessions.length === 0) return [];
    return _computeRelay(periodSessions, adminIds);
  }, [periodSessions, adminIds]);

  const countryRanking = useMemo(() => {
    if (overallRanking.length === 0) return { totalRanking: [], avgRanking: [] };
    return _computeCountry(overallRanking, profileMap, { excludeUnset: excludeUnsetCountry, minStudents: 3 });
  }, [overallRanking, profileMap, excludeUnsetCountry]);

  const gameTypeRanking = useMemo(() => {
    if (periodSessions.length === 0) return {};
    return _computeGameType(periodSessions, adminIds);
  }, [periodSessions, adminIds]);

  const difficultyRanking = useMemo(() => {
    if (periodSessions.length === 0) return {};
    return _computeDifficulty(periodSessions, adminIds);
  }, [periodSessions, adminIds]);

  const summary = useMemo(() => {
    // 닉네임 부착
    const enrich = (entries) => entries.map((e) => ({
      ...e,
      nickname: profileMap?.get(e.userId)?.nickname || "학습자",
    }));
    const o = enrich(overallRanking);
    const s = enrich(singleRanking);
    const r = enrich(relayRanking);
    const g = Object.fromEntries(
      Object.entries(gameTypeRanking).map(([k, v]) => [
        k,
        { ...v, topEntries: v.topEntries.map((e) => ({ ...e, nickname: profileMap?.get(e.userId)?.nickname || "학습자" })) },
      ])
    );
    const d = Object.fromEntries(
      Object.entries(difficultyRanking).map(([k, v]) => [
        k,
        { ...v, entries: v.entries.map((e) => ({ ...e, nickname: profileMap?.get(e.userId)?.nickname || "학습자" })) },
      ])
    );

    return _computeSummary(o, s, r, countryRanking, g, d);
  }, [overallRanking, singleRanking, relayRanking, countryRanking, gameTypeRanking, difficultyRanking, profileMap]);

  const exclusionReasons = useMemo(() => computeExclusionReasons(allSessions), [allSessions]);

  if (error) {
    return (
      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-slate-800">
            <Trophy className="h-5 w-5 text-blue-600" /> 랭킹 관리
          </CardTitle>
        </CardHeader>
        <CardContent><ErrorRankingState onRetry={refetch} /></CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-slate-200">
      <CardHeader>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="flex items-center gap-2 text-slate-800">
            <Trophy className="h-5 w-5 text-blue-600" /> 랭킹 관리
          </CardTitle>
          <div className="flex items-center gap-2">
            {lastUpdated && (
              <span className="text-xs text-slate-400">
                <Clock className="mr-1 inline h-3 w-3" />
                {formatDateTime(lastUpdated)}
              </span>
            )}
            <Button variant="outline" size="sm" onClick={refetch} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              새로고침
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* 요약 통계 */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <StatItem label="참여자 수" value={stats.totalParticipants} />
          <StatItem label="총 인정 세션" value={stats.totalEligibleSessions} />
          <StatItem label="단판 세션" value={stats.totalSingleSessions} />
          <StatItem label="릴레이 세션" value={stats.totalRelaySessions} />
          <StatItem label="제외 세션" value={stats.totalExcludedSessions} />
          <StatItem label="갱신" value="60초 자동 갱신" textOnly />
        </div>

        {/* 요약 카드 */}
        <RankingSummaryCards summary={summary} loading={loading} onClick={setActiveTab} />

        {/* 기준 안내 — 공개/관리자 랭킹 산식 차이 */}
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2">
          <p className="text-xs font-semibold text-blue-800">공개 랭킹과 관리자 랭킹은 기준이 다릅니다</p>
          <p className="mt-1 break-keep text-xs leading-relaxed text-blue-700">
            공개 랭킹: 누적 점수(릴레이 포함) · 관리자 랭킹: 게임·난이도별 최고 기록 + 기존 인정 규칙
          </p>
          <p className="mt-0.5 break-keep text-xs text-blue-600">
            같은 회원이라도 두 화면의 점수·순위가 다르게 표시되는 것이 정상이며, 산식은 변경되지 않았습니다.
          </p>
        </div>

        {/* 기간 필터 */}
        <div className="flex flex-wrap items-center gap-2">
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger className="w-[140px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {PERIOD_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {period !== "all" && (
            <p className="break-keep text-xs text-slate-500">
              선택 기간에 랭킹 인정 기록이 없는 회원은 표시되지 않습니다.
            </p>
          )}
          {activeTab === "country" && (
            <Button
              variant={excludeUnsetCountry ? "default" : "outline"}
              size="sm"
              onClick={() => setExcludeUnsetCountry(!excludeUnsetCountry)}
            >
              국가 미설정 {excludeUnsetCountry ? "제외" : "포함"}
            </Button>
          )}
        </div>

        {/* 랭킹 탭 */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="flex w-full flex-wrap gap-1">
            <TabsTrigger value="overall" className="text-xs">전체 랭킹</TabsTrigger>
            <TabsTrigger value="single" className="text-xs">단판 랭킹</TabsTrigger>
            <TabsTrigger value="relay" className="text-xs">릴레이 랭킹</TabsTrigger>
            <TabsTrigger value="country" className="text-xs">국가별</TabsTrigger>
            <TabsTrigger value="gameType" className="text-xs">게임별</TabsTrigger>
            <TabsTrigger value="difficulty" className="text-xs">난이도별</TabsTrigger>
          </TabsList>

          <TabsContent value="overall" className="mt-4">
            <RankingTable
              entries={overallRanking.map((e) => ({
                ...e,
                nickname: profileMap?.get(e.userId)?.nickname || "학습자",
              }))}
              profileMap={profileMap}
              levelMap={levelMap}
              columns={["country", "level", "overallScore", "singleScore", "relayScore", "sessionCount", "avgAccuracy", "totalActiveDuration", "lastAchievedAt"]}
              onRowClick={onMemberClick}
              loading={loading}
            />
          </TabsContent>

          <TabsContent value="single" className="mt-4">
            <RankingTable
              entries={singleRanking.map((e) => ({
                ...e,
                nickname: profileMap?.get(e.userId)?.nickname || "학습자",
              }))}
              profileMap={profileMap}
              levelMap={levelMap}
              columns={["country", "level", "totalScore", "bestScore", "avgScore", "avgAccuracy", "completionCount", "bestGame", "lastAchievedAt"]}
              onRowClick={onMemberClick}
              loading={loading}
            />
          </TabsContent>

          <TabsContent value="relay" className="mt-4">
            <RelayRankingView
              entries={relayRanking}
              profileMap={profileMap}
              levelMap={levelMap}
              onRowClick={onMemberClick}
              loading={loading}
            />
          </TabsContent>

          <TabsContent value="country" className="mt-4 space-y-4">
            <div>
              <h4 className="mb-2 text-sm font-semibold text-slate-700">국가 누적 랭킹</h4>
              <CountryRankingTable entries={countryRanking.totalRanking} onRowClick={() => {}} loading={loading} />
            </div>
            <div>
              <h4 className="mb-2 text-sm font-semibold text-slate-700">국가 평균 랭킹 (3명 이상)</h4>
              <CountryRankingTable entries={countryRanking.avgRanking} onRowClick={() => {}} loading={loading} />
            </div>
          </TabsContent>

          <TabsContent value="gameType" className="mt-4">
            <GameTypeRankingView
              gameTypeRanking={gameTypeRanking}
              profileMap={profileMap}
              onRowClick={onMemberClick}
              loading={loading}
            />
          </TabsContent>

          <TabsContent value="difficulty" className="mt-4 space-y-4">
            {["beginner", "intermediate", "advanced"].map((diff) => (
              <DifficultyRankingView
                key={diff}
                diffData={difficultyRanking[diff]}
                profileMap={profileMap}
                levelMap={levelMap}
                onRowClick={onMemberClick}
                loading={loading}
              />
            ))}
          </TabsContent>
        </Tabs>

        {/* 제외 사유 */}
        {exclusionReasons.length > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-amber-700">
              <AlertTriangle className="h-3.5 w-3.5" /> 랭킹 제외 사유
            </p>
            <div className="flex flex-wrap gap-2">
              {exclusionReasons.map((r) => (
                <Badge key={r.reason} variant="outline" className="text-xs border-amber-200 bg-white text-amber-600">
                  {r.label}: {r.count}건
                </Badge>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function StatItem({ label, value, textOnly }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`text-sm font-semibold ${textOnly ? "text-slate-400" : "text-slate-800"}`}>
        {textOnly ? value : (value != null ? value.toLocaleString() : "-")}
      </p>
    </div>
  );
}

function RelayRankingView({ entries, profileMap, levelMap, onRowClick, loading }) {
  if (loading && entries.length === 0) {
    return <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />)}</div>;
  }
  if (entries.length === 0) {
    return (
      <EmptyRankingState message="기존 랭킹 인정 규칙상 인정된 릴레이 기록이 없어 표시할 내용이 없습니다. 인정 규칙에 해당하는 릴레이 기록이 생기면 표시됩니다." />
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h4 className="mb-2 text-sm font-semibold text-slate-700">릴레이 누적 총점 랭킹</h4>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="px-3 py-2 text-left">순위</th>
                <th className="px-3 py-2 text-left">닉네임</th>
                <th className="px-3 py-2 text-left">레벨</th>
                <th className="px-3 py-2 text-right">누적 총점</th>
                <th className="px-3 py-2 text-right">5게임 최고</th>
                <th className="px-3 py-2 text-right">평균 정확도</th>
                <th className="px-3 py-2 text-right">완주 수</th>
                <th className="px-3 py-2 text-right">2게임</th>
                <th className="px-3 py-2 text-right">3게임</th>
                <th className="px-3 py-2 text-right">4게임</th>
                <th className="px-3 py-2 text-right">5게임</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry, i) => {
                const profile = profileMap?.get(entry.userId);
                const level = levelMap?.get(entry.userId) || "";
                return (
                  <tr key={entry.userId || i} className="border-b border-slate-100 hover:bg-slate-50 cursor-pointer" onClick={() => onRowClick?.(entry.userId)}>
                    <td className="px-3 py-2"><RankBadge rank={entry.rank || i + 1} /></td>
                    <td className="px-3 py-2 font-medium text-slate-700">{profile?.nickname || "학습자"}</td>
                    <td className="px-3 py-2 text-slate-500">{level ? getLevelLabel(level) : "-"}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums text-slate-700">{entry.totalScore}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-600">{entry.bestFiveGameScore || 0}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-600">{entry.avgAccuracy}%</td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-600">{entry.relayCount}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-400">{entry.byGameCount?.[2] || 0}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-400">{entry.byGameCount?.[3] || 0}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-400">{entry.byGameCount?.[4] || 0}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-400">{entry.byGameCount?.[5] || 0}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function GameTypeRankingView({ gameTypeRanking, profileMap, onRowClick, loading }) {
  const games = Object.entries(gameTypeRanking).sort((a, b) => b[1].totalSessions - a[1].totalSessions);
  if (games.length === 0 && !loading) return <EmptyRankingState />;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {games.map(([gameType, data]) => (
        <GameTypeRankingCard key={gameType} gameData={data} profileMap={profileMap} onRowClick={onRowClick} />
      ))}
    </div>
  );
}

function DifficultyRankingView({ diffData, profileMap, levelMap, onRowClick, loading }) {
  if (!diffData) return null;
  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <h4 className="text-sm font-semibold text-slate-700">{diffData.difficultyLabel} 랭킹</h4>
        {diffData.meetsMinimum ? (
          <Badge variant="outline" className="text-xs text-green-600 border-green-200">표본 충족</Badge>
        ) : (
          <Badge variant="outline" className="text-xs text-amber-600 border-amber-200">기록 부족</Badge>
        )}
        <span className="text-xs text-slate-400">인정 세션 {diffData.totalSessions}건</span>
      </div>
      {diffData.entries.length === 0 ? (
        <EmptyRankingState />
      ) : (
        <RankingTable
          entries={diffData.entries.map((e) => ({ ...e, nickname: profileMap?.get(e.userId)?.nickname || "학습자" }))}
          profileMap={profileMap}
          levelMap={levelMap}
          columns={["level", "totalScore", "avgAccuracy", "totalQuestions", "completedGames", "learningDays", "lastAchievedAt"]}
          onRowClick={onRowClick}
          loading={loading}
        />
      )}
    </div>
  );
}