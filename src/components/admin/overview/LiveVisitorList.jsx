import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Globe, Loader2, Inbox, Smartphone, Tablet, Monitor, ChevronRight, UserCircle2 } from "lucide-react";
import MemberDetailSheet from "@/components/admin/MemberDetailSheet";

const DEVICE_LABELS = { mobile: "모바일", tablet: "태블릿", desktop: "PC", unknown: "기기 미상" };
const DEVICE_ICONS = { mobile: Smartphone, tablet: Tablet, desktop: Monitor, unknown: Globe };

export default function LiveVisitorList({ visitors, loading }) {
  const [selectedMember, setSelectedMember] = useState(null);

  const openDetail = (v) => {
    if (v.is_authenticated && v.member) setSelectedMember(v.member);
  };

  return (
    <Card className="border-slate-200">
      <CardHeader>
        <CardTitle className="flex items-center justify-between text-slate-800">
          <span className="flex items-center gap-2">
            <Globe className="h-5 w-5 text-cyan-600" />
            현재 접속 중
          </span>
          <span className="text-sm font-bold text-cyan-600">{visitors.length}명</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center gap-2 py-8 text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span className="text-sm">방문자 정보를 불러오는 중...</span>
          </div>
        ) : visitors.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <Inbox className="h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm text-slate-400">최근 2분 내 접속 중인 방문자가 없습니다.</p>
          </div>
        ) : (
          <>
            {/* PC 테이블 */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[720px] border-collapse">
                <thead>
                  <tr className="border-b border-slate-200">
                    <Th>사용자</Th>
                    <Th>로그인</Th>
                    <Th>현재 페이지</Th>
                    <Th>기기</Th>
                    <Th>마지막 활동</Th>
                    <Th>경과</Th>
                    <Th></Th>
                  </tr>
                </thead>
                <tbody>
                  {visitors.map((v) => (
                    <tr
                      key={v.key}
                      className={`border-b border-slate-100 ${v.is_authenticated ? "cursor-pointer hover:bg-slate-50" : ""}`}
                      onClick={() => openDetail(v)}
                    >
                      <td className="px-3 py-3 text-sm font-medium text-slate-700">
                        {v.is_authenticated ? (
                          <span className="flex items-center gap-1.5">
                            <UserCircle2 className="h-4 w-4 text-slate-400" />
                            {v.nickname}
                          </span>
                        ) : (
                          "게스트"
                        )}
                      </td>
                      <td className="px-3 py-3">
                        {v.is_authenticated ? (
                          <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">로그인</Badge>
                        ) : (
                          <Badge variant="secondary" className="bg-slate-100 text-slate-500 hover:bg-slate-100">비로그인</Badge>
                        )}
                      </td>
                      <td className="max-w-[200px] truncate px-3 py-3 text-sm text-slate-500" title={v.current_path}>{v.current_path}</td>
                      <td className="px-3 py-3 text-sm text-slate-500">{DEVICE_LABELS[v.device_type] || v.device_type}</td>
                      <td className="px-3 py-3 text-sm text-slate-500">{formatTime(v.last_seen_at)}</td>
                      <td className="px-3 py-3 text-sm text-slate-500">{v.secondsAgo}초 전</td>
                      <td className="px-3 py-3">
                        {v.is_authenticated && (
                          <ChevronRight className="h-4 w-4 text-slate-400" />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 모바일 카드 */}
            <div className="space-y-3 md:hidden">
              {visitors.map((v) => {
                const Icon = DEVICE_ICONS[v.device_type] || Globe;
                return (
                  <button
                    type="button"
                    key={v.key}
                    onClick={() => openDetail(v)}
                    disabled={!v.is_authenticated}
                    className="w-full rounded-xl border border-slate-100 bg-white p-4 text-left disabled:cursor-default"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-800">
                          {v.is_authenticated ? v.nickname : "게스트"}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-slate-500">{v.current_path}</p>
                      </div>
                      {v.is_authenticated ? (
                        <Badge className="shrink-0 bg-emerald-100 text-emerald-700 hover:bg-emerald-100">로그인</Badge>
                      ) : (
                        <Badge variant="secondary" className="shrink-0 bg-slate-100 text-slate-500 hover:bg-slate-100">비로그인</Badge>
                      )}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      <span className="flex items-center gap-1"><Icon className="h-3.5 w-3.5" />{DEVICE_LABELS[v.device_type] || v.device_type}</span>
                      <span>{formatTime(v.last_seen_at)}</span>
                      <span className="font-medium text-slate-600">{v.secondsAgo}초 전</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </CardContent>

      <MemberDetailSheet
        member={selectedMember}
        open={!!selectedMember}
        onOpenChange={(v) => !v && setSelectedMember(null)}
      />
    </Card>
  );
}

function formatTime(dateStr) {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function Th({ children }) {
  return <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-semibold text-slate-500">{children}</th>;
}