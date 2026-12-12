import React from "react";
import { Button } from "@/components/ui/button";
import { Download, ChevronRight, ArrowUpDown } from "lucide-react";
import { formatDurationShort } from "@/lib/learningActivityStats";

const SORT_OPTIONS = [
  { value: "time", label: "훈련 시간순" },
  { value: "recent", label: "최근 활동순" },
  { value: "accuracy", label: "정확도순" },
  { value: "count", label: "플레이 횟수순" },
];

const SELECT_CLASS =
  "h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 focus:border-blue-400 focus:outline-none";

/** 관리자 학생별 학습 활동 표(게임·듣기 구분) + 정렬 + CSV 내보내기. */
export default function StudentActivityTable({
  rows,
  source = "all",
  sortKey,
  onSortChange,
  onExport,
  onOpenDetail,
}) {
  const showGame = source !== "listen";
  const showListen = source !== "game";
  return (
    <div className="rounded-2xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-4">
        <p className="text-sm font-bold text-slate-700">
          학생별 학습 활동 ({rows.length}명)
          <span className="ml-2 text-xs font-medium text-slate-400">
            {source === "listen"
              ? "듣고 따라 말하기"
              : source === "game"
                ? "게임 학습"
                : "게임+듣기+교재+시험 · 최근 학습일은 네 가지 중 최신"}
          </span>
        </p>
        <div className="flex items-center gap-2">
          <ArrowUpDown className="h-4 w-4 text-slate-400" />
          <select
            value={sortKey}
            onChange={(e) => onSortChange(e.target.value)}
            className={SELECT_CLASS}
            aria-label="정렬 기준"
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <Button size="sm" variant="outline" className="h-9 rounded-lg" onClick={onExport}>
            <Download className="mr-1.5 h-4 w-4" />CSV 내보내기
          </Button>
        </div>
      </div>
      {rows.length === 0 ? (
        <div className="flex h-44 items-center justify-center rounded-xl text-sm text-slate-400">
          조건에 맞는 학생 기록이 없습니다.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <Th>닉네임</Th>
                <Th>이메일</Th>
                <Th>최근 학습일</Th>
                <Th align="right">총 세션</Th>
                <Th align="right">총 학습시간</Th>
                {showGame && <Th align="right">게임 시간</Th>}
                {showListen && <Th align="right">듣기 시간</Th>}
                {showListen && <Th align="right">듣기 재생</Th>}
                <Th align="right">교재 시간</Th>
                <Th align="right">시험 응시</Th>
                {showGame && <Th align="right">총 문제</Th>}
                {showGame && <Th align="right">평균 정확도</Th>}
                {showGame && <Th>최다 게임</Th>}
                <Th align="right">7일</Th>
                <Th align="right">30일</Th>
                <Th align="center">상세</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr
                  key={r.userId}
                  className="cursor-pointer hover:bg-blue-50/50"
                  onClick={() => onOpenDetail(r)}
                >
                  <Td className="font-medium text-slate-800">{r.nickname}</Td>
                  <Td className="text-slate-500">{r.email || "—"}</Td>
                  <Td className="text-slate-600">{r.recentLearningKey || "—"}</Td>
                  <Td align="right">{r.sessionCount}</Td>
                  <Td align="right">{formatDurationShort(r.totalSeconds)}</Td>
                  {showGame && <Td align="right">{formatDurationShort(r.gameSeconds || 0)}</Td>}
                  {showListen && <Td align="right">{formatDurationShort(r.listenSeconds || 0)}</Td>}
                  {showListen && <Td align="right">{r.listenPlays || 0}회</Td>}
                  <Td align="right">{formatDurationShort(r.textbookSeconds || 0)}</Td>
                  <Td align="right">{r.examCount || 0}건</Td>
                  {showGame && <Td align="right">{r.totalQuestions}</Td>}
                  {showGame && <Td align="right">{r.avgAccuracy}%</Td>}
                  {showGame && <Td className="text-slate-600">{r.topGameLabel}</Td>}
                  <Td align="right">{formatDurationShort(r.time7Seconds)}</Td>
                  <Td align="right">{formatDurationShort(r.time30Seconds)}</Td>
                  <Td align="center">
                    <span className="inline-flex items-center text-blue-600">
                      <ChevronRight className="h-4 w-4" />
                    </span>
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Th({ children, align = "left" }) {
  return (
    <th className={`px-3 py-2.5 font-medium ${align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left"}`}>
      {children}
    </th>
  );
}

function Td({ children, align = "left", className = "" }) {
  return (
    <td className={`px-3 py-2.5 ${align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left"} ${className}`}>
      {children}
    </td>
  );
}