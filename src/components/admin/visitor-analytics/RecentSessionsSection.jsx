import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Clock } from "lucide-react";
import { getPageName, getCountryName, formatDuration } from "@/lib/visitorAnalyticsStats";

export default function RecentSessionsSection({ sessions }) {
  const recent = [...sessions]
    .sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime())
    .slice(0, 20);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <Clock className="h-4 w-4 text-blue-600" /> 최근 방문 세션
        </CardTitle>
      </CardHeader>
      <CardContent>
        {recent.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">데이터 없음</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-xs text-slate-500">
                  <th className="px-2 py-2 text-left">시작</th>
                  <th className="px-2 py-2 text-left">로그인</th>
                  <th className="px-2 py-2 text-left">진입 페이지</th>
                  <th className="px-2 py-2 text-left">기기</th>
                  <th className="px-2 py-2 text-right">PV</th>
                  <th className="px-2 py-2 text-right">체류</th>
                  <th className="px-2 py-2 text-left">상태</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((s) => (
                  <tr key={s.id} className="border-b last:border-0">
                    <td className="px-2 py-2 whitespace-nowrap">{new Date(s.started_at).toLocaleString("ko-KR", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })}</td>
                    <td className="px-2 py-2">{s.is_authenticated ? "✓" : "—"}</td>
                    <td className="px-2 py-2 max-w-[120px] truncate" title={s.entry_path}>{getPageName(s.entry_path)}</td>
                    <td className="px-2 py-2">{s.device_type}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{s.page_view_count || 1}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{formatDuration(s.duration_seconds || 0)}</td>
                    <td className="px-2 py-2">
                      <span className={`rounded px-1.5 py-0.5 text-xs ${s.status === "active" ? "bg-emerald-50 text-emerald-600" : "bg-slate-100 text-slate-500"}`}>
                        {s.status === "active" ? "활성" : "종료"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}