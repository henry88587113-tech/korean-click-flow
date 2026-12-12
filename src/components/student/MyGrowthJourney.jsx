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
import { Loader2, RefreshCw, TrendingUp, Trophy, Sparkles } from "lucide-react";
import { useGrowthReport } from "@/hooks/useGrowthReport";
import {
  fmtScore,
  fmtAcc,
  fmtChange,
  changeColor,
  gameDisplayName,
  difficultyDisplayName,
} from "@/components/admin/growth/growthUiUtils";

const PERIODS = [
  { key: "d7", label: "최근 7일" },
  { key: "d30", label: "최근 30일" },
  { key: "all", label: "전체" },
];

/**
 * 학생 마이페이지 — 📈 나의 성장 섹션.
 * "얼마나 공부했고 → 무엇이 좋아졌는가"를 쉽고 긍정적으로 보여준다.
 * 모든 수치는 getGrowthReport(서버 집계) 결과만 표시하며,
 * 3회 미만 학습자에게는 임의 그래프를 만들지 않는다.
 */
export default function MyGrowthJourney() {
  const { data, loading, error, refetch } = useGrowthReport();
  const [period, setPeriod] = useState("all");
  const [game, setGame] = useState("all");

  const g = data?.growth;
  const p = data?.periods?.[period];

  const chartGames = useMemo(
    () => [...new Set((data?.timeline || []).map((t) => t.game))].filter((x) => x !== "mixed"),
    [data?.timeline]
  );

  const chartData = useMemo(() => {
    const timeline = data?.timeline || [];
    const points = game === "all" ? timeline : timeline.filter((t) => t.game === game);
    return points.map((t) => ({
      ...t,
      gameLabel: gameDisplayName(t.game),
    }));
  }, [data?.timeline, game]);

  if (loading) {
    return (
      <div className="flex h-48 items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <Loader2 className="h-7 w-7 animate-spin text-blue-500" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-white py-12">
        <p className="text-sm text-slate-500">성장 정보를 불러오지 못했어요.</p>
        <button
          onClick={refetch}
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <RefreshCw className="h-4 w-4" /> 다시 시도
        </button>
      </div>
    );
  }

  if (!data || !g) return null;

  // 데이터 부족/관찰 중 안내 (임의 그래프/성장률 생성 금지)
  if (g.status === "insufficient" || g.status === "observing") {
    const isObserving = g.status === "observing";
    return (
      <div className="rounded-2xl border border-blue-100 bg-white p-6">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-800">
          <span aria-hidden="true">📈</span> 나의 성장
        </h2>
        <div className="mt-4 flex h-40 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50">
          <p className="px-4 text-center text-sm text-slate-400">
            조금만 더 학습하면 성장 리포트를 확인할 수 있어요.
            {isObserving ? (
              <>
                <br />
                같은 게임·같은 난이도 기준 6회 이상 학습 시 정식 성장 비교가 시작돼요.
              </>
            ) : (
              <>
                <br />
                게임을 완료할 때마다 성장 데이터가 쌓여요.
              </>
            )}
            {g.totalPlays > 0 && (
              <span className="mt-1 block text-xs text-slate-400">
                현재 완료된 학습 기록: {g.totalPlays}회
              </span>
            )}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-blue-100 bg-white p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-800">
          <span aria-hidden="true">📈</span> 나의 성장
        </h2>
        <span className="text-xs text-slate-400">같은 게임·같은 난이도 기준 · 초기 → 최근 평균</span>
      </div>

      {/* 요약 멘트 */}
      <p className="mt-3 break-keep text-sm font-semibold text-slate-700">
        이번까지 총 <span className="text-blue-600">{g.totalPlays}번</span> 학습했어요.
        말문클릭 학습 수행점수가 처음보다{" "}
        <span className={changeColor(g.scoreChange)}>{fmtChange(g.scoreChange, "점")}</span>{" "}
        {g.scoreChange !== null && g.scoreChange >= 0 ? "높아졌" : "변화했"}
        어요.
      </p>

      {/* 초기 고득점(천장효과) 보조 안내 */}
      {g.ceiling && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-2.5">
          <span aria-hidden="true">🌟</span>
          <p className="break-keep text-xs font-semibold leading-relaxed text-indigo-700">
            처음부터 높은 수준으로 시작한 학습자예요!
            {g.scoreChange !== null && g.scoreChange >= -3
              ? " 상위 수행 수준을 잘 유지하고 있어요."
              : " 초기 고득점 구간이라 점수 변화 폭이 작게 보일 수 있어요."}
          </p>
        </div>
      )}

      {/* 핵심 카드 (모바일 우선) */}
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-xl bg-slate-50 px-3 py-3">
          <p className="text-xs font-medium text-slate-400">처음</p>
          <p className="mt-0.5 text-xl font-extrabold text-slate-600">{fmtScore(g.baseline.avgScore)}점</p>
        </div>
        <div className="rounded-xl bg-blue-50 px-3 py-3">
          <p className="text-xs font-medium text-blue-400">현재</p>
          <p className="mt-0.5 text-xl font-extrabold text-blue-700">{fmtScore(g.current.avgScore)}점</p>
        </div>
        <div className="rounded-xl bg-emerald-50 px-3 py-3">
          <p className="text-xs font-medium text-emerald-500">점수 변화</p>
          <p className={`mt-0.5 text-xl font-extrabold ${changeColor(g.scoreChange)}`}>
            {fmtChange(g.scoreChange, "점")}
          </p>
        </div>
        <div className="rounded-xl bg-emerald-50 px-3 py-3">
          <p className="text-xs font-medium text-emerald-500">정확도 변화</p>
          <p className={`mt-0.5 text-xl font-extrabold ${changeColor(g.accChange)}`}>
            {fmtChange(g.accChange, "%p")}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {fmtAcc(g.baseline.avgAcc)} → {fmtAcc(g.current.avgAcc)}
          </p>
        </div>
      </div>

      {/* 학습량 → 성장 연결 */}
      <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
        <span className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-sm">
          🎮 {g.totalPlays}회 학습
        </span>
        <span className="text-slate-300">→</span>
        <span className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-sm">
          🎯 정확도 {fmtChange(g.accChange, "%p")}
        </span>
        <span className="text-slate-300">→</span>
        <span className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-sm">
          ⭐ 수행점수 {fmtChange(g.scoreChange, "점")}
        </span>
      </div>

      {/* 가장 많이 성장한 영역 */}
      {g.bestGroup && g.bestGroup.scoreChange > 0 && (
        <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
          <Trophy className="h-5 w-5 shrink-0 text-amber-500" />
          <p className="break-keep text-sm font-bold text-amber-800">
            가장 많이 성장한 영역: {gameDisplayName(g.bestGroup.game)}
            <span className="ml-1 text-xs font-medium text-amber-600">
              ({difficultyDisplayName(g.bestGroup.difficulty)})
            </span>{" "}
            <span className="text-emerald-600">{fmtChange(g.bestGroup.scoreChange, "점")}</span>
          </p>
        </div>
      )}

      {/* 기간 선택 */}
      <div className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-800">최근 성장도</h3>
          <div className="flex gap-1.5">
            {PERIODS.map((pd) => (
              <button
                key={pd.key}
                onClick={() => setPeriod(pd.key)}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  period === pd.key
                    ? "bg-blue-600 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:border-blue-300"
                }`}
              >
                {pd.label}
              </button>
            ))}
          </div>
        </div>
        {p && (
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-100 bg-white px-3 py-2.5">
              <p className="text-xs font-medium text-slate-400">게임</p>
              <p className="mt-0.5 text-base font-extrabold text-slate-800">{p.plays}회</p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-white px-3 py-2.5">
              <p className="text-xs font-medium text-slate-400">평균 수행점수</p>
              <p className="mt-0.5 text-base font-extrabold text-slate-800">{fmtScore(p.avgScore)}점</p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-white px-3 py-2.5">
              <p className="text-xs font-medium text-slate-400">점수 변화(초기 대비)</p>
              <p className={`mt-0.5 text-base font-extrabold ${changeColor(p.scoreChangeVsBaseline)}`}>
                {fmtChange(p.scoreChangeVsBaseline, "점")}
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-white px-3 py-2.5">
              <p className="text-xs font-medium text-slate-400">정확도 변화(초기 대비)</p>
              <p className={`mt-0.5 text-base font-extrabold ${changeColor(p.accChangeVsBaseline)}`}>
                {fmtChange(p.accChangeVsBaseline, "%p")}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* 개인 성장 그래프 */}
      <div className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
            <TrendingUp className="h-4 w-4 text-blue-500" />
            나의 수행점수 변화 그래프
          </h3>
          {chartGames.length > 0 && (
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              게임
              <select
                value={game}
                onChange={(e) => setGame(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-blue-400"
              >
                <option value="all">전체</option>
                {chartGames.map((cg) => (
                  <option key={cg} value={cg}>
                    {gameDisplayName(cg)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {chartData.length > 0 ? (
          <div className="mt-3 h-56 md:h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 8, right: 10, bottom: 4, left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#64748b" }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "#64748b" }} />
                <Tooltip
                  formatter={(value, name) => [Math.round(value * 10) / 10, name]}
                  labelFormatter={(label, payload) => {
                    const pt = payload?.[0]?.payload;
                    return pt ? `${label} · ${pt.gameLabel}` : label;
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="score" name="수행점수" stroke="#2563eb" strokeWidth={2.5} dot={{ r: 2 }} />
                <Line type="monotone" dataKey="accuracy" name="정확도" stroke="#10b981" strokeWidth={2} dot={{ r: 2 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="mt-3 flex h-40 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50">
            <p className="text-sm text-slate-400">선택한 게임의 학습 기록이 아직 없어요.</p>
          </div>
        )}
      </div>

      <p className="mt-4 flex items-start gap-1.5 text-xs text-slate-400">
        <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        본 지표는 말문클릭 게임 학습 수행 결과 기반 성장 지표이며, 공인 한국어 능력과 무관합니다.
        첫 학습 {g.firstDate || "-"} · 학습일 {g.learningDays}일
      </p>
    </div>
  );
}