import React, { useMemo } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  LineChart,
  Line,
} from "recharts";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  buildDailyBuckets,
  buildGameTimeDistribution,
  buildAccuracyTrend,
  aggregateByWeekday,
  formatDurationShort,
  DEFAULT_TIMEZONE,
} from "@/lib/learningActivityStats";
import StudentRecentPlayRecord from "@/components/admin/learning-activity/StudentRecentPlayRecord";
import { SOURCE_LISTEN } from "@/lib/unifiedLearningActivity";
import { formatDateTime } from "@/lib/learningStatsUtils";

function TimeTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm">
      <p className="font-semibold text-slate-700">{d.dateKey}</p>
      <p className="text-slate-600">학습 시간: {formatDurationShort(d.totalSeconds)}</p>
      <p className="text-slate-500">세션: {d.sessionCount}회</p>
    </div>
  );
}

function AccTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm">
      <p className="font-semibold text-slate-700">{d.date ? d.date.slice(0, 10) : ""}</p>
      <p className="text-slate-600">정확도: {d.accuracy}%</p>
    </div>
  );
}

/**
 * 관리자 학생 상세 다이얼로그 (날짜별/게임별/정확도/요일패턴 + 듣고 따라 말하기 기록).
 * - source="listen"이면 게임 지표(게임별 시간·정확도·플레이 기록)는 숨긴다.
 * - 게임 정확도는 듣기 데이터와 섞지 않는다.
 */
