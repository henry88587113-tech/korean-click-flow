import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from "recharts";
import { Clock, Loader2, Inbox } from "lucide-react";
import { formatHourLabel } from "@/lib/adminOverviewUtils";

export default function TodayHourlyChart({ data, loading }) {
  const { rows = [], peakHour = null, total = 0 } = data || {};
  const isEmpty = !loading && total === 0;
  const chartRows = rows.map((r) => ({ ...r, label: formatHourLabel(r.hour) }));

  return (
    <Card className="border-slate-200">
      <CardHeader>
        <CardTitle className="flex items-center justify-between text-slate-800">
          <span className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-rose-600" />
            오늘 학습 시간대
          </span>
          <span className="text-xs font-medium text-slate-500">
            {peakHour != null ? `가장 활발: ${formatHourLabel(peakHour)}` : `완료 ${total}건`}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <ChartSkeleton />
        ) : isEmpty ? (
          <EmptyState text="오늘 완료된 학습 세션이 없습니다." />
        ) : (
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartRows} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} stroke="#94a3b8" interval={1} />
                <YAxis allowDecimals tick={{ fontSize: 11 }} stroke="#94a3b8" />
                <Tooltip
                  cursor={{ fill: "rgba(244,63,94,0.08)" }}
                  formatter={(v) => [`${v}건`, "완료 세션"]}
                  contentStyle={{ borderRadius: 8, fontSize: 12 }}
                />
                <Bar dataKey="count" name="완료 세션" radius={[4, 4, 0, 0]} maxBarSize={20}>
                  {chartRows.map((r) => (
                    <Cell key={r.hour} fill={r.hour === peakHour ? "#e11d48" : "#fb7185"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ChartSkeleton() {
  return (
    <div className="flex h-[220px] items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin text-slate-300" />
    </div>
  );
}

function EmptyState({ text }) {
  return (
    <div className="flex h-[220px] flex-col items-center justify-center text-center">
      <Inbox className="h-8 w-8 text-slate-300" />
      <p className="mt-2 text-sm text-slate-400">{text}</p>
    </div>
  );
}