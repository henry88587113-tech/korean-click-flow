import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";
import { Activity, Loader2, Inbox } from "lucide-react";

export default function LearningActivityChart({ data, loading }) {
  const { rows = [], totalSessions = 0, totalLearners = 0 } = data || {};
  const isEmpty = !loading && totalSessions === 0;

  return (
    <Card className="border-slate-200">
      <CardHeader>
        <CardTitle className="flex items-center justify-between text-slate-800">
          <span className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-emerald-600" />
            최근 7일 학습 활동
          </span>
          <span className="text-xs font-medium text-slate-500">
            완료 {totalSessions}건 · 학습자 {totalLearners}명
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <ChartSkeleton />
        ) : isEmpty ? (
          <EmptyState text="최근 7일 완료된 학습 세션이 없습니다." />
        ) : (
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={rows} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="#94a3b8" interval={0} />
                <YAxis allowDecimals tick={{ fontSize: 11 }} stroke="#94a3b8" />
                <Tooltip
                  cursor={{ fill: "rgba(16,185,129,0.08)" }}
                  formatter={(v, name) => [`${v}${name === "완료 세션" ? "건" : "명"}`, name]}
                  contentStyle={{ borderRadius: 8, fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="sessions" name="완료 세션" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={32} />
                <Line type="monotone" dataKey="learners" name="고유 학습자" stroke="#f59e0b" strokeWidth={2} dot={{ r: 3 }} />
              </ComposedChart>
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