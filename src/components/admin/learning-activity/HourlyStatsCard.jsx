import React, { useMemo } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  aggregateByHour,
  formatDurationShort,
} from "@/lib/learningActivityStats";

function ChartTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm">
      <p className="font-semibold text-slate-700">{d.label}</p>
      <p className="mt-0.5 text-slate-600">훈련 시간: {formatDurationShort(d.totalSeconds)}</p>
      <p className="text-slate-500">세션 수: {d.sessionCount}회</p>
      <p className="text-slate-500">고유 학생: {d.uniqueStudents}명</p>
    </div>
  );
}

/** 관리자 시간대별 통계 (0~23시). */
export default function HourlyStatsCard({ sessions, timezone }) {
  const data = useMemo(
    () =>
      aggregateByHour(sessions, timezone).map((h) => ({
        ...h,
        minutes: Math.round(h.totalSeconds / 60),
      })),
    [sessions, timezone]
  );
  const total = data.reduce((s, h) => s + h.totalSeconds, 0);
  const best = data.reduce(
    (acc, h) => (h.totalSeconds > acc.totalSeconds ? h : acc),
    { totalSeconds: -1, label: "기록 없음" }
  );
  const totalSessions = data.reduce((s, h) => s + h.sessionCount, 0);

  return (
    <Card className="border-slate-200">
      <CardHeader>
        <CardTitle className="text-slate-800">시간대별 학습 통계</CardTitle>
      </CardHeader>
      <CardContent>
        {total === 0 ? (
          <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50">
            <p className="text-sm text-slate-400">학습 기록이 없습니다.</p>
          </div>
        ) : (
          <>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={{ stroke: "#e2e8f0" }} interval={1} />
                <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}분`} width={40} />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: "#f1f5f9" }} />
                <Bar dataKey="minutes" radius={[4, 4, 0, 0]} fill="#0ea5e9" maxBarSize={20} />
              </BarChart>
            </ResponsiveContainer>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
              <Stat label="가장 활발한 시간대" value={best.totalSeconds > 0 ? best.label : "기록 없음"} />
              <Stat label="전체 세션 수" value={`${totalSessions}회`} />
              <Stat label="총 훈련 시간" value={formatDurationShort(total)} />
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2">
      <p className="text-slate-500">{label}</p>
      <p className="mt-0.5 text-sm font-bold text-slate-700">{value}</p>
    </div>
  );
}