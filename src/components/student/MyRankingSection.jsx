import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Trophy,
  Loader2,
  AlertCircle,
  RotateCcw,
  Medal,
  TrendingUp,
  Info,
} from "lucide-react";
import { getRankingKeyLabel } from "@/lib/rankingUtils";
import { formatDateTime, formatDuration } from "@/lib/learningStatsUtils";
import { useI18n } from "@/i18n/I18nContext";

function formatDateOnly(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "-";
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}.${mm}.${dd}`;
}

function SummaryStat({ label, value }) {
  return (
    <div className="rounded-lg bg-white/60 px-2 py-1.5 text-center">
      <p className="text-[10px] font-medium text-amber-600">{label}</p>
      <p className="mt-0.5 text-xs font-bold text-slate-700 truncate">{value}</p>
    </div>
  );
}

/**
 * 내 랭킹.
 * Props: { ranking, loading, error, refetch } — 부모(StudentDashboard)에서 useMyRanking 1회 호출 후 전달.
 *
 * 랭킹 정책 안내 (CUMULATIVE V1):
 * 랭킹 점수 = 모든 정상 완료 세션(단판+릴레이)의 실제 획득 점수 누적 합계.
 * 정답 1개=+10점, 반복 플레이도 매번 누적. 학습 총점과 동일 기준이다.
 */
export default function MyRankingSection({ ranking, loading, error, refetch }) {
  const { t } = useI18n();
  if (loading && !ranking) {
    return (
      <Card className="border-amber-100">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-slate-800">
            <Trophy className="h-5 w-5 text-amber-500" />{t("p4.ranking.myRank")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 px-6 py-12 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
            <p className="mt-3 text-sm font-medium text-slate-500">{t("p4.ranking.loading")}</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (error && !ranking) {
    return (
      <Card className="border-amber-100">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-slate-800">
            <Trophy className="h-5 w-5 text-amber-500" />{t("p4.ranking.myRank")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-red-200 bg-red-50 px-6 py-12 text-center">
            <AlertCircle className="h-8 w-8 text-red-400" />
            <p className="mt-3 text-sm font-medium text-red-600">{t("p4.ranking.error")}</p>
            <Button onClick={refetch} variant="outline" className="mt-4 h-11 rounded-xl px-5">
              <RotateCcw className="mr-2 h-4 w-4" />{t("p4.ranking.retry")}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!ranking) return null;

  const { myRank, myBestRecords, myGameRanks, rankingList } = ranking;
  const hasRank = myRank && myRank.rank !== null && myRank.rank !== undefined;

  return (
    <Card className="border-amber-100">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-slate-800">
          <Trophy className="h-5 w-5 text-amber-500" />{t("p4.ranking.myRank")}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-5">
          {/* 종합 순위 요약 */}
          <div className="rounded-2xl border-2 border-amber-100 bg-amber-50 p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-medium text-amber-600">{t("p4.ranking.myComprehensiveRank")}</p>
                <p className="mt-1 text-3xl font-bold text-amber-700">
                  {hasRank ? `${myRank.rank}${t("p4.ranking.rank")}` : t("p4.ranking.noRecord")}
                </p>
              </div>
              <div className="text-left sm:text-right">
                <p className="text-xs font-medium text-amber-600">{t("p4.ranking.comprehensiveScore")}</p>
                <p className="mt-1 text-3xl font-bold text-amber-700">
                  {myRank?.comprehensiveScore?.toLocaleString("ko-KR") || 0}{t("p4.ranking.score")}
                </p>
              </div>
            </div>
            <p className="mt-3 text-xs text-amber-600">
              {hasRank
                ? t("p4.ranking.participatingOf", { total: myRank.totalPlayers, rank: myRank.rank })
                : t("p4.ranking.noRankRecord")}
            </p>
            {hasRank && (
              <div className="mt-3 grid grid-cols-3 gap-2">
                <SummaryStat label={t("p4.ranking.comprehensiveAccuracy")} value={`${Math.round(myRank.comprehensiveAccuracy || 0)}%`} />
                <SummaryStat label={t("p4.ranking.totalSolveTime")} value={formatDuration(myRank.comprehensiveActiveDurationSeconds || 0)} />
                <SummaryStat label={t("p4.ranking.achievedAt")} value={formatDateOnly(myRank.comprehensiveAchievedAt)} />
              </div>
            )}
          </div>

          {/* 랭킹 정책 안내 */}
          <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
            <p className="text-sm leading-relaxed text-blue-700">
              {t("p4.ranking.policyTitle")}
            </p>
          </div>

          {/* 게임·난이도별 최고 기록 */}
          {myBestRecords && myBestRecords.length > 0 && (
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-700">
                <Medal className="h-4 w-4 text-amber-500" />{t("p4.ranking.bestRecords")}
              </h3>
              <div className="mt-3 space-y-2">
                {myBestRecords.map((record, index) => (
                  <BestRecordRow key={record.rankingKey || index} record={record} gameRanks={myGameRanks} />
                ))}
              </div>
            </div>
          )}

          {/* 상위 랭킹 목록 */}
          {rankingList && rankingList.length > 0 && (
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-700">
                <TrendingUp className="h-4 w-4 text-blue-500" />{t("p4.ranking.top10")}
              </h3>
              <div className="mt-3 space-y-1.5">
                {rankingList.slice(0, 10).map((entry, index) => (
                  <div
                    key={`rank_${index}`}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2 ${
                      entry.isCurrentUser ? "bg-amber-100" : "bg-slate-50"
                    }`}
                  >
                    <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                      entry.rank === 1
                        ? "bg-amber-200 text-amber-700"
                        : entry.rank === 2
                        ? "bg-slate-200 text-slate-600"
                        : entry.rank === 3
                        ? "bg-orange-100 text-orange-600"
                        : "bg-slate-100 text-slate-500"
                    }`}>
                      {entry.rank}
                    </span>
                    <span className="flex-1 truncate text-sm font-medium text-slate-700">{entry.nickname}</span>
                    <div className="text-right">
                      <span className="text-sm font-bold text-slate-800">
                        {entry.comprehensiveScore.toLocaleString("ko-KR")}{t("p4.ranking.score")}
                      </span>
                      <p className="text-[10px] leading-tight text-slate-400">
                        {t("p4.ranking.accuracy")} {Math.round(entry.comprehensiveAccuracy || 0)}% · {t("p4.ranking.solveTime")} {formatDuration(entry.comprehensiveActiveDurationSeconds || 0)} · {formatDateOnly(entry.comprehensiveAchievedAt)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function BestRecordRow({ record, gameRanks }) {
  const { t } = useI18n();
  const label = getRankingKeyLabel(record.rankingKey);
  const gameRank = gameRanks?.find((g) => g.rankingKey === record.rankingKey);
  return (
    <div className="flex items-center justify-between rounded-lg border border-slate-100 bg-white px-4 py-3">
      <div>
        <p className="text-sm font-bold text-slate-700">{label}</p>
        <p className="mt-0.5 text-xs text-slate-400">{t("p4.ranking.achievedAtLabel")}: {formatDateTime(record.endedAt)}</p>
      </div>
      <div className="text-right">
        <p className="text-lg font-bold text-amber-600">
          {Number(record.rankingPoints || 0).toLocaleString("ko-KR")}{t("p4.ranking.score")}
        </p>
        <div className="mt-0.5 flex items-center justify-end gap-2 text-xs text-slate-400">
          <span>{t("p4.ranking.accuracy")} {Math.round(record.accuracyPercent || 0)}%</span>
          <span>{t("p4.ranking.solveTime")} {formatDuration(record.activeDurationSeconds || 0)}</span>
          {gameRank && (
            <span className="font-medium text-blue-500">{t("p4.ranking.rankOf", { rank: gameRank.rank, total: gameRank.totalPlayers })}</span>
          )}
        </div>
      </div>
    </div>
  );
}