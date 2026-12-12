import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  LabelList,
} from "recharts";
import { BarChart3 } from "lucide-react";
import { fmtChange } from "./growthUiUtils";

/**
 * 관리자 — 학습 횟수 구간별 평균 수행점수 변화 (V2 신뢰도 강화).
 * - 각 구간의 표본수 N을 막대 위에 표시한다.
 * - N < 5 구간은 '표본 부족'으로 표시하되, 값을 임의로 제거하지 않는다.
 * - 정식 성장값 보유 학습자(비교 가능 그룹 6회 이상)만 집계한다.
 */
export default function GrowthPlayBinsChart({ bins }) {
  const hasData = Array.isArray(bins) && bins.some((b) => b.students > 0);
  const smallSampleBins = (bins || []).filter((b) => b.smallSample);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <BarChart3 className="h-4 w-4 text-blue-600" />
          학습 횟수 구간별 평균 수행점수 변화
        </h3>
        <span className="text-xs text-slate-400">성장 분석 가능 학습자 집계</span>
      </div>

      {hasData ? (
        <div className="mt-4 h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={bins} margin={{ top: 20, right: 12, bottom: 4, left: -18 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} />
              <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
              <Tooltip
                formatter={(value, name, item) => {
                  const payload = item?.payload;
                  if (name !== "평균 수행점수 변화") return [value, name];
                  if (value === null || value === undefined) return ["데이터 없음", name];
                  return [
                    `${fmtChange(value, "점")}${payload?.smallSample ? " (표본 부족)" : ""}`,
                    `N=${payload?.students ?? 0}`,
                  ];
                }}
              />
              <Bar dataKey="avgGrowth" name="평균 수행점수 변화" fill="#2563eb" radius={[6, 6, 0, 0]} maxBarSize={48}>
                <LabelList
                  dataKey="students"
                  position="top"
                  formatter={(v) => (v ? `N=${v}` : "")}
                  style={{ fontSize: 11, fill: "#64748b", fontWeight: 600 }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="mt-4 flex h-56 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50">
          <p className="text-sm text-slate-400">아직 집계 가능한 학습 기록이 없습니다.</p>
        </div>
      )}

      {/* 표본 부족 구간 안내 */}
      {smallSampleBins.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-amber-600">표본 부족</span>
          {smallSampleBins.map((b) => (
            <span
              key={b.label}
              className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700"
            >
              {b.label} N={b.students}
            </span>
          ))}
          <span className="text-[11px] text-slate-400">(N&lt;5 구간은 참고용으로만 확인하세요)</span>
        </div>
      )}

      <p className="mt-3 text-xs leading-relaxed text-slate-400">
        같은 게임·같은 난이도 기준 초기(최초 3~5회) 대비 최근(최근 3~5회) 수행점수 변화의 구간 평균입니다.
        막대 위 N은 해당 구간 학습자 수(표본수)입니다.
      </p>
    </div>
  );
}