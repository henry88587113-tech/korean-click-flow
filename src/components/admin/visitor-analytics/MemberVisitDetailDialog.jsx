import React from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getCountryName } from "@/lib/visitorAnalyticsStats";

const TZ = "Asia/Seoul";

function addDays(dateStr, delta) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + delta);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function Info({ label, value }) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="font-semibold text-slate-800">{value}</p>
    </div>
  );
}

export default function MemberVisitDetailDialog({ member, open, onClose, today }) {
  if (!member) return null;
  const win30Start = addDays(today, -29);
  const days = [];
  let cursor = win30Start;
  while (cursor <= today) {
    days.push({
      date: cursor,
      label: `${parseInt(cursor.slice(5, 7), 10)}/${parseInt(cursor.slice(8, 10), 10)}`,
      visited: member.dateSet.has(cursor),
    });
    cursor = addDays(cursor, 1);
  }
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>회원 방문 상세 — {member.name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <Info label="국가" value={member.country === "-" ? "국가 미확인" : getCountryName(member.country) || member.country} />
            <Info label="마지막 방문" value={member.lastVisitLabel} />
            <Info label="최근 7일 방문" value={`${member.days7}일 / 7일`} />
            <Info label="최근 30일 방문" value={`${member.days30}일 / 30일`} />
            <Info label="오늘 방문" value={member.todayVisited ? "✅ 방문" : "— 미방문"} />
            <Info label="연속 방문" value={member.streak >= 30 ? "30일+" : `${member.streak}일`} />
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold text-slate-500">최근 30일 방문 기록</p>
            <div className="grid grid-cols-7 gap-1.5">
              {days.map((d) => (
                <div key={d.date} className="flex flex-col items-center rounded-lg border border-slate-200 py-1.5" title={`${d.date} ${d.visited ? "방문" : "미방문"}`}>
                  <span className="text-[10px] text-slate-400">{d.label}</span>
                  <span className="text-sm">{d.visited ? "✅" : "—"}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}