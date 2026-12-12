import React from "react";

/**
 * Student Partner 관리자 공통 Empty State.
 * 데이터 없을 때 아이콘 + 제목 + 보조문구를 일관된 디자인으로 표시.
 */
export default function PartnerEmptyState({ icon: Icon, title, sub }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
      {Icon && (
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
          <Icon className="h-6 w-6" />
        </span>
      )}
      <p className="mt-3 text-sm font-medium text-slate-500">{title}</p>
      {sub ? <p className="mt-1 text-xs text-slate-400">{sub}</p> : null}
    </div>
  );
}