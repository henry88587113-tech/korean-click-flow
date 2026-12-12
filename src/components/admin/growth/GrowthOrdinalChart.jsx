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
import { Repeat } from "lucide-react";

/**
 * 관리자 — 회차별 학습 효과 상승 그래프.
 * 모든 학습자의 완료 세션을 '그 사람의 몇 번째 학습인지'로 묶어(1회차…10회차+)
 * 회차가 쌓일수록 평균 수행점수·정답률이 어떻게 변하는지 보여준다.
 */
export default function GrowthOrdinalChart({ series }) {
  const hasData = Array.isArray(series) && series.length > 0;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <Repeat className="h-4 w-4 text-blue-600" />
          회차별 학습 효과 상승 추이
        </h3>
        <span className="text-xs text-slate-400">학습자별 1회차 → 10회차+</span>
      </div>

      {hasData ? (
        <div className="mt-4 h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={series} margin={{ top: 8, right: 12, bottom: 4, left: -18 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#64748b" }} />
              <Tooltip
                formatter={(value, name) => [Math.round(value * 10) / 10, name]}
                labelFormatter={(label, payload) => {
                  const p = payload?.[0]?.payload;
                  return p ? `${label} · ${p.students}명 · ${p.sessions}세션` : label;
                }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line type="monotone" dataKey="avgScore" name="평균 수행점수" stroke="#2563eb" strokeWidth={2.5} dot={{ r: 3 }} connectNulls />
              <Line type="monotone" dataKey="avgAcc" name="평균 정답률" stroke="#10b981" strokeWidth={2} dot={{ r: 3 }} connectNulls />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="mt-4 flex h-56 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50">
          <p className="text-sm text-slate-400">아직 회차 추이를 그릴 학습 기록이 없습니다.</p>
        </div>
      )}
      <p className="mt-3 text-xs leading-relaxed text-slate-400">
        첫 학습을 1회차로 두고, 학습을 반복할수록 평균 점수·정답률이 오르는지 보여줍니다.
        회차마다 학습 인원이 달라질 수 있어 학생 수(N)를 함께 표시합니다.
      </p>
    </div>
  );
}
