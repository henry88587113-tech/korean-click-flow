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
  aggregateByWeekday,
  formatDurationShort,
} from "@/lib/learningActivityStats";

function ChartTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm">
      <p className="font-semibold text-slate-700">{d.label}요일</p>
      <p className="mt-0.5 text-slate-600">훈련 시간: {formatDurationShort(d.totalSeconds)}</p>
      <p className="text-slate-500">세션 수: {d.sessionCount}회</p>
      <p className="text-slate-500">고유 학생: {d.uniqueStudents}명</p>
    </div>
  );
}

/** 관리자 요일별 통계 (월~일, 총 훈련시간 막대 + 세션/고유학생/가장 활발 요일). */
export default function WeekdayStatsCard({ sessions, timezone }) {
  const data = useMemo(
    () =>
      aggregateByWeekday(sessions, timezone).map((w) => ({
        ...w,
        minutes: Math.round(w.totalSeconds / 60),
      })),
    [sessions, timezone]
  );
  const total = data.reduce((s, w) => s + w.totalSeconds, 0);
  const best = data.reduce(
    (acc, w) => (w.totalSeconds > acc.totalSeconds ? w : acc),
    { totalSeconds: -1, label: "기록 없음" }
  );
  const totalSessions = data.reduce((s, w) => s + w.sessionCount, 0);

  return (
    <Card className="border-slate-200">
      <CardHeader>
        <CardTitle className="text-slate-800">요일별 학습 통계</CardTitle>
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
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#64748b" }} tickLine={false} axisLine={{ stroke: "#e2e8f0" }} />
                <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}분`} width={40} />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: "#f1f5f9" }} />
                <Bar dataKey="minutes" radius={[6, 6, 0, 0]} fill="#6366f1" maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
              <Stat label="가장 활발한 요일" value={best.totalSeconds > 0 ? `${best.label}요일` : "기록 없음"} />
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