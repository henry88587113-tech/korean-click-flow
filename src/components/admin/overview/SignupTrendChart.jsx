import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { UserPlus, Loader2, Inbox } from "lucide-react";

export default function SignupTrendChart({ data, loading }) {
  const { rows = [], total = 0 } = data || {};
  const isEmpty = !loading && total === 0;

  return (
    <Card className="border-slate-200">
      <CardHeader>
        <CardTitle className="flex items-center justify-between text-slate-800">
          <span className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-blue-600" />
            최근 7일 회원 가입 추이
          </span>
          <span className="text-sm font-bold text-blue-600">총 {total}명</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <ChartSkeleton />
        ) : isEmpty ? (
          <EmptyState text="최근 7일 신규 가입 회원이 없습니다." />
        ) : (
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="#94a3b8" interval={0} />
                <YAxis allowDecimals tick={{ fontSize: 11 }} stroke="#94a3b8" />
                <Tooltip
                  cursor={{ fill: "rgba(59,130,246,0.08)" }}
                  formatter={(v) => [`${v}명`, "신규 회원"]}
                  contentStyle={{ borderRadius: 8, fontSize: 12 }}
                />
                <Bar dataKey="count" name="신규 회원" fill="#3b82f6" radius={[6, 6, 0, 0]} maxBarSize={40} />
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