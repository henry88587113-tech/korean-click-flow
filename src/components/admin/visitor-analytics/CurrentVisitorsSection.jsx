import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Users } from "lucide-react";
import { getPageName, getCountryName, formatDuration } from "@/lib/visitorAnalyticsStats";

export default function CurrentVisitorsSection({ liveList, onRowClick, excludeAdmin, onToggleExcludeAdmin }) {
  const rows = excludeAdmin ? liveList.filter((v) => v.user_role !== "admin") : liveList;
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Users className="h-4 w-4 text-blue-600" /> 현재 접속자 ({rows.length}명)
          </CardTitle>
          <Button variant={excludeAdmin ? "default" : "outline"} size="sm" className="h-9 min-h-[44px]" onClick={onToggleExcludeAdmin}>
            관리자 제외 {excludeAdmin ? "ON" : "OFF"}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">최근 2분 내 접속자가 없습니다.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-xs text-slate-500">
                  <th className="px-2 py-2 text-left">닉네임/게스트</th>
                  <th className="px-2 py-2 text-left">로그인</th>
                  <th className="px-2 py-2 text-left">역할</th>
                  <th className="px-2 py-2 text-left">페이지</th>
                  <th className="px-2 py-2 text-left">기기</th>
                  <th className="px-2 py-2 text-left">브라우저</th>
                  <th className="px-2 py-2 text-left">OS</th>
                  <th className="px-2 py-2 text-left">국가</th>
                  <th className="px-2 py-2 text-left">마지막 활동</th>
                  <th className="px-2 py-2 text-left">경과</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((v) => {
                  const elapsed = Date.now() - new Date(v.last_seen_at).getTime();
                  return (
                    <tr key={v.id || v.visitor_key} className="cursor-pointer border-b last:border-0 hover:bg-slate-50" onClick={() => onRowClick(v)}>
                      <td className="px-2 py-2 font-medium">{v.is_authenticated ? (v.nickname || "사용자") : "게스트"}</td>
                      <td className="px-2 py-2">{v.is_authenticated ? "✓" : "—"}</td>
                      <td className="px-2 py-2">{v.user_role || "게스트"}</td>
                      <td className="px-2 py-2 max-w-[140px] truncate" title={v.current_path}>{getPageName(v.current_path)}</td>
                      <td className="px-2 py-2">{v.device_type}</td>
                      <td className="px-2 py-2">{v.browser_name || "—"}</td>
                      <td className="px-2 py-2">{v.operating_system || "—"}</td>
                      <td className="px-2 py-2">{getCountryName(v.country_code)}</td>
                      <td className="px-2 py-2">{new Date(v.last_seen_at).toLocaleTimeString("ko-KR")}</td>
                      <td className="px-2 py-2">{formatDuration(Math.floor(elapsed / 1000))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}