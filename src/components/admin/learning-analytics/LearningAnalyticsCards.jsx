import React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { TrendingUp, TrendingDown, Target, UserMinus } from "lucide-react";
import { SCORE_DIFFICULTY_OPTIONS } from "@/lib/learningAnalyticsStats";

const SELECT =
  "h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 focus:border-blue-400 focus:outline-none";

/** 학습 분석 요약 카드 4종(클릭 시 상세 목록 열림). */
export default function LearningAnalyticsCards({
  increase,
  decrease,
  scoreUp,
  inactive,
  scoreDifficulty,
  onScoreDifficultyChange,
  onOpenCard,
}) {
  const avgIncrease = (() => {
    const rates = increase.filter((r) => Number.isFinite(r.rate)).map((r) => r.rate);
    if (!rates.length) return null;
    return Math.round((rates.reduce((a, b) => a + b, 0) / rates.length) * 100);
  })();
  const bestIncrease = increase[0]
    ? { name: increase[0].nickname, rate: increase[0].rate }
    : null;

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {/* 학습 증가 */}
      <Card
        className="cursor-pointer border-emerald-100 transition hover:border-emerald-300 hover:shadow-md"
        onClick={() => onOpenCard("increase")}
      >
        <CardContent className="p-5">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-800">학습 증가 학생</h3>
          </div>
          <p className="mt-3 text-2xl font-bold text-emerald-600">{increase.length}명</p>
          <div className="mt-2 space-y-0.5 text-xs text-slate-500">
            <p>최고 증가율: {bestIncrease ? `${bestIncrease.name} (${Number.isFinite(bestIncrease.rate) ? `+${Math.round(bestIncrease.rate * 100)}%` : "신규"})` : "—"}</p>
            <p>평균 증가율: {avgIncrease != null ? `+${avgIncrease}%` : "—"}</p>
          </div>
          <p className="mt-2 text-xs text-slate-400">클릭하여 목록 보기</p>
        </CardContent>
      </Card>

      {/* 학습 감소 */}
      <Card
        className="cursor-pointer border-red-100 transition hover:border-red-300 hover:shadow-md"
        onClick={() => onOpenCard("decrease")}
      >
        <CardContent className="p-5">
          <div className="flex items-center gap-2">
            <TrendingDown className="h-5 w-5 text-red-500" />
            <h3 className="text-sm font-bold text-slate-800">학습 감소 학생</h3>
          </div>
          <p className="mt-3 text-2xl font-bold text-red-500">{decrease.length}명</p>
          <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
            <Badge tone="amber" count={decrease.filter((d) => d.badge === "주의").length} label="주의" />
            <Badge tone="orange" count={decrease.filter((d) => d.badge === "경고").length} label="경고" />
            <Badge tone="red" count={decrease.filter((d) => d.badge === "위험").length} label="위험" />
          </div>
          <p className="mt-2 text-xs text-slate-400">클릭하여 목록 보기</p>
        </CardContent>
      </Card>

      {/* 점수 상승 */}
      <Card
        className="cursor-pointer border-blue-100 transition hover:border-blue-300 hover:shadow-md"
        onClick={() => onOpenCard("scoreUp")}
      >
        <CardContent className="p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Target className="h-5 w-5 text-blue-600" />
              <h3 className="text-sm font-bold text-slate-800">점수(정확도) 상승 학생</h3>
            </div>
            <select
              value={scoreDifficulty}
              onChange={(e) => onScoreDifficultyChange(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              className={SELECT}
              aria-label="난이도 필터"
            >
              {SCORE_DIFFICULTY_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <p className="mt-3 text-2xl font-bold text-blue-600">{scoreUp.length}명</p>
          <p className="mt-2 text-xs text-slate-500">최근 10세션 vs 이전 10세션, +5%p 이상</p>
          <p className="mt-2 text-xs text-slate-400">클릭하여 목록 보기</p>
        </CardContent>
      </Card>

      {/* 장기 미접속 */}
      <Card
        className="cursor-pointer border-amber-100 transition hover:border-amber-300 hover:shadow-md"
        onClick={() => onOpenCard("inactive")}
      >
        <CardContent className="p-5">
          <div className="flex items-center gap-2">
            <UserMinus className="h-5 w-5 text-amber-600" />
            <h3 className="text-sm font-bold text-slate-800">장기 미접속 학생</h3>
          </div>
          <p className="mt-3 text-2xl font-bold text-amber-600">{inactive.length}명</p>
          <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
            <Badge tone="amber" count={inactive.filter((d) => d.status === "caution").length} label="7일+" />
            <Badge tone="orange" count={inactive.filter((d) => d.status === "warn").length} label="14일+" />
            <Badge tone="red" count={inactive.filter((d) => d.status === "long").length} label="30일+" />
            <Badge tone="slate" count={inactive.filter((d) => d.status === "none").length} label="학습 없음" />
          </div>
          <p className="mt-2 text-xs text-slate-400">클릭하여 목록 보기</p>
        </CardContent>
      </Card>
    </div>
  );
}

function Badge({ tone, count, label }) {
  const styles = {
    amber: "bg-amber-50 text-amber-700",
    orange: "bg-orange-50 text-orange-700",
    red: "bg-red-50 text-red-700",
    slate: "bg-slate-100 text-slate-600",
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 ${styles[tone] || styles.slate}`}>
      {label} {count}명
    </span>
  );
}