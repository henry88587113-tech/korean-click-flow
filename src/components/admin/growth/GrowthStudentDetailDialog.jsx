import React, { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import { Loader2, RefreshCw, Trophy } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useGrowthReport } from "@/hooks/useGrowthReport";
import {
  fmtScore,
  fmtAcc,
  fmtChange,
  fmtSec,
  changeColor,
  gameDisplayName,
  difficultyDisplayName,
  GROWTH_STATUS_META,
} from "./growthUiUtils";
import GrowthStatusBadge from "./GrowthStatusBadge";

function StatCard({ label, value, valueClass }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-white px-3 py-2.5">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-0.5 text-lg font-extrabold ${valueClass || "text-slate-800"}`}>{value}</p>
    </div>
  );
}

function DetailChart({ timeline }) {
  const games = useMemo(
    () => [...new Set(timeline.map((p) => p.game))].filter((g) => g !== "mixed"),
    [timeline]
  );
  const [game, setGame] = useState("all");

  const data = useMemo(() => {
    const points = game === "all" ? timeline : timeline.filter((p) => p.game === game);
    return points.map((p) => ({
      ...p,
      gameLabel: gameDisplayName(p.game),
      difficultyLabel: difficultyDisplayName(p.difficulty),
    }));
  }, [timeline, game]);

  if (!timeline.length) {
    return (
      <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50">
        <p className="text-sm text-slate-400">그릴 학습 기록이 없습니다.</p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
          게임
          <select
            value={game}
            onChange={(e) => setGame(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-blue-400"
          >
            <option value="all">전체 게임</option>
            {games.map((g) => (
              <option key={g} value={g}>
                {gameDisplayName(g)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="mt-3 h-60">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 4, left: -18 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#64748b" }} />
            <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#64748b" }} />
            <Tooltip
              formatter={(value, name) => [Math.round(value * 10) / 10, name]}
              labelFormatter={(label, payload) => {
                const p = payload?.[0]?.payload;
                return p ? `${label} · ${p.gameLabel} (${p.difficultyLabel})` : label;
              }}
            />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Line type="monotone" dataKey="score" name="수행점수" stroke="#2563eb" strokeWidth={2.5} dot={{ r: 2.5 }} />
            <Line type="monotone" dataKey="accuracy" name="정확도" stroke="#10b981" strokeWidth={2} dot={{ r: 2 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/**
 * 관리자 — 학생 개인 성장 리포트 Dialog (V2).
 * 데이터는 getGrowthReport(서버 집계) 결과만 표시한다.
 * - 정식 성장: 비교 가능 그룹(같은 게임·같은 난이도 6회 이상) 성장값 평균
 * - 3~5회: '성장 추세 관찰 중', 1~2회: '데이터 부족'
 * - 초기 평균 90점 이상: '초기 고득점(천장효과)' 보조 표시
 */
export default function GrowthStudentDetailDialog({ row, open, onOpenChange }) {
  const { data, loading, error, refetch } = useGrowthReport(row?.userId, open);
  const g = data?.growth;
  const groups = (g?.groups || []).filter((grp) => grp.sessions >= 3);
  const best = g?.bestGroup;
  const isFormal = g && g.scoreChange !== null;
  const highPerforming = g?.ceiling && isFormal && g.scoreChange >= -3;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-slate-800">
            {(data?.name || row?.name || "학습자")}님의 학습 성장
          </DialogTitle>
        </DialogHeader>

        {loading && (
          <div className="flex h-64 items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
          </div>
        )}
        {error && !loading && (
          <div className="flex flex-col items-center gap-3 py-10">
            <p className="text-sm text-slate-500">성장 리포트를 불러오지 못했습니다.</p>
            <button
              onClick={refetch}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              <RefreshCw className="h-4 w-4" /> 다시 시도
            </button>
          </div>
        )}

        {data && !loading && g && (
          <div className="space-y-6">
            {/* 상단 요약 */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <StatCard label="총 게임" value={`${g.totalPlays}회`} />
              <StatCard label="학습 기간" value={`${g.periodDays ?? 0}일`} />
              <StatCard
                label="초기 평균 (영역별 초기)"
                value={fmtScore(g.baseline.avgScore)}
              />
              <StatCard
                label="현재 평균 (영역별 최근)"
                value={fmtScore(g.current.avgScore)}
              />
              <StatCard
                label="총 변화"
                value={fmtChange(g.scoreChange, "점")}
                valueClass={changeColor(g.scoreChange)}
              />
              <StatCard
                label="정확도"
                value={
                  isFormal
                    ? `${fmtAcc(g.baseline.avgAcc)} → ${fmtAcc(g.current.avgAcc)}`
                    : "-"
                }
              />
              <StatCard
                label="문제당 평균 소요"
                value={
                  isFormal && g.baseline.avgSecPerQ !== null && g.current.avgSecPerQ !== null
                    ? `${fmtSec(g.baseline.avgSecPerQ)} → ${fmtSec(g.current.avgSecPerQ)}`
                    : "-"
                }
              />
              <StatCard label="최근 학습" value={g.lastDate || "-"} />
            </div>

            {/* 성장 상태 + 천장효과(초기 고득점) 보조 표시 */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">성장 상태</span>
              <GrowthStatusBadge status={g.status} />
              {g.ceiling && (
                <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
                  초기 고득점{highPerforming ? " · 상위 수준 유지" : ""}
                </span>
              )}
              <span className="text-xs text-slate-400">
                첫 학습 {g.firstDate || "-"} · 학습일 {g.learningDays}일 · 비교 가능 영역{" "}
                {g.comparableGroups ?? 0}개
              </span>
            </div>
            {g.ceiling && (
              <p className="rounded-xl border border-indigo-100 bg-indigo-50/60 px-4 py-2 text-xs leading-relaxed text-indigo-700">
                초기 평균이 90점 이상(천장효과 구간)이라 향상 가능한 점수 폭 자체가 작습니다.
                변화값은 그대로 표시하며, 단순 성장점수만으로 다른 학습자와 직접 비교하면 왜곡될 수 있습니다.
              </p>
            )}

            {/* 개인 성장 그래프 */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
              <h3 className="mb-2 text-sm font-bold text-slate-800">학습 진행에 따른 수행점수 변화</h3>
              <DetailChart timeline={data.timeline} />
            </div>

            {/* 게임별 능력 성장 카드 */}
            <div>
              <h3 className="mb-2 flex items-center gap-1.5 text-sm font-bold text-slate-800">
                <Trophy className="h-4 w-4 text-amber-500" />
                게임별 능력 성장{" "}
                <span className="text-xs font-medium text-slate-400">
                  (같은 게임·같은 난이도 · 6회 이상 정식 비교, 3~5회 관찰 중)
                </span>
              </h3>
              {groups.length > 0 ? (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {groups.map((grp) => {
                    const isBest = best && grp.key === best.key && grp.scoreChange !== null && grp.scoreChange > 0;
                    const observing = grp.status === "observing";
                    return (
                      <div
                        key={grp.key}
                        className={`rounded-xl border p-4 ${
                          isBest
                            ? "border-amber-300 bg-amber-50/60 ring-1 ring-amber-300"
                            : "border-slate-200 bg-white"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-bold text-slate-800">
                            {gameDisplayName(grp.game)}
                            <span className="ml-1 text-xs font-medium text-slate-400">
                              {difficultyDisplayName(grp.difficulty)}
                            </span>
                          </p>
                          <div className="flex items-center gap-1.5">
                            {grp.ceiling && grp.scoreChange !== null && (
                              <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                                초기 고득점
                              </span>
                            )}
                            {isBest && (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                                가장 많이 향상
                              </span>
                            )}
                          </div>
                        </div>
                        {observing ? (
                          <div className="mt-2.5">
                            <p className="text-sm font-bold text-blue-500">
                              {GROWTH_STATUS_META.observing.label}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {grp.sessions}회 학습 · 정식 성장 비교를 위해 같은 게임·난이도 6회
                              이상 학습이 필요합니다.
                            </p>
                          </div>
                        ) : (
                          <>
                            <p className="mt-2 text-lg font-extrabold text-slate-800">
                              {fmtScore(grp.baselineScore)}
                              <span className="mx-1 text-slate-300">→</span>
                              {fmtScore(grp.currentScore)}
                              <span className={`ml-2 text-sm font-bold ${changeColor(grp.scoreChange)}`}>
                                {fmtChange(grp.scoreChange, "점")}
                              </span>
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              정확도 {fmtAcc(grp.baselineAcc)} → {fmtAcc(grp.currentAcc)}
                              {grp.accChange !== null && (
                                <span className={changeColor(grp.accChange)}>
                                  {" "}({fmtChange(grp.accChange, "%p")})
                                </span>
                              )}
                              <span className="ml-2 text-slate-400">
                                {grp.sessions}회 학습 · 초기/최근 {grp.windowSize}회씩 비교
                              </span>
                            </p>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-400">
                  비교 가능한 게임 그룹(같은 게임·같은 난이도 3회 이상)이 아직 없습니다.
                </p>
              )}
            </div>

            <p className="text-xs text-slate-400">
              ※ 본 지표는 말문클릭 게임 수행 결과 기반 학습 성장 지표이며, 공인 한국어 능력과 무관합니다.
              학생 전체 성장값은 비교 가능 영역의 성장값 평균(영역별 동등 가중)입니다.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}