export default function StudentActivityDetailDialog({
  open,
  onOpenChange,
  userSessions,
  userInfo,
  source = "all",
}) {
  const sessions = userSessions || [];
  const listenSessions = sessions.filter((s) => s.source === SOURCE_LISTEN);
  const gameSessions = sessions.filter((s) => s.source !== SOURCE_LISTEN);
  const showGame = source !== "listen";
  const showListen = source !== "game";

  const daily = useMemo(
    () =>
      buildDailyBuckets(sessions, 14, DEFAULT_TIMEZONE).map((b) => ({
        ...b,
        minutes: Math.round(b.totalSeconds / 60),
      })),
    [sessions]
  );
  const gameDist = useMemo(() => buildGameTimeDistribution(gameSessions), [gameSessions]);
  const accTrend = useMemo(() => buildAccuracyTrend(gameSessions, 10), [gameSessions]);
  const weekday = useMemo(() => aggregateByWeekday(sessions, DEFAULT_TIMEZONE), [sessions]);
  const totalDaily = daily.reduce((s, b) => s + b.totalSeconds, 0);
  const totalGame = gameDist.total;

  const listenSummary = useMemo(() => {
    let seconds = 0;
    let plays = 0;
    let studied = 0;
    for (const s of listenSessions) {
      seconds += Number(s.active_duration_seconds) || 0;
      plays += Number(s.play_count) || 0;
      if ((Number(s.play_count) || 0) > 0) studied += 1;
    }
    return { seconds, plays, studied };
  }, [listenSessions]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-slate-800">
            {userInfo?.nickname || "학생"} 학습 상세
          </DialogTitle>
        </DialogHeader>
        {userInfo?.email && <p className="-mt-2 text-xs text-slate-400">{userInfo.email}</p>}

        <div className="space-y-5">
          {/* 날짜별 학습 시간 (14일, 게임+듣기) */}
          <section>
            <h3 className="text-sm font-bold text-slate-700">최근 14일 학습 시간</h3>
            {totalDaily === 0 ? (
              <Empty text="최근 14일간 기록이 없습니다." />
            ) : (
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={daily} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="dateKey" tick={{ fontSize: 9, fill: "#94a3b8" }} tickLine={false} axisLine={{ stroke: "#e2e8f0" }} interval={1} />
                  <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}분`} width={36} />
                  <Tooltip content={<TimeTooltip />} cursor={{ fill: "#f1f5f9" }} />
                  <Bar dataKey="minutes" radius={[4, 4, 0, 0]} fill="#3b82f6" maxBarSize={24} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </section>

          {/* 게임별 학습 시간 */}
          {showGame && (
            <section>
              <h3 className="text-sm font-bold text-slate-700">게임별 학습 시간</h3>
              {totalGame === 0 ? (
                <Empty text="학습 기록이 없습니다." />
              ) : (
                <div className="space-y-2">
                  {gameDist.items.map((it) => (
                    <div key={it.key} className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{it.label}</span>
                      <span className="text-slate-500">
                        {formatDurationShort(it.totalSeconds)} · {it.percent.toFixed(0)}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 정확도 변화 */}
          {showGame && (
            <section>
              <h3 className="text-sm font-bold text-slate-700">정확도 변화 (최근 10회)</h3>
              {accTrend.length === 0 ? (
                <Empty text="정확도 데이터가 없습니다." />
              ) : (
                <ResponsiveContainer width="100%" height={160}>
                  <LineChart data={accTrend} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} tickLine={false} axisLine={{ stroke: "#e2e8f0" }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} width={36} />
                    <Tooltip content={<AccTooltip />} />
                    <Line type="monotone" dataKey="accuracy" stroke="#10b981" strokeWidth={2.5} dot={{ r: 3, fill: "#10b981" }} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </section>
          )}

          {/* 요일별 패턴 */}
          <section>
            <h3 className="text-sm font-bold text-slate-700">요일별 학습 패턴</h3>
            <div className="flex flex-wrap gap-1.5">
              {weekday.map((w) => (
                <div
                  key={w.weekday}
                  className="flex-1 rounded-lg border border-slate-100 bg-slate-50 px-2 py-1.5 text-center"
                  title={`${w.label}요일: ${formatDurationShort(w.totalSeconds)} / ${w.sessionCount}회`}
                >
                  <p className="text-xs font-medium text-slate-500">{w.label}</p>
                  <p className="text-xs font-bold text-slate-700">
                    {w.totalSeconds > 0 ? Math.round(w.totalSeconds / 60) + "분" : "—"}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* 듣고 따라 말하기 기록 */}
          {showListen && (
            <section>
              <h3 className="text-sm font-bold text-slate-700">듣고 따라 말하기 기록</h3>
              {listenSessions.length === 0 ? (
                <Empty text="듣기 학습 기록이 없습니다." />
              ) : (
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-lg bg-cyan-50 px-3 py-2">
                      <p className="text-cyan-700">학습 시간</p>
                      <p className="mt-0.5 font-bold text-cyan-800">
                        {formatDurationShort(listenSummary.seconds)}
                      </p>
                    </div>
                    <div className="rounded-lg bg-cyan-50 px-3 py-2">
                      <p className="text-cyan-700">학습 세션</p>
                      <p className="mt-0.5 font-bold text-cyan-800">{listenSummary.studied}회</p>
                    </div>
                    <div className="rounded-lg bg-cyan-50 px-3 py-2">
                      <p className="text-cyan-700">문장 재생</p>
                      <p className="mt-0.5 font-bold text-cyan-800">{listenSummary.plays}회</p>
                    </div>
                  </div>
                  <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100">
                    {[...listenSessions]
                      .sort(
                        (a, b) =>
                          new Date(b.ended_at || b.created_date || 0).getTime() -
                          new Date(a.ended_at || a.created_date || 0).getTime()
                      )
                      .slice(0, 10)
                      .map((s) => (
                        <li key={s.id || s.key} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                          <span className="font-medium text-slate-700">
                            {s.book_title || "듣기 학습"}
                            <span className="ml-1.5 font-normal text-slate-400">
                              {Array.isArray(s.page_numbers) && s.page_numbers.length
                                ? `${s.page_numbers.length}개 페이지`
                                : ""}
                            </span>
                          </span>
                          <span className="text-slate-500">
                            {formatDurationShort(Number(s.active_duration_seconds) || 0)} · 재생{" "}
                            {Number(s.play_count) || 0}회 · {formatDateTime(s.ended_at)}
                          </span>
                        </li>
                      ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {/* 최근 게임 플레이 기록 */}
          {showGame && <StudentRecentPlayRecord sessions={gameSessions} />}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Empty({ text }) {
  return (
    <div className="flex h-24 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50">
      <p className="text-xs text-slate-400">{text}</p>
    </div>
  );
}