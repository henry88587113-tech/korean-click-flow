import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ExternalLink } from "lucide-react";
import { formatDuration } from "@/lib/visitorAnalyticsStats";

export default function ReferrerAnalyticsSection({ referrers }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <ExternalLink className="h-4 w-4 text-blue-600" /> 유입 경로 분석
        </CardTitle>
      </CardHeader>
      <CardContent>
        {referrers.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">데이터 없음</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-xs text-slate-500">
                  <th className="px-2 py-2 text-left">유입 채널</th>
                  <th className="px-2 py-2 text-right">방문자</th>
                  <th className="px-2 py-2 text-right">세션</th>
                  <th className="px-2 py-2 text-right">평균 체류</th>
                  <th className="px-2 py-2 text-right">이탈률</th>
                </tr>
              </thead>
              <tbody>
                {referrers.map((r) => (
                  <tr key={r.channel} className="border-b last:border-0">
                    <td className="px-2 py-2 font-medium">{r.channel}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{r.visitors}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{r.sessions}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{formatDuration(r.avgDuration)}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{r.bounceRate}%</td>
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