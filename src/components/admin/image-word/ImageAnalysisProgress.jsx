import React from "react";
import { Button } from "@/components/ui/button";
import { Loader2, Sparkles, RotateCcw } from "lucide-react";

export default function ImageAnalysisProgress({
  analyzing,
  total,
  completed,
  success,
  failed,
  remaining,
  canAnalyze,
  canRetry,
  onAnalyze,
  onRetryFailed,
}) {
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  const stats = [
    { label: "전체", value: total, tone: "text-slate-800" },
    { label: "완료", value: completed, tone: "text-slate-600" },
    { label: "성공", value: success, tone: "text-emerald-600" },
    { label: "실패", value: failed, tone: "text-red-600" },
    { label: "남음", value: remaining, tone: "text-amber-600" },
  ];

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-center gap-2">
        <Sparkles className="h-5 w-5 text-blue-600" />
        <h3 className="text-sm font-bold text-slate-800">AI 일괄 분석</h3>
      </div>
      <p className="mt-1 text-xs text-slate-500">이미지 1장당 AI 1회 호출 · 한 번에 3개 동시 처리 · 관리자만 실행 가능 · 플레이 중 AI 호출 없음.</p>

      <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
            <p className="text-[11px] font-medium text-slate-500">{s.label}</p>
            <p className={`mt-1 text-xl font-bold ${s.tone}`}>{s.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-4">
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
          <div className="h-full rounded-full bg-blue-500 transition-all" style={{ width: `${percent}%` }} />
        </div>
        <p className="mt-1 text-right text-xs text-slate-500">{percent}%</p>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" onClick={onAnalyze} disabled={analyzing || !canAnalyze} className="rounded-xl bg-blue-600 hover:bg-blue-700">
          {analyzing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
          {analyzing ? "분석 중…" : "AI 일괄 분석 시작"}
        </Button>
        <Button type="button" variant="outline" onClick={onRetryFailed} disabled={analyzing || !canRetry} className="rounded-xl">
          <RotateCcw className="mr-2 h-4 w-4" /> 실패 항목만 재시도
        </Button>
      </div>
    </div>
  );
}