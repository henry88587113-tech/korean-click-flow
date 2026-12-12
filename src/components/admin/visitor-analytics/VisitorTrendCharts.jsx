import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ResponsiveContainer, AreaChart, Area, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from "recharts";

function EmptyChart({ label }) {
  return <div className="flex h-40 items-center justify-center text-sm text-slate-400">{label}</div>;
}

export default function VisitorTrendCharts({ daily, hourly, weekday, newReturning }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle className="text-sm">일자별 방문자 추세</CardTitle></CardHeader>
        <CardContent>
          {daily.length === 0 ? <EmptyChart label="데이터 없음" /> : (
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={daily}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area type="monotone" dataKey="uniqueVisitors" name="고유 방문자" stroke="#3b82f6" fill="#3b82f633" />
                <Area type="monotone" dataKey="sessions" name="세션" stroke="#10b981" fill="#10b98133" />
                <Area type="monotone" dataKey="pageViews" name="페이지뷰" stroke="#f59e0b" fill="#f59e0b33" />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">
            시간대별 방문자{hourly.peakHour !== null && <span className="ml-2 text-blue-500">· 최대 {hourly.peakHour}시</span>}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {hourly.hours.every((h) => h.visitors === 0) ? <EmptyChart label="데이터 없음" /> : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={hourly.hours}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={2} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="visitors" name="방문자" fill="#8b5cf6" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-sm">요일별 방문자</CardTitle></CardHeader>
        <CardContent>
          {weekday.every((d) => d.visitors === 0) ? <EmptyChart label="데이터 없음" /> : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={weekday}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="visitors" name="방문자" fill="#3b82f6" radius={[3, 3, 0, 0]} />
                <Bar dataKey="avgDuration" name="평균 체류(초)" fill="#f59e0b" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-sm">신규 vs 재방문</CardTitle></CardHeader>
        <CardContent>
          {newReturning.length === 0 ? <EmptyChart label="데이터 없음" /> : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={newReturning}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="new" name="신규" stackId="a" fill="#10b981" radius={[0, 0, 0, 0]} />
                <Bar dataKey="returning" name="재방문" stackId="a" fill="#6366f1" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>
    </div>
  );
}