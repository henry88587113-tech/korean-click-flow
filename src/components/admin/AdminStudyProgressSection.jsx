import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  aggregateLog,
  computeGrowthReport,
  computeWeekStatus,
  kstDay,
  normalizeSchedule,
  trafficEmoji,
} from "@/lib/autoStudy";
import { adminLoadStudyProgress } from "@/lib/autoStudyService";
import { buildMailtoHref, buildMissedAlertLines, needsMissedAlert } from "@/lib/studyAlert";

async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) { /* fallback */ }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-1000px";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch (e) { return false; }
}

const SIGNAL_LABEL = { green: "정상", yellow: "주의", red: "미이행", none: "스케줄 없음" };
const SIGNAL_CLASS = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-300",
  yellow: "bg-amber-50 text-amber-800 ring-amber-300",
  red: "bg-rose-50 text-rose-700 ring-rose-300",
  none: "bg-slate-50 text-slate-500 ring-slate-200",
};
const MILESTONE_STATUS = { reached: "달성", in_progress: "진행 중", upcoming: "예정" };
const DAY_KO = { 0: "일", 1: "월", 2: "화", 3: "수", 4: "목", 5: "금", 6: "토" };

function fmtDate(iso) {
  const ms = Date.parse(iso || "");
  if (!ms) return "—";
  try {
    return new Date(ms).toLocaleString("ko-KR", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  } catch (e) {
    return String(iso).slice(0, 16).replace("T", " ");
  }
}

/**
 * 🎓 2027 자동 학습 관리자 탭 — 학생별 주 3회 출석/이행 신호등 + 3·6·9·12개월 변화표
 *   study_schedules/{uid} · learning_logs/{uid} · users 를 읽어서 집계한다(읽기 전용).
 *   🟢 정상: 지금까지 해야 할 요일을 모두 이행 · 🟡 주의: 오늘 할 차례/이번 주 첫 요일 전 · 🔴 미이행: 지나간 요일 누락
 */
export default function AdminStudyProgressSection() {
  const [state, setState] = useState({ loading: true, error: "", students: [] });
  const [filter, setFilter] = useState("all");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copiedKey, setCopiedKey] = useState("");

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: "" }));
    try {
      const res = await adminLoadStudyProgress();
      setState({ loading: false, error: "", students: res.students || [] });
      setNowMs(Date.now());
    } catch (e) {
      setState((prev) => ({ ...prev, loading: false, error: "자동 학습 현황을 불러오지 못했습니다." }));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const rows = useMemo(() => {
    return (state.students || []).map((s) => {
      const schedule = s.schedule ? normalizeSchedule(s.schedule) : null;
      const validSchedule = schedule && schedule.valid ? schedule : null;
      const log = aggregateLog((s.log && s.log.entries) || [], (s.log && s.log.start_date) || (validSchedule && validSchedule.start_date) || "");
      const week = computeWeekStatus({ schedule: validSchedule, log, nowMs });
      const report = computeGrowthReport({ schedule: validSchedule, log: { entries: (s.log && s.log.entries) || [], start_date: log.start_date }, nowMs });
      const today = log.days[kstDay(nowMs)] || null;
      const todayDone = [1, 2, 3].filter((n) => today && today.steps && today.steps[n]).length;
      const name = s.name || (s.email ? s.email.split("@")[0] : `학생 ${String(s.uid).slice(0, 6)}`);
      return {
        uid: s.uid,
        name,
        email: s.email || "",
        schedule: validSchedule,
        log,
        week,
        report,
        todayDone,
        todayCompleted: todayDone === 3,
      };
    }).sort((a, b) => {
      const order = { red: 0, yellow: 1, green: 2, none: 3 };
      const d = (order[a.week.status] ?? 9) - (order[b.week.status] ?? 9);
      if (d !== 0) return d;
      return String(a.name).localeCompare(String(b.name), "ko");
    });
  }, [state.students, nowMs]);

  const kpi = useMemo(() => {
    const count = (st) => rows.filter((r) => r.week.status === st).length;
    return { total: rows.length, green: count("green"), yellow: count("yellow"), red: count("red"), none: count("none") };
  }, [rows]);

  const visible = filter === "all" ? rows : rows.filter((r) => r.week.status === filter);

  const siteUrl = (() => { try { return `${window.location.origin}${window.location.pathname}#/auto-course`; } catch (e) { return ""; } })();
  const handleCopyAlert = async (r, lang) => {
    const lines = buildMissedAlertLines({ name: r.name, days: r.schedule?.days || [], missedDays: r.week.missed?.length || 0, url: siteUrl });
    const ok = await copyText(lines[lang]);
    if (ok) {
      setCopiedKey(`${r.uid}:${lang}`);
      setTimeout(() => setCopiedKey(""), 2000);
    }
  };

  return (
    <div data-testid="admin-study-progress" data-loaded={state.loading ? "0" : "1"} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4">
        <div>
          <h3 className="text-base font-bold text-slate-800">🎓 주 3회 자동 학습 이행 현황</h3>
          <p className="mt-0.5 break-keep text-xs text-slate-500">
            학생별 이번 주 출석·이행 신호등(🟢 정상 / 🟡 주의 / 🔴 미이행)과 시작일 기준 3·6·9·12개월 변화표입니다. 실제 기록만 표시합니다.
          </p>
        </div>
        <button
          type="button"
          data-testid="admin-study-refresh"
          onClick={load}
          disabled={state.loading}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
        >
          🔄 새로고침
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4" data-testid="admin-study-kpi">
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
          <p className="text-[11px] font-bold text-slate-500">전체 학생</p>
          <p className="mt-1 text-2xl font-black text-slate-900" data-testid="kpi-total">{kpi.total}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5">
          <p className="text-[11px] font-bold text-emerald-700">🟢 정상</p>
          <p className="mt-1 text-2xl font-black text-emerald-800" data-testid="kpi-green">{kpi.green}</p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5">
          <p className="text-[11px] font-bold text-amber-700">🟡 주의</p>
          <p className="mt-1 text-2xl font-black text-amber-800" data-testid="kpi-yellow">{kpi.yellow}</p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5">
          <p className="text-[11px] font-bold text-rose-700">🔴 미이행</p>
          <p className="mt-1 text-2xl font-black text-rose-800" data-testid="kpi-red">{kpi.red}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5" data-testid="admin-study-filters">
        {[
          { id: "all", label: `전체 (${rows.length})` },
          { id: "green", label: `🟢 정상 (${kpi.green})` },
          { id: "yellow", label: `🟡 주의 (${kpi.yellow})` },
          { id: "red", label: `🔴 미이행 (${kpi.red})` },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            data-testid={`admin-study-filter-${f.id}`}
            onClick={() => setFilter(f.id)}
            className={`rounded-full px-3 py-1.5 text-xs font-black transition ${
              filter === f.id ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {state.error ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-bold text-rose-700">{state.error}</p>
      ) : null}

      {state.loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm font-bold text-slate-500" data-testid="admin-study-loading">
          자동 학습 현황을 불러오는 중…
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm font-bold text-slate-500" data-testid="admin-study-empty">
          {rows.length === 0 ? "아직 자동 학습 스케줄을 저장한 학생이 없습니다." : "이 조건에 해당하는 학생이 없습니다."}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[980px] text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-black text-slate-500">
              <tr>
                <th className="px-3 py-2.5">학생</th>
                <th className="px-3 py-2.5">레벨 · 요일</th>
                <th className="px-3 py-2.5">이행 신호등</th>
                <th className="px-3 py-2.5">이번 주 출석</th>
                <th className="px-3 py-2.5">오늘 코스</th>
                <th className="px-3 py-2.5">학습 일수 · 문제 · 정답률</th>
                <th className="px-3 py-2.5">3 · 6 · 9 · 12개월 변화</th>
                <th className="px-3 py-2.5">🔔 미접속 1줄 알림 (₩0)</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.uid} data-testid={`admin-study-row-${r.uid}`} className="border-t border-slate-100 align-top">
                  <td className="px-3 py-3">
                    <p className="font-black text-slate-800">{r.name}</p>
                    {r.email ? <p className="mt-0.5 text-[10.5px] text-slate-400">{r.email}</p> : null}
                    <p className="mt-0.5 text-[10px] text-slate-400">{fmtDate(r.log.updated_at || (r.log.entries[r.log.entries.length - 1] || {}).at)}</p>
                  </td>
                  <td className="px-3 py-3">
                    {r.schedule ? (
                      <>
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-black text-amber-800">
                          {r.schedule.level === "intermediate" ? "🚀 중급" : "🌱 초급"}
                        </span>
                        <p className="mt-1 font-black text-slate-700" data-testid={`admin-study-days-${r.uid}`}>
                          {r.schedule.days.map((d) => DAY_KO[d]).join("·")}
                        </p>
                        <p className="text-[10px] text-slate-400">시작 {r.schedule.start_date}</p>
                      </>
                    ) : (
                      <span className="text-slate-400">스케줄 없음</span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <span
                      data-testid={`admin-study-signal-${r.uid}`}
                      data-status={r.week.status}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-black ring-1 ${SIGNAL_CLASS[r.week.status] || SIGNAL_CLASS.none}`}
                    >
                      {trafficEmoji(r.week.status)} {SIGNAL_LABEL[r.week.status] || r.week.status}
                    </span>
                    <p className="mt-1 text-[10px] font-bold text-slate-400">
                      {r.week.status === "red"
                        ? `빠진 요일 ${r.week.missed.length}개`
                        : r.week.status === "yellow"
                          ? r.week.todayScheduled && !r.week.todayDone ? "오늘 할 차례" : "이번 주 첫 요일 전"
                          : r.week.status === "green" ? "이번 주 약속 지킴" : "—"}
                    </p>
                  </td>
                  <td className="px-3 py-3">
                    <p className="font-black text-slate-800" data-testid={`admin-study-week-${r.uid}`}>
                      {r.week.doneCount} / {r.week.goal}회
                    </p>
                    <p className="mt-0.5 flex flex-wrap gap-0.5 text-[11px]" data-testid={`admin-study-week-lights-${r.uid}`}>
                      {(r.week.scheduled || []).map((k) => {
                        const done = r.week.done.includes(k);
                        const d = new Date(`${k}T00:00:00Z`).getUTCDay();
                        return (
                          <span key={k} className={`rounded px-1 font-black ${done ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-400"}`}>
                            {DAY_KO[d]}{done ? "✓" : ""}
                          </span>
                        );
                      })}
                    </p>
                  </td>
                  <td className="px-3 py-3">
                    <span data-testid={`admin-study-today-${r.uid}`} className={`rounded-full px-2 py-0.5 text-[10.5px] font-black ${r.todayCompleted ? "bg-emerald-100 text-emerald-700" : r.todayDone > 0 ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-500"}`}>
                      {r.todayDone}/3 {r.todayCompleted ? "완료" : r.todayDone > 0 ? "진행" : "미시작"}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <p className="font-black text-slate-800">
                      {r.log.totals.studyDays}일 · {r.log.totals.questions}문제 · {r.log.totals.questions > 0 ? Math.round((r.log.totals.correct / r.log.totals.questions) * 100) : "—"}%
                    </p>
                    <p className="mt-0.5 text-[10.5px] text-slate-400">완료 코스 {r.log.totals.courses}개</p>
                  </td>
                  <td className="px-3 py-3">
                    <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-4" data-testid={`admin-study-milestones-${r.uid}`}>
                      {r.report.milestones.map((m) => (
                        <div
                          key={m.id}
                          data-testid={`admin-study-${r.uid}-${m.id}`}
                          data-status={m.status}
                          className={`rounded-xl border px-2 py-1.5 ${
                            m.status === "reached"
                              ? "border-emerald-200 bg-emerald-50"
                              : m.status === "in_progress"
                                ? "border-amber-200 bg-amber-50"
                                : "border-slate-200 bg-slate-50"
                          }`}
                        >
                          <p className="flex items-center justify-between text-[10px] font-black text-slate-600">
                            <span>{m.months}개월</span>
                            <span>{MILESTONE_STATUS[m.status]}</span>
                          </p>
                          {m.status === "upcoming" ? (
                            <p className="mt-0.5 text-[10px] font-bold text-slate-400">{m.date}</p>
                          ) : (
                            <>
                              <p className="mt-0.5 text-[10.5px] font-black text-slate-800">
                                정답률 {m.metrics.accuracy == null ? "—" : `${m.metrics.accuracy}%`}
                                {m.change.accuracyDelta != null ? ` (${m.change.accuracyDelta > 0 ? "+" : ""}${m.change.accuracyDelta}%p)` : ""}
                              </p>
                              <p className="text-[10px] font-bold text-slate-500">
                                {m.status === "reached" ? `${m.date}` : `D+${m.elapsedDays}/${m.totalDays}`} · {m.metrics.studyDays}일 · {m.metrics.questions}문제
                              </p>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-3" data-testid={`admin-study-alert-${r.uid}`} data-missed={needsMissedAlert(r.week) ? "1" : "0"}>
                    {needsMissedAlert(r.week) ? (() => {
                      const lines = buildMissedAlertLines({ name: r.name, days: r.schedule?.days || [], missedDays: r.week.missed.length, url: siteUrl });
                      const mail = buildMailtoHref({
                        email: r.email || "",
                        subject: `[코리언클릭 2027] ${r.name}님 이번 주 학습 알림`,
                        body: `${lines.ko}\n\n${lines.en}`,
                      });
                      return (
                        <div className="w-56 space-y-1.5">
                          <p className="text-[10.5px] font-black text-rose-700">🔴 {DAY_KO[new Date(`${r.week.missed[0]}T00:00:00Z`).getUTCDay()] || ""} 등 {r.week.missed.length}일 놓침</p>
                          <p className="break-keep rounded-lg bg-rose-50 px-2 py-1 text-[10px] font-bold text-rose-800">{lines.ko}</p>
                          <div className="flex flex-wrap gap-1">
                            <button type="button" data-testid={`admin-study-copy-ko-${r.uid}`} onClick={() => handleCopyAlert(r, "ko")} className="rounded-lg border border-rose-300 bg-white px-2 py-1 text-[10.5px] font-black text-rose-700 hover:bg-rose-50">{copiedKey === `${r.uid}:ko` ? "✓ 복사됨" : "복사 KO"}</button>
                            <button type="button" data-testid={`admin-study-copy-en-${r.uid}`} onClick={() => handleCopyAlert(r, "en")} className="rounded-lg border border-rose-300 bg-white px-2 py-1 text-[10.5px] font-black text-rose-700 hover:bg-rose-50">{copiedKey === `${r.uid}:en` ? "✓ Copied" : "복사 EN"}</button>
                            {r.email ? (
                              <a href={mail} data-testid={`admin-study-mail-${r.uid}`} className="rounded-lg border border-indigo-300 bg-indigo-50 px-2 py-1 text-[10.5px] font-black text-indigo-700 hover:bg-indigo-100">메일 초안</a>
                            ) : (
                              <span className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-400">이메일 없음</span>
                            )}
                          </div>
                        </div>
                      );
                    })() : (
                      <span className="text-[11px] font-bold text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
