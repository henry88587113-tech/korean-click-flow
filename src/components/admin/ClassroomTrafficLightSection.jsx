import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  buildReminderText,
  computeTrafficLight,
  getWeekSteps,
  isStepDone,
  sortStampsDesc,
  themeEmojiOf,
  themeKeyOf,
  trafficEmoji,
} from "@/lib/classroom";
import {
  adminDeleteClassroomStudent,
  adminLoadClassroom,
  adminSetZoomExam,
} from "@/lib/classroomService";
import { useI18n } from "@/i18n/I18nContext";

function fmtDateTime(iso) {
  const ms = Date.parse(iso || "");
  if (!ms) return "—";
  try {
    return new Date(ms).toLocaleString("ko-KR", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  } catch (e) {
    return new Date(ms).toISOString().slice(5, 16).replace("T", " ");
  }
}

const STATUS_LABEL = { green: "이번 주 완료", yellow: "진행 중", red: "미접속" };
const STATUS_CLASS = {
  green: "bg-emerald-50 text-emerald-700 border-emerald-200",
  yellow: "bg-amber-50 text-amber-800 border-amber-200",
  red: "bg-rose-50 text-rose-700 border-rose-200",
};

/**
 * 🎓 교실·불빛길 관리자 현황 — 신호등 대시보드
 *  · 초급반 / 중급반 / 전체 필터
 *  · 학생마다 4칸 불빛(1~4), 🟢 이번 주 완료 / 🟡 진행 중 / 🔴 미접속, 스탬프·최근 시험 점수
 *  · [📋 리마인드 문구 복사] 한 번에 · [④ 줌 시험 ✅] 선생님 확인 토글 · QA 기록 삭제
 */
export default function ClassroomTrafficLightSection() {
  const { t } = useI18n();
  const [state, setState] = useState({ loading: true, error: "", rows: [], stamps: [], users: {} });
  const [filter, setFilter] = useState("all");
  const [busy, setBusy] = useState("");
  const [copiedId, setCopiedId] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: "" }));
    try {
      const data = await adminLoadClassroom();
      setState({ loading: false, error: "", ...data });
      setNowMs(Date.now());
    } catch (e) {
      setState((prev) => ({ ...prev, loading: false, error: "교실 현황을 불러오지 못했습니다." }));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const students = useMemo(() => {
    const users = state.users || {};
    return (state.rows || []).map((row) => {
      const sid = row.id;
      const owner = row.owner_user_id || "";
      const u = users[owner] || {};
      const name = u.name || u.email || `학생 ${String(sid).slice(0, 6)}`;
      const cls = row.class_id === "intermediate" ? "intermediate" : "beginner";
      const myStamps = state.stamps.filter((s) => s.sid === sid);
      const tl = computeTrafficLight({ progress: row, stamps: state.stamps, nowMs, classId: cls });
      return { sid, owner, name, email: u.email || "", cls, row, tl, myStamps };
    }).sort((a, b) => {
      const order = { red: 0, yellow: 1, green: 2 };
      if (order[a.tl.status] !== order[b.tl.status]) return order[a.tl.status] - order[b.tl.status];
      return String(b.row.last_active_at || "").localeCompare(String(a.row.last_active_at || ""));
    });
  }, [state.rows, state.stamps, state.users, nowMs]);

  const visible = filter === "all" ? students : students.filter((s) => s.cls === filter);

  const kpi = useMemo(() => {
    const list = filter === "all" ? students : students.filter((s) => s.cls === filter);
    const count = (st) => list.filter((s) => s.tl.status === st).length;
    const stampTotal = list.reduce((n, s) => n + s.tl.stampsCount, 0);
    return { total: list.length, green: count("green"), yellow: count("yellow"), red: count("red"), stampTotal };
  }, [students, filter]);

  const recentStamps = useMemo(() => sortStampsDesc(state.stamps).slice(0, 20), [state.stamps]);
  const nameOfSid = useMemo(() => {
    const map = {};
    students.forEach((s) => { map[s.sid] = s.name; });
    return map;
  }, [students]);

  const copyReminder = async (stu) => {
    const text = buildReminderText({ name: stu.name, cls: stu.cls, week: stu.tl.week, activeStep: stu.tl.activeStep });
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      setCopiedId(stu.sid);
      toast.success("리마인드 문구를 복사했어요!");
      setTimeout(() => setCopiedId((cur) => (cur === stu.sid ? "" : cur)), 2200);
    } catch (e) {
      toast.error("복사하지 못했어요. 다시 눌러 주세요.");
    }
  };

  const toggleZoom = async (stu) => {
    if (busy) return;
    const done = !isStepDone(stu.row, stu.cls, stu.tl.week, 4);
    setBusy(`zoom-${stu.sid}`);
    try {
      await adminSetZoomExam({ uid: stu.owner, sid: stu.sid, cls: stu.cls, week: stu.tl.week, done });
      toast.success(done ? `④ 줌 시험 불빛을 켰어요 (${stu.name})` : `④ 줌 시험 불빛을 껐어요 (${stu.name})`);
      await load();
    } catch (e) {
      toast.error("줌 시험 표시를 저장하지 못했어요.");
    } finally {
      setBusy("");
    }
  };

  const removeStudent = async (stu) => {
    if (busy) return;
    const ok = typeof window !== "undefined" ? window.confirm(`${stu.name} 학생의 교실 기록과 스탬프 ${stu.myStamps.length}개를 지울까요? (되돌릴 수 없어요)`) : true;
    if (!ok) return;
    setBusy(`del-${stu.sid}`);
    try {
      await adminDeleteClassroomStudent(stu.sid, stu.myStamps.map((s) => s.id));
      toast.success("교실 기록을 지웠어요.");
      await load();
    } catch (e) {
      toast.error("기록을 지우지 못했어요.");
    } finally {
      setBusy("");
    }
  };

  const Filters = (
    <div className="flex flex-wrap items-center gap-2" data-testid="classroom-admin-filters">
      {[
        ["all", "전체"],
        ["beginner", "🌱 초급반"],
        ["intermediate", "🚀 중급반"],
      ].map(([key, label]) => (
        <button
          key={key}
          type="button"
          data-testid={`classroom-admin-filter-${key}`}
          onClick={() => setFilter(key)}
          className={`rounded-full px-4 py-2 text-xs font-black transition ${
            filter === key ? "bg-amber-500 text-white shadow" : "border border-slate-200 bg-white text-slate-600 hover:border-amber-300 hover:text-amber-700"
          }`}
        >
          {label}
        </button>
      ))}
      <button
        type="button"
        onClick={load}
        className="ml-auto rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-500 hover:border-amber-300 hover:text-amber-700"
      >
        🔄 새로고침
      </button>
    </div>
  );

  return (
    <div data-testid="classroom-admin-section" className="space-y-5">
      {/* 설명 */}
      <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold leading-relaxed text-amber-900">
        🎓 말문클릭 교실 · 💡 4칸 불빛 순서 공부 길 — 학생이 마이페이지에서 초급반/중급반을 고르면 여기에 나타나요.
        <br />
        🟢 이번 주 완료 · 🟡 진행 중 · 🔴 3일 넘게 미접속 — <b>[📋 리마인드 문구 복사]</b>로 바로 카톡에 붙여넣어 보낼 수 있어요.
      </div>

      {Filters}

      {/* KPI */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5" data-testid="classroom-admin-kpi">
        {[
          ["👩‍🎓 교실 학생", kpi.total, "text-slate-900"],
          ["🟢 이번 주 완료", kpi.green, "text-emerald-700"],
          ["🟡 진행 중", kpi.yellow, "text-amber-700"],
          ["🔴 미접속", kpi.red, "text-rose-700"],
          ["🎟️ 스탬프", kpi.stampTotal, "text-amber-800"],
        ].map(([label, value, cls]) => (
          <div key={label} className="rounded-2xl border border-slate-200 bg-white px-3 py-3">
            <p className="text-[11px] font-bold text-slate-500">{label}</p>
            <p className={`mt-0.5 text-2xl font-black ${cls}`}>{value}</p>
          </div>
        ))}
      </div>

      {state.error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700">
          {state.error}
        </div>
      ) : null}

      {/* 신호등 표 */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full min-w-[1040px] text-left text-sm" data-testid="classroom-admin-table">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11.5px] font-black text-slate-500 [&>th]:whitespace-nowrap">
              <th className="px-3 py-3">학생</th>
              <th className="px-3 py-3">반</th>
              <th className="px-3 py-3">주차</th>
              <th className="px-3 py-3">불빛 1 → 4</th>
              <th className="px-3 py-3">🎟️ 스탬프</th>
              <th className="px-3 py-3">최근 시험</th>
              <th className="px-3 py-3">상태</th>
              <th className="px-3 py-3">관리</th>
            </tr>
          </thead>
          <tbody>
            {state.loading && visible.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-sm font-semibold text-slate-400">
                  불러오는 중…
                </td>
              </tr>
            ) : visible.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-sm font-semibold text-slate-400">
                  아직 교실에 들어온 학생이 없어요. 학생이 마이페이지에서 초급반/중급반을 고르면 여기에 표시돼요.
                </td>
              </tr>
            ) : (
              visible.map((stu) => {
                const { tl } = stu;
                const steps = getWeekSteps(stu.row, stu.cls, tl.week);
                const s4done = isStepDone(stu.row, stu.cls, tl.week, 4);
                return (
                  <tr
                    key={stu.sid}
                    data-testid={`classroom-admin-row-${stu.sid}`}
                    data-status={tl.status}
                    className="border-b border-slate-100 last:border-0 hover:bg-amber-50/30"
                  >
                    <td className="px-3 py-3">
                      <p className="font-black text-slate-800" data-testid="classroom-admin-student-name">{stu.name}</p>
                      <p className="text-[10.5px] font-semibold text-slate-400">최근 활동 {fmtDateTime(tl.lastActiveAt)}</p>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-black ${
                          stu.cls === "intermediate" ? "bg-indigo-100 text-indigo-700" : "bg-emerald-100 text-emerald-700"
                        }`}
                      >
                        {stu.cls === "intermediate" ? "🚀 중급반" : "🌱 초급반"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 font-black text-slate-700">{tl.week}주차</td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-1" data-testid="classroom-admin-lights">
                        {steps.map((s, i) => (
                          <React.Fragment key={s.step}>
                            <span
                              title={`${s.step}단계`}
                              className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-black ${
                                s.done
                                  ? "bg-emerald-500 text-white"
                                  : s.step === tl.activeStep
                                    ? "bg-amber-400 text-white ring-2 ring-amber-200"
                                    : "bg-slate-200 text-slate-400"
                              }`}
                            >
                              {s.done ? "✅" : s.step}
                            </span>
                            {i < steps.length - 1 ? <span className="text-[10px] text-slate-300">→</span> : null}
                          </React.Fragment>
                        ))}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 font-black text-amber-800">🎟️ {tl.stampsCount}</td>
                    <td className="px-3 py-3 text-xs font-semibold text-slate-600">
                      {tl.lastStamp ? (
                        <>
                          <b className="text-slate-800">
                            {t("p11.classroom.scoreLine", { score: tl.lastStamp.score, wrong: tl.lastStamp.wrong_count })}
                          </b>
                          <br />
                          {themeEmojiOf(tl.lastStamp.theme)} {t(themeKeyOf(tl.lastStamp.theme))} · {tl.lastStamp.week}주차 · {fmtDateTime(tl.lastStamp.completed_at)}
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <span
                        data-testid="classroom-admin-status"
                        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-black ${STATUS_CLASS[tl.status]}`}
                      >
                        {trafficEmoji(tl.status)} {STATUS_LABEL[tl.status]}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          data-testid={`classroom-admin-remind-${stu.sid}`}
                          onClick={() => copyReminder(stu)}
                          className="whitespace-nowrap rounded-lg bg-amber-500 px-2.5 py-1.5 text-[11px] font-black text-white hover:bg-amber-600"
                        >
                          {copiedId === stu.sid ? "✅ 복사됨!" : "📋 리마인드 문구 복사"}
                        </button>
                        <button
                          type="button"
                          data-testid={`classroom-admin-zoom-${stu.sid}`}
                          onClick={() => toggleZoom(stu)}
                          disabled={busy === `zoom-${stu.sid}`}
                          className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-black disabled:opacity-50 ${
                            s4done
                              ? "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:text-indigo-700"
                          }`}
                        >
                          {s4done ? "④ 줌시험 ✅ 해제" : "④ 줌시험 ✅ 켜기"}
                        </button>
                        <button
                          type="button"
                          data-testid={`classroom-admin-delete-${stu.sid}`}
                          onClick={() => removeStudent(stu)}
                          disabled={busy === `del-${stu.sid}`}
                          className="rounded-lg border border-rose-200 bg-white px-2 py-1.5 text-[11px] font-bold text-rose-500 hover:bg-rose-50 disabled:opacity-50"
                          title="QA·테스트 기록 정리"
                        >
                          🧹
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* 최근 스탬프 */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4" data-testid="classroom-admin-stamps">
        <h3 className="text-sm font-black text-slate-800">🎟️ 최근 말문 월드 3D 시험 스탬프 (최신 20개)</h3>
        {recentStamps.length === 0 ? (
          <p className="mt-2 text-xs font-semibold text-slate-400">아직 스탬프가 없어요.</p>
        ) : (
          <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {recentStamps.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-[11.5px] font-semibold text-slate-600">
                <span className="font-black text-slate-800">{nameOfSid[s.sid] || `학생 ${String(s.sid).slice(0, 6)}`}</span>
                <span>
                  {s.cls === "intermediate" ? "🚀 중급반" : "🌱 초급반"} · {s.week}주차 · {themeEmojiOf(s.theme)} {t(themeKeyOf(s.theme))}
                </span>
                <span className="rounded-full bg-white px-2 py-0.5 font-black text-amber-800">
                  {t("p11.classroom.scoreLine", { score: s.score, wrong: s.wrong_count })}
                </span>
                <span className="text-slate-400">{fmtDateTime(s.completed_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
