import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Gamepad2 } from "lucide-react";
import { formatDurationShort } from "@/lib/learningAnalyticsStats";

/** 게임별 학습 현황(막대 차트 + 표, 게임 행 클릭 시 학생 목록). */
export default function GameTypeAnalyticsSection({ items, totals, onGameClick }) {
  if (!items || items.length === 0) {
    return (
      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-slate-800">
            <Gamepad2 className="h-5 w-5 text-blue-600" />
            게임별 학습 현황
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="py-8 text-center text-sm text-slate-400">해당 조건에 맞는 학습 기록이 없습니다.</p>
        </CardContent>
      </Card>
    );
  }

  const maxSeconds = Math.max(...items.map((i) => i.totalSeconds), 1);
  const maxStudents = Math.max(...items.map((i) => i.uniqueStudents), 1);

  return (
    <Card className="border-slate-200">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-slate-800">
          <span className="flex items-center gap-2">
            <Gamepad2 className="h-5 w-5 text-blue-600" />
            게임별 학습 현황
          </span>
          <span className="text-xs font-normal text-slate-500">
            전체 합계 {formatDurationShort(totals.totalSecondsOverall)} · 게임 분배 합계 {formatDurationShort(totals.distributedTotal)}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        {/* 막대 차트 3종 */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <ChartBlock title="게임별 학습시간">
            {items.map((it) => (
              <BarRow
                key={`t-${it.game}`}
                label={it.label}
                value={formatDurationShort(it.totalSeconds)}
                pct={(it.totalSeconds / maxSeconds) * 100}
                color="bg-blue-500"
              />
            ))}
          </ChartBlock>
          <ChartBlock title="게임별 평균 정확도(단판 기준)">
            {items.map((it) => (
              <BarRow
                key={`a-${it.game}`}
                label={it.label}
                value={it.avgAccuracy != null ? `${it.avgAccuracy}%` : "—"}
                pct={it.avgAccuracy ?? 0}
                color="bg-emerald-500"
              />
            ))}
          </ChartBlock>
          <ChartBlock title="게임별 고유 학습자 수">
            {items.map((it) => (
              <BarRow
                key={`s-${it.game}`}
                label={it.label}
                value={`${it.uniqueStudents}명`}
                pct={(it.uniqueStudents / maxStudents) * 100}
                color="bg-violet-500"
              />
            ))}
          </ChartBlock>
        </div>

        {/* 표 */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs font-semibold text-slate-500">
                <Th>게임</Th>
                <Th>완료 세션</Th>
                <Th>고유 학습자</Th>
                <Th>총 학습시간</Th>
                <Th>총 문제 수</Th>
                <Th>평균 정확도</Th>
                <Th>단판</Th>
                <Th>릴레이 포함</Th>
                <Th>증감률</Th>
              </tr>
            </thead>
            <tbody>
              {items.map((it) => (
                <tr
                  key={it.game}
                  className="cursor-pointer border-b border-slate-100 hover:bg-slate-50"
                  onClick={() => onGameClick(it.game, it.label)}
                >
                  <td className="px-3 py-2.5 text-sm font-medium text-slate-700">{it.label}</td>
                  <td className="px-3 py-2.5 text-sm text-slate-600">{it.singleSessions}</td>
                  <td className="px-3 py-2.5 text-sm text-slate-600">{it.uniqueStudents}</td>
                  <td className="px-3 py-2.5 text-sm text-slate-600">{formatDurationShort(it.totalSeconds)}</td>
                  <td className="px-3 py-2.5 text-sm text-slate-600">{it.totalQuestions}</td>
                  <td className="px-3 py-2.5 text-sm text-slate-600">{it.avgAccuracy != null ? `${it.avgAccuracy}%` : "—"}</td>
                  <td className="px-3 py-2.5 text-sm text-slate-600">{it.singleSessions}</td>
                  <td className="px-3 py-2.5 text-sm text-slate-600">{it.relayIncluded}</td>
                  <td className="px-3 py-2.5 text-sm text-slate-600">
                    {it.change == null
                      ? "—"
                      : `${it.change > 0 ? "+" : ""}${Math.round(it.change * 100)}%`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-400">
          릴레이 세션은 game_types 배열의 각 게임에 학습시간을 분배합니다(result_summary.game_results 우선, 없으면 균등 분배). 평균 정확도는 단판 세션 기준입니다. 게임 행을 클릭하면 해당 게임 학생 목록이 열립니다.
        </p>
      </CardContent>
    </Card>
  );
}

function ChartBlock({ title, children }) {
  return (
    <div className="rounded-xl border border-slate-100 p-3">
      <h4 className="mb-2 text-xs font-semibold text-slate-600">{title}</h4>
      <div className="space-y-1.5">{children}</div>
    </div>
  );
}

function BarRow({ label, value, pct, color }) {
  return (
    <div>
      <div className="flex items-center justify-between text-[11px] text-slate-500">
        <span className="truncate pr-2">{label}</span>
        <span className="shrink-0 font-medium text-slate-600">{value}</span>
      </div>
      <div className="mt-0.5 h-2 rounded bg-slate-100">
        <div className={`h-2 rounded ${color}`} style={{ width: `${Math.max(2, pct)}%` }} />
      </div>
    </div>
  );
}

function Th({ children }) {
  return <th className="whitespace-nowrap px-3 py-2">{children}</th>;
}