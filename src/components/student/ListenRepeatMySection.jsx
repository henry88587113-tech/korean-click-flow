import React from "react";
import useMyListenRepeatStats from "@/hooks/useMyListenRepeatStats";
import ListenRepeatSummaryCards from "@/components/student/listen-repeat/ListenRepeatSummaryCards";
import ListenRepeatEffectPanels from "@/components/student/listen-repeat/ListenRepeatEffectPanels";
import ListenRepeatWeeklyCompare from "@/components/student/listen-repeat/ListenRepeatWeeklyCompare";
import ListenRepeatRecentSessions from "@/components/student/listen-repeat/ListenRepeatRecentSessions";

// 마이페이지 [🎧 듣고 따라 말하기 학습] 탭.
// 요약 → 학습효과(4지표) → 주간 비교 → 최근 이력(모바일 세로 구성).
export default function ListenRepeatMySection() {
  const { data, loading, error, refetch } = useMyListenRepeatStats();

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-blue-100 bg-blue-50/60 px-5 py-4">
        <p className="text-sm font-bold text-blue-800">🎧 듣고 따라 말하기 학습</p>
        <p className="mt-0.5 text-xs text-blue-600">
          실제 문장을 들은 시간과 재생 기록만 집계돼요(페이지 체류시간 제외).
        </p>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700" role="alert">
          {error}
          <button
            type="button"
            onClick={refetch}
            className="ml-2 underline hover:text-red-800"
          >
            다시 시도
          </button>
        </div>
      )}

      <ListenRepeatSummaryCards summary={data?.summary} loading={loading} />

      <div>
        <h2 className="mb-3 text-base font-bold text-slate-800">나의 듣고 따라 말하기 학습효과</h2>
        <ListenRepeatEffectPanels data={data} loading={loading} />
      </div>

      <ListenRepeatWeeklyCompare weekly={data?.weekly} loading={loading} />

      <ListenRepeatRecentSessions sessions={data?.recent} loading={loading} />
    </div>
  );
}