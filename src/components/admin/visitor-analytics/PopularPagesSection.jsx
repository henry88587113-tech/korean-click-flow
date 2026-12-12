import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileText } from "lucide-react";

export default function PopularPagesSection({ pages, excludeAdmin, onToggleExcludeAdmin }) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-sm">
            <FileText className="h-4 w-4 text-blue-600" /> 인기 페이지
          </CardTitle>
          <Button variant={excludeAdmin ? "default" : "outline"} size="sm" className="h-9 min-h-[44px]" onClick={onToggleExcludeAdmin}>
            관리자 제외 {excludeAdmin ? "ON" : "OFF"}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {pages.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">데이터 없음</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-xs text-slate-500">
                  <th className="px-2 py-2 text-left">페이지</th>
                  <th className="px-2 py-2 text-right">방문자</th>
                  <th className="px-2 py-2 text-right">세션</th>
                  <th className="px-2 py-2 text-right">PV</th>
                  <th className="px-2 py-2 text-right">체류</th>
                  <th className="px-2 py-2 text-right">이탈률</th>
                  <th className="px-2 py-2 text-right">로그인%</th>
                </tr>
              </thead>
              <tbody>
                {pages.slice(0, 20).map((p) => (
                  <tr key={p.path} className="border-b last:border-0">
                    <td className="px-2 py-2">
                      <span className="font-medium">{p.name}</span>
                      <span className="ml-1 text-xs text-slate-400">{p.path}</span>
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">{p.visitors}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{p.sessions}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{p.pageViews}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{p.avgDuration}초</td>
                    <td className="px-2 py-2 text-right tabular-nums">{p.bounceRate}%</td>
                    <td className="px-2 py-2 text-right tabular-nums">{p.loginRatio}%</td>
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