import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDuration } from "@/lib/learningStatsUtils";
import { getLevelLabel } from "@/lib/levelLabels";

export function RankBadge({ rank }) {
  if (!rank) return null;
  const colors = {
    1: "bg-amber-100 text-amber-700 border-amber-200",
    2: "bg-slate-100 text-slate-600 border-slate-200",
    3: "bg-orange-100 text-orange-700 border-orange-200",
  };
  const cls = colors[rank] || "bg-blue-50 text-blue-600 border-blue-100";
  return (
    <span className={`inline-flex items-center justify-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${cls}`}>
      {rank}
    </span>
  );
}

export function RankingSummaryCards({ summary, loading, onClick }) {
  if (loading && !summary) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-32 animate-pulse rounded-xl border border-slate-200 bg-slate-50" />
        ))}
      </div>
    );
  }

  const cards = [
    {
      key: "overall",
      title: "전체 랭킹",
      lines: [
        summary?.overall?.topUser ? `1위: ${summary.overall.topUser.nickname || "학습자"}` : "참여자 없음",
        `참여자 ${summary?.overall?.totalParticipants || 0}명`,
        `인정 세션 ${summary?.overall?.totalSessions || 0}건`,
      ],
    },
    {
      key: "single",
      title: "단판게임 랭킹",
      lines: [
        summary?.single?.topUser ? `1위: ${summary.single.topUser.nickname || "학습자"}` : "참여자 없음",
        `최고점 ${summary?.single?.bestScore || 0}점`,
        `단판 인정 ${summary?.single?.totalSessions || 0}건`,
      ],
    },
    {
      key: "relay",
      title: "릴레이게임 랭킹",
      lines: [
        summary?.relay?.topUser ? `1위: ${summary.relay.topUser.nickname || "학습자"}` : "참여자 없음",
        `최고 5게임 ${summary?.relay?.bestFiveGameScore || 0}점`,
        `릴레이 완주 ${summary?.relay?.totalRelayCount || 0}회`,
      ],
    },
    {
      key: "country",
      title: "국가별 랭킹",
      lines: [
        summary?.country?.topCountry ? `1위: ${summary.country.topCountry.countryLabel}` : "참여 국가 없음",
        `참여 국가 ${summary?.country?.totalCountries || 0}개`,
        `참여 학생 ${summary?.country?.totalStudents || 0}명`,
      ],
    },
    {
      key: "gameType",
      title: "게임별 랭킹",
      lines: [
        summary?.gameType?.mostPopularGame ? `인기 게임: ${summary.gameType.mostPopularLabel}` : "기록 없음",
        summary?.gameType?.mostPopularGame && summary?.gameType?.mostPopularTop1
          ? `1위: ${summary.gameType.mostPopularTop1.nickname || "학습자"}`
          : "참여자 없음",
        `게임 ${summary?.gameType?.totalGames || 0}종`,
      ],
    },
    {
      key: "difficulty",
      title: "난이도별 랭킹",
      lines: [
        summary?.difficulty?.beginner ? `초급 1위: ${summary.difficulty.beginner.nickname || "학습자"}` : "초급 기록 없음",
        summary?.difficulty?.intermediate ? `중급 1위: ${summary.difficulty.intermediate.nickname || "학습자"}` : "중급 기록 없음",
        summary?.difficulty?.advanced ? `고급 1위: ${summary.difficulty.advanced.nickname || "학습자"}` : "고급 기록 없음",
      ],
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((card) => (
        <Card
          key={card.key}
          className="border-slate-200 cursor-pointer transition-shadow hover:shadow-md"
          onClick={() => onClick?.(card.key)}
        >
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold text-slate-700">{card.title}</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            {card.lines.map((line, i) => (
              <p key={i} className={`text-xs ${i === 0 ? "font-semibold text-slate-700" : "text-slate-500"}`}>
                {line}
              </p>
            ))}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function RankingTable({ entries, profileMap, levelMap, columns, onRowClick, loading }) {
  if (loading && entries.length === 0) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />
        ))}
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <p className="text-sm text-slate-400">랭킹 인정 기록이 없습니다.</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-xs text-slate-500">
            <th className="px-3 py-2 text-left font-medium">순위</th>
            <th className="px-3 py-2 text-left font-medium">닉네임</th>
            {columns.includes("country") && <th className="px-3 py-2 text-left font-medium">국가</th>}
            {columns.includes("level") && <th className="px-3 py-2 text-left font-medium">레벨</th>}
            {columns.map((col) => {
              if (col === "country" || col === "level") return null;
              const labels = {
                overallScore: "총 점수",
                singleScore: "단판 점수",
                relayScore: "릴레이 점수",
                totalScore: "총점",
                bestScore: "최고점",
                avgScore: "평균점수",
                avgAccuracy: "평균 정확도",
                sessionCount: "세션 수",
                completionCount: "완료 횟수",
                relayCount: "완주 수",
                bestFiveGameScore: "5게임 최고",
                bestPercentScore: "최고 %",
                gameCount: "게임 수",
                totalActiveDuration: "학습시간",
                bestGame: "최고 게임",
                lastAchievedAt: "최근 기록",
                totalQuestions: "문제 수",
                completedGames: "완료 게임",
                learningDays: "학습일",
                studentCount: "학생 수",
                avgScore_country: "1인당 평균",
                totalSessions: "총 세션",
              };
              return (
                <th key={col} className="px-3 py-2 text-right font-medium">{labels[col] || col}</th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {entries.map((entry, i) => {
            const profile = profileMap?.get(entry.userId);
            const nickname = profile?.nickname || "학습자";
            const country = profile?.country_code || "";
            const level = levelMap?.get(entry.userId) || "";
            const isTop3 = (entry.rank || i + 1) <= 3;
            return (
              <tr
                key={entry.userId || i}
                className={`border-b border-slate-100 cursor-pointer hover:bg-slate-50 ${isTop3 ? "bg-slate-50/50" : ""}`}
                onClick={() => onRowClick?.(entry.userId)}
              >
                <td className="px-3 py-2">
                  <RankBadge rank={entry.rank || i + 1} />
                </td>
                <td className="px-3 py-2 font-medium text-slate-700">
                  <div className="truncate max-w-[120px]">{nickname}</div>
                </td>
                {columns.includes("country") && (
                  <td className="px-3 py-2 text-slate-500">{country || "-"}</td>
                )}
                {columns.includes("level") && (
                  <td className="px-3 py-2 text-slate-500">{level ? getLevelLabel(level) : "-"}</td>
                )}
                {columns.map((col) => {
                  if (col === "country" || col === "level") return null;
                  let val = entry[col];
                  if (col === "totalActiveDuration" && val) val = formatDuration(val);
                  if (col === "lastAchievedAt" && val) {
                    val = new Date(val).toLocaleDateString("ko-KR", { month: "short", day: "numeric" });
                  }
                  if (col === "bestGame" && val) {
                    const [game] = val.split("|");
                    val = game;
                  }
                  return (
                    <td key={col} className="px-3 py-2 text-right tabular-nums text-slate-600">
                      {val != null ? val : "-"}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function CountryRankingTable({ entries, onRowClick, loading }) {
  if (loading && entries.length === 0) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />
        ))}
      </div>
    );
  }
  if (entries.length === 0) {
    return <p className="py-8 text-center text-sm text-slate-400">랭킹 인정 기록이 없습니다.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-xs text-slate-500">
            <th className="px-3 py-2 text-left font-medium">순위</th>
            <th className="px-3 py-2 text-left font-medium">국가</th>
            <th className="px-3 py-2 text-right font-medium">학생 수</th>
            <th className="px-3 py-2 text-right font-medium">총 점수</th>
            <th className="px-3 py-2 text-right font-medium">1인당 평균</th>
            <th className="px-3 py-2 text-right font-medium">평균 정확도</th>
            <th className="px-3 py-2 text-right font-medium">총 세션</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry, i) => (
            <tr
              key={entry.country || i}
              className="border-b border-slate-100 cursor-pointer hover:bg-slate-50"
              onClick={() => onRowClick?.(entry)}
            >
              <td className="px-3 py-2"><RankBadge rank={i + 1} /></td>
              <td className="px-3 py-2 font-medium text-slate-700">{entry.countryLabel}</td>
              <td className="px-3 py-2 text-right tabular-nums text-slate-600">{entry.studentCount}</td>
              <td className="px-3 py-2 text-right tabular-nums text-slate-600">{entry.totalScore}</td>
              <td className="px-3 py-2 text-right tabular-nums text-slate-600">{entry.avgScore}</td>
              <td className="px-3 py-2 text-right tabular-nums text-slate-600">{entry.avgAccuracy}%</td>
              <td className="px-3 py-2 text-right tabular-nums text-slate-600">{entry.totalSessions}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function GameTypeRankingCard({ gameData, profileMap, onRowClick }) {
  if (!gameData || gameData.topEntries.length === 0) {
    return (
      <Card className="border-slate-200">
        <CardHeader><CardTitle className="text-sm text-slate-700">{gameData?.gameLabel || "게임"}</CardTitle></CardHeader>
        <CardContent><p className="text-xs text-slate-400">랭킹 인정 기록이 없습니다.</p></CardContent>
      </Card>
    );
  }
  return (
    <Card className="border-slate-200">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm text-slate-700">{gameData.gameLabel}</CardTitle>
        <p className="text-xs text-slate-400">
          인정 세션 {gameData.totalSessions}건 · 상위 10명 표시
        </p>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="space-y-1">
          {gameData.topEntries.slice(0, 10).map((entry, i) => {
            const profile = profileMap?.get(entry.userId);
            return (
              <div
                key={entry.userId || i}
                className="flex items-center justify-between rounded-lg px-2 py-1.5 hover:bg-slate-50 cursor-pointer"
                onClick={() => onRowClick?.(entry.userId)}
              >
                <div className="flex items-center gap-2">
                  <RankBadge rank={entry.rank || i + 1} />
                  <span className="truncate text-xs font-medium text-slate-700 max-w-[100px]">
                    {profile?.nickname || "학습자"}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-right">
                  <span className="text-xs tabular-nums text-slate-500">{entry.avgAccuracy}%</span>
                  <span className="text-xs font-semibold tabular-nums text-slate-700">{entry.bestScore}점</span>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

export function EmptyRankingState({ message = "랭킹 인정 기록이 없습니다." }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <p className="text-sm text-slate-400">{message}</p>
    </div>
  );
}

export function ErrorRankingState({ onRetry }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <p className="text-sm text-slate-500">조회에 실패했습니다.</p>
      <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
        다시 시도
      </Button>
    </div>
  );
}