import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, Loader2, Inbox } from "lucide-react";

export default function MemberCompositionSection({ data, loading }) {
  const { countryTop5 = [], levelRows = [], profileMissing = 0, total = 0 } = data || {};
  const isEmpty = !loading && total === 0;
  const maxCountry = Math.max(1, ...countryTop5.map((c) => c.count));
  const maxLevel = Math.max(1, ...levelRows.map((l) => l.count));

  return (
    <Card className="border-slate-200">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-slate-800">
          <Users className="h-5 w-5 text-indigo-600" />
          회원 구성
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        {loading ? (
          <Skeleton />
        ) : isEmpty ? (
          <EmptyState text="등록된 회원이 없습니다." />
        ) : (
          <>
            <div>
              <p className="mb-2 text-xs font-bold text-slate-500">국가별 회원 수 (TOP 5)</p>
              <div className="space-y-2">
                {countryTop5.length === 0 ? (
                  <p className="text-xs text-slate-400">국가 정보가 없습니다.</p>
                ) : (
                  countryTop5.map((c) => (
                    <div key={c.country} className="flex items-center gap-2">
                      <span className="w-16 shrink-0 truncate text-xs text-slate-600">{c.country}</span>
                      <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-indigo-500" style={{ width: `${(c.count / maxCountry) * 100}%` }} />
                      </div>
                      <span className="w-8 shrink-0 text-right text-xs font-bold text-slate-700">{c.count}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-bold text-slate-500">레벨별 회원 수</p>
              <div className="grid grid-cols-2 gap-2">
                {levelRows.map((l) => (
                  <div key={l.key} className="rounded-lg border border-slate-100 p-2">
                    <p className="text-xs text-slate-500">{l.level}</p>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-blue-500" style={{ width: `${(l.count / maxLevel) * 100}%` }} />
                    </div>
                    <p className="mt-1 text-sm font-bold text-slate-700">{l.count}명</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-lg bg-amber-50 px-3 py-2">
              <p className="text-xs text-amber-700">
                프로필 미작성 회원 <span className="font-bold">{profileMissing}명</span> / 전체 {total}명
              </p>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Skeleton() {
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