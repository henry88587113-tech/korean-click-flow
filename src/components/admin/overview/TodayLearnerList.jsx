import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { GraduationCap, Loader2, Inbox, ChevronRight } from "lucide-react";
import MemberDetailSheet from "@/components/admin/MemberDetailSheet";
import { formatDuration } from "@/lib/memberUtils";

export default function TodayLearnerList({ learners, loading }) {
  const [selectedMember, setSelectedMember] = useState(null);

  return (
    <Card className="border-slate-200">
      <CardHeader>
        <CardTitle className="flex items-center justify-between text-slate-800">
          <span className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-blue-600" />
            오늘 학습자
          </span>
          <span className="text-sm font-bold text-blue-600">{learners.length}명</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center gap-2 py-8 text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span className="text-sm">오늘 학습자를 불러오는 중...</span>
          </div>
        ) : learners.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <Inbox className="h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm text-slate-400">오늘 학습한 회원이 없습니다.</p>
          </div>
        ) : (
          <>
            {/* PC 테이블 */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[900px] border-collapse">
                <thead>
                  <tr className="border-b border-slate-200">
                    <Th>닉네임</Th>
                    <Th>이메일</Th>
                    <Th>완료 세션</Th>
                    <Th>푼 문제</Th>
                    <Th>학습 시간</Th>
                    <Th>평균 정확도</Th>
                    <Th>단판/릴레이</Th>
                    <Th>최근 학습</Th>
                    <Th>최다 게임</Th>
                    <Th></Th>
                  </tr>
                </thead>
                <tbody>
                  {learners.map((l) => (
                    <tr
                      key={l.user_id}
                      className="cursor-pointer border-b border-slate-100 hover:bg-slate-50"
                      onClick={() => l.member && setSelectedMember(l.member)}
                    >
                      <td className="px-3 py-3 text-sm font-medium text-slate-700">{l.nickname}</td>
                      <td className="px-3 py-3 text-sm text-slate-500">{l.maskedEmail}</td>
                      <td className="px-3 py-3 text-sm font-bold text-slate-700">{l.sessionCount}건</td>
                      <td className="px-3 py-3 text-sm text-slate-500">{l.questionCount}개</td>
                      <td className="px-3 py-3 text-sm text-slate-500">{formatDuration(l.learningSeconds)}</td>
                      <td className="px-3 py-3 text-sm text-slate-500">{l.avgAccuracy != null ? `${l.avgAccuracy}%` : "—"}</td>
                      <td className="px-3 py-3 text-sm text-slate-500">
                        <span className="text-blue-600">{l.singleCount}</span> / <span className="text-emerald-600">{l.relayCount}</span>
                      </td>
                      <td className="px-3 py-3 text-sm text-slate-500">{formatTime(l.recentAt)}</td>
                      <td className="px-3 py-3 text-sm text-slate-500">{l.topGameLabel}</td>
                      <td className="px-3 py-3"><ChevronRight className="h-4 w-4 text-slate-400" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 모바일 카드 */}
            <div className="space-y-3 md:hidden">
              {learners.map((l) => (
                <button
                  type="button"
                  key={l.user_id}
                  onClick={() => l.member && setSelectedMember(l.member)}
                  className="w-full rounded-xl border border-slate-100 bg-white p-4 text-left"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-bold text-slate-800">{l.nickname}</p>
                    <Badge variant="secondary" className="shrink-0 bg-blue-50 text-blue-700 hover:bg-blue-50">{l.sessionCount}건</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">{l.maskedEmail}</p>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-500">
                    <Info label="푼 문제" value={`${l.questionCount}개`} />
                    <Info label="학습 시간" value={formatDuration(l.learningSeconds)} />
                    <Info label="평균 정확도" value={l.avgAccuracy != null ? `${l.avgAccuracy}%` : "—"} />
                    <Info label="단판/릴레이" value={`${l.singleCount} / ${l.relayCount}`} />
                    <Info label="최다 게임" value={l.topGameLabel} />
                    <Info label="최근 학습" value={formatTime(l.recentAt)} />
                  </div>
                </button>
              ))}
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

function Info({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-slate-400">{label}</span>
      <span className="text-right font-medium text-slate-600">{value}</span>
    </div>
  );
}

function formatTime(dateStr) {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
}

function Th({ children }) {
  return <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-semibold text-slate-500">{children}</th>;
}