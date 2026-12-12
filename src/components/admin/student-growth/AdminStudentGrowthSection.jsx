import React, { useMemo, useState } from "react";
import { TrendingUp, TrendingDown, Minus, Circle } from "lucide-react";
import {
  computeAdminStudentGrowthRows,
  formatDelta,
  formatAccuracy,
  DEFAULT_TIMEZONE,
} from "@/lib/koreanGrowthStats";
import AdminStudentGrowthDetailDialog from "@/components/admin/student-growth/AdminStudentGrowthDetailDialog";

const STATUS_META = {
  IMPROVING: { icon: TrendingUp, color: "text-emerald-600", label: "향상 중" },
  DECLINING: { icon: TrendingDown, color: "text-red-600", label: "하락 중" },
  STABLE: { icon: Minus, color: "text-slate-500", label: "유지" },
  INSUFFICIENT: { icon: Circle, color: "text-slate-300", label: "데이터 부족" },
};

const FILTERS = [
  { value: "all", label: "전체" },
  { value: "IMPROVING", label: "↑ 향상 중" },
  { value: "DECLINING", label: "↓ 하락 중" },
  { value: "STABLE", label: "→ 유지" },
  { value: "INSUFFICIENT", label: "데이터 부족" },
  { value: "inactive7", label: "최근 7일 미학습" },
];

const SORTS = [
  { value: "delta", label: "성장도" },
  { value: "name", label: "학생 이름" },
  { value: "recentAccuracy", label: "최근 정확도" },
  { value: "vocabDelta", label: "어휘 성장" },
  { value: "grammarDelta", label: "문법·문장 성장" },
  { value: "listeningDelta", label: "듣기 성장" },
  { value: "recent", label: "최근 학습일" },
];

function StatusBadge({ status, delta }) {
  const m = STATUS_META[status];
  return (
    <span className={`inline-flex items-center gap-1 text-sm font-bold ${m.color}`}>
      <m.icon className="h-4 w-4" />
      {status === "INSUFFICIENT" ? "데이터 부족" : formatDelta(delta)}
    </span>
  );
}

