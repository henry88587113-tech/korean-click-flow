import React from "react";
import { Badge } from "@/components/ui/badge";

// 레벨테스트 4단계 안내 카드. 아직 판정 기능이 없으므로 모든 단계는 '준비 중'으로 표시한다.
export default function LevelTestLevelCard({ level }) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <span className={"inline-flex h-9 w-9 items-center justify-center rounded-xl text-sm font-bold " + level.badgeClass}>
          {level.order}
        </span>
        <Badge variant="outline" className="border-slate-200 bg-slate-100 text-slate-500">
          준비 중
        </Badge>
      </div>
      <h3 className="mt-3 text-base font-bold text-slate-800">{level.title}</h3>
      <p className="mt-1 text-sm text-slate-600">{level.desc}</p>
      <p className="mt-3 text-xs text-slate-500">문항 예시 · 판정 기준: 다음 단계에서 공개</p>
    </article>
  );
}