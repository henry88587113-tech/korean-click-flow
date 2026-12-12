import { Users, TrendingUp, Target, Percent, Activity, Minus } from "lucide-react";
import { fmtScore, fmtAcc, fmtChange, changeColor } from "./growthUiUtils";

/**
 * 관리자 학습 성장 분석 — 최상단 KPI 카드 (V2).
 * 모든 수치는 서버가 실제 GameSession 기록으로 계산한 값만 표시하며,
 * 평균값에는 분석 대상 표본수 N을 함께 표시한다.
 * 평균/비율은 '성장 분석 가능(정식 성장값 보유) 학습자' 기준이다.
 */
export default function GrowthOverviewCards({ overview, audience, audienceCounts, totalMembers }) {
  if (!overview) return null;
  const n = overview.n;
  const nSub = `N=${n} (성장 분석 가능 학습자)`;

  const cards = [
    {
      icon: Users,
      label: "분석 대상 학습자",
      value: `${overview.totalLearners}명`,
      sub:
        audience === "learner"
          ? `실제 학습자 ${audienceCounts?.learner ?? 0}명 중 · 관찰 중 ${overview.observingCount} · 데이터 부족 ${overview.insufficientCount}`
          : audience === "internal"
            ? `테스트/내부 ${audienceCounts?.internal ?? 0}명 중`
            : `완료 세션 보유 ${overview.totalLearners}명 · 전체 회원 ${totalMembers}명`,
    },
    {
      icon: Users,
      label: "성장 분석 가능 학습자",
      value: `${overview.analyzableCount}명`,
      sub: `관찰 중 ${overview.observingCount}명 · 데이터 부족 ${overview.insufficientCount}명`,
    },
    { icon: Activity, label: "평균 학습 횟수", value: overview.avgPlays === null ? "-" : `${Math.round(overview.avgPlays)}회`, sub: nSub },
    { icon: Target, label: "초기 평균 수행점수", value: fmtScore(overview.avgBaselineScore), sub: nSub },
    { icon: Target, label: "현재 평균 수행점수", value: fmtScore(overview.avgCurrentScore), sub: nSub },
    {
      icon: TrendingUp,
      label: "평균 수행점수 변화",
      value: fmtChange(overview.avgScoreChange, "점"),
      sub: nSub,
      valueClass: changeColor(overview.avgScoreChange),
    },
    { icon: Percent, label: "초기 평균 정확도", value: fmtAcc(overview.avgBaselineAcc), sub: nSub },
    { icon: Percent, label: "현재 평균 정확도", value: fmtAcc(overview.avgCurrentAcc), sub: nSub },
    {
      icon: Percent,
      label: "평균 정확도 변화",
      value: fmtChange(overview.avgAccChange, "%p"),
      sub: nSub,
      valueClass: changeColor(overview.avgAccChange),
    },
    {
      icon: TrendingUp,
      label: "향상 학습자 비율",
      value: overview.improvedPercent === null ? "-" : `${overview.improvedPercent}%`,
      sub: `수행점수 +3점 이상 · ${nSub}`,
      valueClass: "text-emerald-600",
    },
    {
      icon: Minus,
      label: "유지 학습자 비율",
      value: overview.maintainedPercent === null ? "-" : `${overview.maintainedPercent}%`,
      sub: `수행점수 -3~+3점 미만 · ${nSub}`,
      valueClass: "text-slate-500",
    },
    {
      icon: TrendingUp,
      label: "하락 학습자 비율",
      value: overview.declinedPercent === null ? "-" : `${overview.declinedPercent}%`,
      sub: `수행점수 -3점 이하 · ${nSub}`,
      valueClass: "text-red-600",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
      {cards.map((c) => {
        const Icon = c.icon;
        return (
          <div key={c.label} className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                <Icon className="h-4 w-4" />
              </span>
              <p className="text-xs font-semibold text-slate-500">{c.label}</p>
            </div>
            <p className={`mt-2.5 text-2xl font-extrabold ${c.valueClass || "text-slate-800"}`}>{c.value}</p>
            <p className="mt-1 text-xs text-slate-400">{c.sub}</p>
          </div>
        );
      })}
    </div>
  );
}