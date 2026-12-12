import React, { useMemo } from "react";
import { Loader2 } from "lucide-react";
import { INQUIRY_CATEGORY_LABELS, BUG_CATEGORY_LABELS, getLanguageLabel } from "@/lib/faqLanguages";

export default function QnaStatsTab({ summary, breakdown, loading }) {
  const stats = useMemo(() => {
    if (!breakdown) return null;
    const formatMs = (ms) => {
      if (!ms || ms <= 0) return "-";
      const hours = ms / (1000 * 60 * 60);
      if (hours >= 1) return `${hours.toFixed(1)}시간`;
      const mins = ms / (1000 * 60);
      return `${mins.toFixed(0)}분`;
    };
    return {
      inqByCategory: breakdown.inqByCategory || {},
      inqByLanguage: breakdown.inqByLanguage || {},
      avgFirstAnswer: formatMs(breakdown.avgFirstAnswerMs),
      aiResolutionRate: breakdown.aiResolutionRate ?? 0,
      adminHandoffRate: breakdown.adminHandoffRate ?? 0,
      bugByCategory: breakdown.bugByCategory || {},
    };
  }, [breakdown]);

  if (loading && !summary) {
    return <p className="py-12 text-center text-slate-400"><Loader2 className="mx-auto h-6 w-6 animate-spin" /></p>;
  }

  if (!stats) {
    return <p className="py-12 text-center text-slate-400">통계 데이터가 없습니다.</p>;
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div className="rounded-xl border border-slate-200 p-4">
        <h3 className="text-sm font-bold text-slate-800">카테고리별 문의 수</h3>
        {Object.keys(stats.inqByCategory).length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">데이터가 없습니다.</p>
        ) : (
          <ul className="mt-3 space-y-1.5 text-sm">
            {Object.entries(stats.inqByCategory).map(([k, v]) => (
              <li key={k} className="flex items-center justify-between">
                <span className="text-slate-600">{INQUIRY_CATEGORY_LABELS[k] || k}</span>
                <span className="font-bold text-slate-800">{v}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 p-4">
        <h3 className="text-sm font-bold text-slate-800">언어별 문의 수</h3>
        {Object.keys(stats.inqByLanguage).length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">데이터가 없습니다.</p>
        ) : (
          <ul className="mt-3 space-y-1.5 text-sm">
            {Object.entries(stats.inqByLanguage).map(([k, v]) => (
              <li key={k} className="flex items-center justify-between">
                <span className="text-slate-600">{getLanguageLabel(k) || k}</span>
                <span className="font-bold text-slate-800">{v}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 p-4">
        <h3 className="text-sm font-bold text-slate-800">응답 지표</h3>
        <ul className="mt-3 space-y-2 text-sm">
          <li className="flex items-center justify-between"><span className="text-slate-600">평균 첫 답변 시간</span><span className="font-bold text-slate-800">{stats.avgFirstAnswer}</span></li>
          <li className="flex items-center justify-between"><span className="text-slate-600">AI 자동 해결률</span><span className="font-bold text-slate-800">{stats.aiResolutionRate}%</span></li>
          <li className="flex items-center justify-between"><span className="text-slate-600">관리자 전환율</span><span className="font-bold text-slate-800">{stats.adminHandoffRate}%</span></li>
          <li className="flex items-center justify-between"><span className="text-slate-600">문의 해결률</span><span className="font-bold text-slate-800">{summary?.resolutionRate ?? 0}%</span></li>
          <li className="flex items-center justify-between"><span className="text-slate-600">버그 해결률</span><span className="font-bold text-slate-800">{breakdown?.bugResolutionRate ?? 0}%</span></li>
        </ul>
      </div>

      <div className="rounded-xl border border-slate-200 p-4">
        <h3 className="text-sm font-bold text-slate-800">버그 유형별 건수</h3>
        {Object.keys(stats.bugByCategory).length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">데이터가 없습니다.</p>
        ) : (
          <ul className="mt-3 space-y-1.5 text-sm">
            {Object.entries(stats.bugByCategory).map(([k, v]) => (
              <li key={k} className="flex items-center justify-between">
                <span className="text-slate-600">{BUG_CATEGORY_LABELS[k] || k}</span>
                <span className="font-bold text-slate-800">{v}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 p-4 md:col-span-2">
        <h3 className="text-sm font-bold text-slate-800">FAQ 미매칭 질문</h3>
        <p className="mt-2 text-xs text-slate-400">챗봇 답변 엔진 연결 후 AI 미해결 문의의 원문에서 추출된 미매칭 질문이 표시됩니다. 현재는 AI 미해결 문의 탭에서 확인할 수 있습니다.</p>
      </div>
    </div>
  );
}