import React, { useMemo, useState } from "react";
import useAdminListenRepeatAnalytics from "@/hooks/useAdminListenRepeatAnalytics";
import MemberListenRepeatDetailDialog from "@/components/admin/listen-repeat/MemberListenRepeatDetailDialog";
import { formatStudySeconds, formatDateLabel } from "@/lib/listenRepeatStatsFormat";

const PERIODS = [
  { key: "today", label: "오늘" },
  { key: "7d", label: "7일" },
  { key: "30d", label: "30일" },
  { key: "all", label: "전체" },
];

const SORTS = [
  { key: "recent", label: "최근 학습순" },
  { key: "seconds", label: "학습시간순" },
  { key: "plays", label: "재생량순" },
];

// 관리자 [🎧 듣고 따라 말하기 분석] — 전체 현황 + 회원별 목록.
// 개인 업로드는 통계만 반영되며 파일명/이미지/원문은 절대 노출되지 않는다.
export default function ListenRepeatAnalyticsSection() {
  const { period, setPeriod, summary, rows, loading, error, refetch, detail, openMemberDetail, closeMemberDetail } =
    useAdminListenRepeatAnalytics();
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState("recent");

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? rows.filter(
          (r) =>
            (r.full_name || "").toLowerCase().includes(q) ||
            (r.email || "").toLowerCase().includes(q)
        )
      : rows;
    const sorted = [...filtered];
    if (sortKey === "seconds") sorted.sort((a, b) => b.total_seconds - a.total_seconds);
    else if (sortKey === "plays") sorted.sort((a, b) => b.total_plays - a.total_plays);
    // recent: 서버 정렬(최근 학습순) 유지
    return sorted;
  }, [rows, query, sortKey]);

  const cards = [
    { label: "듣기 학습 회원 수", value: summary ? `${summary.member_count}명` : "-" },
    { label: "총 Session", value: summary ? `${summary.total_sessions}개` : "-" },
    { label: "총 학습시간", value: summary ? formatStudySeconds(summary.total_seconds) : "-" },
    { label: "총 문장 재생 수", value: summary ? `${summary.total_plays}회` : "-" },
    { label: "최근 7일 활성 회원", value: summary ? `${summary.active_7d_members}명` : "-" },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl border border-slate-200 bg-white px-4 py-4">
            <p className="text-xs font-semibold text-slate-500">{c.label}</p>
            {loading ? (
              <div className="mt-2 h-5 w-14 animate-pulse rounded bg-slate-100" />
            ) : (
              <p className="mt-1 text-lg font-bold text-slate-800">{c.value}</p>
            )}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {PERIODS.map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() => setPeriod(p.key)}
            className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
              period === p.key
                ? "bg-blue-600 text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-600"
            }`}
          >
            {p.label}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="이름·이메일 검색"
            className="h-9 w-44 rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-blue-400"
          />
          <select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 px-2 text-sm outline-none focus:border-blue-400"
            aria-label="정렬 기준"
          >
            {SORTS.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700" role="alert">
          {error}
          <button type="button" onClick={() => refetch(period)} className="ml-2 underline hover:text-red-800">
            다시 시도
          </button>
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="bg-slate-50 text-xs text-slate-500">
              <th className="px-4 py-3 text-left font-medium">회원</th>
              <th className="px-4 py-3 text-left font-medium">이메일</th>
              <th className="px-4 py-3 text-right font-medium">총 학습시간</th>
              <th className="px-4 py-3 text-right font-medium">총 Session</th>
              <th className="px-4 py-3 text-right font-medium">총 재생</th>
              <th className="px-4 py-3 text-right font-medium">학습일</th>
              <th className="px-4 py-3 text-left font-medium">공식교재 진도</th>
              <th className="px-4 py-3 text-right font-medium">최근 학습일</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                  불러오는 중...
                </td>
              </tr>
            ) : !filteredRows.length ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                  {query ? "검색 결과가 없어요." : "아직 듣기 학습 기록이 없어요."}
                </td>
              </tr>
            ) : (
              filteredRows.map((r) => (
                <tr
                  key={r.owner_user_id}
                  onClick={() => openMemberDetail(r.owner_user_id)}
                  className="cursor-pointer border-t border-slate-100 transition hover:bg-blue-50/50"
                >
                  <td className="px-4 py-3 font-medium text-slate-800">{r.full_name || "-"}</td>
                  <td className="px-4 py-3 text-slate-500">{r.email || "-"}</td>
                  <td className="px-4 py-3 text-right font-semibold text-slate-800">
                    {formatStudySeconds(r.total_seconds)}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-600">{r.total_sessions}개</td>
                  <td className="px-4 py-3 text-right text-slate-600">{r.total_plays}회</td>
                  <td className="px-4 py-3 text-right text-slate-600">{r.study_days}일</td>
                  <td className="px-4 py-3 text-slate-600">
                    {r.progress_label
                      ? `${r.progress_label} · ${r.progress_percent}%`
                      : "-"}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-600">
                    {r.last_studied_at ? formatDateLabel(r.last_studied_at) : "-"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-slate-400">
        개인 업로드 학습은 "내 이미지로 듣기" 통계만 집계됩니다. 파일명·이미지·문장 원문은 저장되지 않아 표시되지 않아요.
      </p>

      <MemberListenRepeatDetailDialog
        open={detail.open}
        loading={detail.loading}
        data={detail.data}
        error={detail.error}
        onClose={closeMemberDetail}
      />
    </div>
  );
}