function AreaCell({ status, delta }) {
  const m = STATUS_META[status];
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-semibold ${m.color}`}>
      <m.icon className="h-3.5 w-3.5" />
      {status === "INSUFFICIENT" ? "-" : formatDelta(delta)}
    </span>
  );
}

/**
 * 관리자 학습 분석 > 학생 성장 현황.
 * Props: { sessions, users, userInfoMap, accountStatusMap }
 */
export default function AdminStudentGrowthSection({
  sessions,
  users,
  userInfoMap,
  accountStatusMap,
}) {
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("delta");
  const [selected, setSelected] = useState(null);

  const allRows = useMemo(
    () => computeAdminStudentGrowthRows(sessions, users, userInfoMap, accountStatusMap, DEFAULT_TIMEZONE),
    [sessions, users, userInfoMap, accountStatusMap]
  );

  const counts = useMemo(() => {
    const c = { IMPROVING: 0, DECLINING: 0, STABLE: 0, INSUFFICIENT: 0, inactive7: 0 };
    for (const r of allRows) {
      c[r.status] += 1;
      if (r.inactive7) c.inactive7 += 1;
    }
    return c;
  }, [allRows]);

  const comparableTotal = allRows.filter((r) => r.status !== "INSUFFICIENT").length;
  const improvingRatio =
    comparableTotal > 0 ? Math.round((counts.IMPROVING / comparableTotal) * 100) : 0;

  const filtered = useMemo(() => {
    let r = allRows;
    if (filter === "inactive7") r = r.filter((x) => x.inactive7);
    else if (filter !== "all") r = r.filter((x) => x.status === filter);
    const arr = [...r];
    const dv = (v) => (v == null ? -Infinity : v);
    switch (sort) {
      case "name":
        arr.sort((a, b) => (a.nickname || "").localeCompare(b.nickname || ""));
        break;
      case "recentAccuracy":
        arr.sort((a, b) => dv(b.recentAccuracy) - dv(a.recentAccuracy));
        break;
      case "vocabDelta":
        arr.sort((a, b) => dv(b.vocabDelta) - dv(a.vocabDelta));
        break;
      case "grammarDelta":
        arr.sort((a, b) => dv(b.grammarDelta) - dv(a.grammarDelta));
        break;
      case "listeningDelta":
        arr.sort((a, b) => dv(b.listeningDelta) - dv(a.listeningDelta));
        break;
      case "recent":
        arr.sort((a, b) => (b.lastLearningKey || "").localeCompare(a.lastLearningKey || ""));
        break;
      default:
        arr.sort((a, b) => {
          if (a.status === "INSUFFICIENT" && b.status !== "INSUFFICIENT") return 1;
          if (b.status === "INSUFFICIENT" && a.status !== "INSUFFICIENT") return -1;
          return dv(b.delta) - dv(a.delta);
        });
    }
    return arr;
  }, [allRows, filter, sort]);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="flex items-center gap-2 text-base font-bold text-slate-800">
          학생 성장 현황
        </h3>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-lg bg-emerald-50 px-3 py-2">
            <p className="text-xs font-medium text-emerald-600">↑ 향상 중</p>
            <p className="mt-0.5 text-lg font-bold text-emerald-700">{counts.IMPROVING}명</p>
          </div>
          <div className="rounded-lg bg-red-50 px-3 py-2">
            <p className="text-xs font-medium text-red-600">↓ 하락 중</p>
            <p className="mt-0.5 text-lg font-bold text-red-700">{counts.DECLINING}명</p>
          </div>
          <div className="rounded-lg bg-slate-100 px-3 py-2">
            <p className="text-xs font-medium text-slate-500">→ 유지</p>
            <p className="mt-0.5 text-lg font-bold text-slate-700">{counts.STABLE}명</p>
          </div>
          <div className="rounded-lg bg-slate-100 px-3 py-2">
            <p className="text-xs font-medium text-slate-400">데이터 부족</p>
            <p className="mt-0.5 text-lg font-bold text-slate-500">{counts.INSUFFICIENT}명</p>
          </div>
          <div className="rounded-lg bg-blue-50 px-3 py-2">
            <p className="text-xs font-medium text-blue-600">향상 학생 비율</p>
            <p className="mt-0.5 text-lg font-bold text-blue-700">{improvingRatio}%</p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setFilter(f.value)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                filter === f.value
                  ? "bg-slate-800 text-white"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="ml-auto rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600"
        >
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>정렬: {s.label}</option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-3 py-2 text-left font-medium">학생</th>
              <th className="px-3 py-2 text-left font-medium">국가</th>
              <th className="px-3 py-2 text-right font-medium">최근 30일</th>
              <th className="px-3 py-2 text-right font-medium">이전 30일</th>
              <th className="px-3 py-2 text-center font-medium">성장도</th>
              <th className="px-3 py-2 text-center font-medium">어휘</th>
              <th className="px-3 py-2 text-center font-medium">문법·문장</th>
              <th className="px-3 py-2 text-center font-medium">듣기</th>
              <th className="px-3 py-2 text-left font-medium">최근 학습일</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-3 py-8 text-center text-slate-400">
                  해당 조건의 학생이 없습니다.
                </td>
              </tr>
            ) : (
              filtered.map((r) => (
                <tr
                  key={r.userId}
                  onClick={() => setSelected(r)}
                  className="cursor-pointer hover:bg-slate-50"
                >
                  <td className="px-3 py-2 font-medium text-slate-700">{r.nickname}</td>
                  <td className="px-3 py-2 text-slate-500">{r.country || "—"}</td>
                  <td className="px-3 py-2 text-right text-slate-600">{formatAccuracy(r.recentAccuracy)}</td>
                  <td className="px-3 py-2 text-right text-slate-500">{formatAccuracy(r.prevAccuracy)}</td>
                  <td className="px-3 py-2 text-center"><StatusBadge status={r.status} delta={r.delta} /></td>
                  <td className="px-3 py-2 text-center"><AreaCell status={r.vocabStatus} delta={r.vocabDelta} /></td>
                  <td className="px-3 py-2 text-center"><AreaCell status={r.grammarStatus} delta={r.grammarDelta} /></td>
                  <td className="px-3 py-2 text-center"><AreaCell status={r.listeningStatus} delta={r.listeningDelta} /></td>
                  <td className="px-3 py-2 text-xs text-slate-500">{r.lastLearningKey || "기록 없음"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <AdminStudentGrowthDetailDialog
        row={selected}
        open={!!selected}
        onOpenChange={(o) => !o && setSelected(null)}
      />
    </div>
  );
}