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
import { LineChart as LineChartIcon } from "lucide-react";

/**
 * 관리자 — 전체 학생 평균 성장 그래프(주간 추세).
 * 실제 데이터가 존재하는 주만 표시한다.
 */
export default function GrowthOverallChart({ series }) {
  const hasData = Array.isArray(series) && series.length > 0;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <LineChartIcon className="h-4 w-4 text-blue-600" />
          전체 학생 평균 성장 그래프
        </h3>
        <span className="text-xs text-slate-400">주차별 평균 (실제 기록이 있는 주만)</span>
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
              <Line type="monotone" dataKey="avgScore" name="평균 수행점수" stroke="#2563eb" strokeWidth={2.5} dot={{ r: 3 }} />
              <Line type="monotone" dataKey="avgAcc" name="평균 정확도" stroke="#10b981" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="mt-4 flex h-56 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50">
          <p className="text-sm text-slate-400">아직 추세를 그릴 만큼 학습 기록이 없습니다.</p>
        </div>
      )}
      <p className="mt-3 text-xs text-slate-400">
        각 학습자의 첫 학습 시점을 '초기'로 하여, 학습 진행 주차에 따른 평균 수행점수·정확도 변화를 보여줍니다.
      </p>
    </div>
  );
}