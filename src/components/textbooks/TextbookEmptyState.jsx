import React from "react";
import { BookOpen } from "lucide-react";

// 교재 목록 빈 상태 / 로드 실패 안내. 페이지 크래시 없이 표시만 담당한다.
export default function TextbookEmptyState({ title, description, action }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center">
      <BookOpen className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
      <p className="mt-3 break-keep text-sm text-slate-500">{title}</p>
      {description && <p className="mt-1 break-keep text-xs text-slate-400">{description}</p>}
      {action}
    </div>
  );
}