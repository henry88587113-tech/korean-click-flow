import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { getLocale } from "@/i18n/languages";
import { loadMyLearningLog, loadMyStudySchedule } from "@/lib/autoStudyService";
import { loadMyClassroom } from "@/lib/classroomService";
import { loadMyApproval2027 } from "@/lib/approval2027Service";
import { loadTutorHistory } from "@/lib/koreanTutorEngine";
import { loadWrongNotebook } from "@/lib/wrongAnswerNotebook";
import { autoConnectEmail, getStudentKey, readStudent } from "@/lib/unifiedHistory";
import {
  kstWeekStart,
  makeThursdayRoomCode,
  nextThursdayKey,
  slotById,
} from "@/lib/thursdayEscape";
import { buildLearningNavigation } from "@/lib/learningNavigation";

const STATE_STYLE = {
  done: { chip: "bg-emerald-500 text-white", ring: "border-emerald-300 bg-emerald-50", dot: "bg-emerald-500", text: "text-emerald-700" },
  active: { chip: "bg-indigo-600 text-white", ring: "border-indigo-400 bg-indigo-50", dot: "bg-indigo-500 animate-pulse", text: "text-indigo-700" },
  todo: { chip: "bg-slate-200 text-slate-600", ring: "border-slate-200 bg-white", dot: "bg-slate-300", text: "text-slate-500" },
  locked: { chip: "bg-slate-300 text-slate-600", ring: "border-slate-200 bg-slate-50", dot: "bg-slate-300", text: "text-slate-500" },
};

function fmtDayShort(dateKey, locale) {
  if (!dateKey) return "";
  try {
    return new Date(`${dateKey}T12:00:00+09:00`).toLocaleDateString(locale, { month: "numeric", day: "numeric", weekday: "short" });
  } catch (e) {
    return dateKey.slice(5);
  }
}

/**
 * 🧭 2027 학생 마이페이지 '학습 내비게이션' (기획서 2장 · ₩0 Firestore)
 *  ① 밀린 숙제 배너 (있을 때만) → [지금 바로 이어하기]
 *  ② Day 1 → Day 2 → Day 3 → 목 Zoom → 3D 시험  5칸 상태 바
 *  ③ 오늘의 15분 3단계 원클릭 순차 진행
 *  ④ 주간 필수 미션 — 하나 쌤 5분 · 읽기클릭 · 말문 월드 3D
 *  ⑤ 내 오답 노트 → 웹진 직행  (+ 권한 분리: 시험 무료 / 직인 학생증·1년 수료증은 승인 학생 전용)
 */
export default function LearningNavigationSection() {
  const { user, isAuthenticated } = useAuth();
  const { t, lang } = useI18n();
  const locale = getLocale(lang);
  const uid = isAuthenticated ? user?.id || "" : "";
  const email = user?.email || "";
  const aliveRef = useRef(true);

  const [state, setState] = useState({
    loading: true,
    schedule: null,
    log: null,
    classroom: null,
    approval: null,
    tutorHistory: null,
    wrongItems: [],
    unifiedSessions: [],
    nowMs: Date.now(),
  });

  const load = useCallback(async () => {
    const wrongItems = loadWrongNotebook();
    const tutorHistory = loadTutorHistory();
    if (!uid) {
      setState((p) => ({ ...p, loading: false, schedule: null, log: null, classroom: null, approval: null, tutorHistory, wrongItems }));
      return;
    }
    try {
      const [schedule, approval, classroom] = await Promise.all([
        loadMyStudySchedule(uid).catch(() => null),
        loadMyApproval2027(uid, email).catch(() => null),
        loadMyClassroom(uid).catch(() => null),
      ]);
      const log = await loadMyLearningLog(uid, { startDate: (schedule && schedule.start_date) || "" }).catch(() => null);
      // 통합 이력(읽기클릭 등 다른 앱 기록) — 로그인 이메일 키로 자동 연결(있으면)
      let unifiedSessions = [];
      try {
        let key = getStudentKey();
        if (!key && email) {
          const info = autoConnectEmail(email);
          key = info ? info.key : "";
        }
        if (key) {
          const doc = await readStudent(key);
          unifiedSessions = doc && Array.isArray(doc.sessions) ? doc.sessions : [];
        }
      } catch (e) {
        unifiedSessions = [];
      }
      if (!aliveRef.current) return;
      setState({ loading: false, schedule, log, classroom, approval, tutorHistory, wrongItems, unifiedSessions, nowMs: Date.now() });
    } catch (e) {
      if (!aliveRef.current) return;
      setState((p) => ({ ...p, loading: false, tutorHistory, wrongItems }));
    }
  }, [uid, email]);

  useEffect(() => {
    aliveRef.current = true;
    load();
    const onFocus = () => load();
    const onVisible = () => { if (!document.hidden) load(); };
    const onWrong = () => setState((p) => ({ ...p, wrongItems: loadWrongNotebook() }));
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("kcf-wrong-notebook-changed", onWrong);
    window.addEventListener("storage", onWrong);
    return () => {
      aliveRef.current = false;
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("kcf-wrong-notebook-changed", onWrong);
      window.removeEventListener("storage", onWrong);
    };
  }, [load]);

  const nav = useMemo(
    () =>
      buildLearningNavigation({
        schedule: state.schedule,
        log: state.log,
        classroom: state.classroom,
        approval: state.approval,
        tutorHistory: state.tutorHistory,
        wrongItems: state.wrongItems,
        unifiedSessions: state.unifiedSessions,
        nowMs: state.nowMs,
      }),
    [state]
  );

  const thuHref = useMemo(() => {
    try {
      const nextKey = nextThursdayKey(state.nowMs);
      const weekStart = kstWeekStart(Date.parse(`${nextKey}T12:00:00+09:00`) || state.nowMs);
      const level = nav.level === "intermediate" ? "intermediate" : "beginner";
      const slot = slotById(level);
      const code = makeThursdayRoomCode(weekStart, slot.id);
      return `/thursday-escape?room=${code}&lang=${lang}`;
    } catch (e) {
      return "/thursday-escape";
    }
  }, [state.nowMs, nav.level, lang]);

  const clsLabel = nav.clsId === "intermediate" ? t("p25.learningNav.classIntermediate") : t("p25.learningNav.classBeginner");
  const stateLabel = (cell) => {
    if (cell.overdue) return t("p25.learningNav.stateOverdue");
    if (cell.state === "done") return t("p25.learningNav.stateDone");
    if (cell.state === "active") return t("p25.learningNav.stateActive");
    if (cell.state === "locked") return t("p25.learningNav.stateLocked");
    return t("p25.learningNav.stateTodo");
  };
  const stateIcon = (cell) => {
    if (cell.overdue) return "🔴";
    return { done: "✓", active: "◐", todo: "○", locked: "🔒" }[cell.state] || "○";
  };
  const stepCta = (step, index, course) => {
    if (step.done) return t("p25.learningNav.stepDone");
    const prevDone = index === 0 || course.steps[index - 1].done;
    const active = !course.completed && step.step === course.startStep;
    if (active) {
      return course.doneCount === 0 ? t("p25.learningNav.stepStart") : t("p25.learningNav.stepContinue", { n: step.step });
    }
    return course.doneCount > 0 && !prevDone ? t("p25.learningNav.stepLocked") : t("p25.learningNav.stepWait");
  };

  return (
    <section
      data-testid="learning-nav"
      data-loaded={state.loading ? "0" : "1"}
      data-approved={nav.canCertificate ? "1" : "0"}
      className="mt-6 overflow-hidden rounded-3xl border-2 border-indigo-200 bg-gradient-to-br from-indigo-50 via-white to-amber-50 p-4 shadow-md md:p-5"
    >
      {/* ① 상단: 제목 + 주차/반 배지 */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-black tracking-tight text-slate-900 md:text-xl">{t("p25.learningNav.sectionTitle")}</h2>
          <p className="mt-1 break-keep text-xs font-semibold text-slate-600 md:text-sm">{t("p25.learningNav.sectionSub")}</p>
        </div>
        <span className="rounded-full bg-indigo-600 px-3 py-1 text-[11px] font-black text-white" data-testid="learning-nav-week-badge">
          {t("p25.learningNav.weekBadge", { week: nav.week, cls: clsLabel })}
        </span>
      </div>

      {/* ① 밀린 숙제 배너 — 있을 때만 */}
      {nav.overdue.has ? (
        <div
          data-testid="learning-nav-overdue"
          className="mt-3 rounded-2xl border-2 border-rose-300 bg-gradient-to-r from-rose-50 via-white to-amber-50 p-3.5 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-black text-rose-900">{t("p25.learningNav.overdueTitle", { n: nav.overdue.count })}</p>
              <p className="mt-0.5 text-xs font-bold text-rose-800">
                {t("p25.learningNav.overdueDesc", { day: nav.overdue.first.index, date: fmtDayShort(nav.overdue.first.dateKey, locale) })}
              </p>
            </div>
            <Link
              to={nav.overdue.href}
              data-testid="learning-nav-overdue-cta"
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-rose-600 px-4 text-sm font-black text-white shadow-md transition hover:bg-rose-700 active:scale-[0.98]"
            >
              {t("p25.learningNav.overdueCta")} →
            </Link>
          </div>
        </div>
      ) : null}

      {/* ② 5칸 상태 바: Day 1 → Day 2 → Day 3 → 목 Zoom → 3D 시험 */}
      {!state.loading && !nav.hasSchedule ? (
        <div data-testid="learning-nav-no-schedule" className="mt-3 rounded-2xl border-2 border-dashed border-amber-300 bg-white/80 p-3 text-center">
          <p className="text-sm font-black text-amber-800">{t("p25.learningNav.noScheduleTitle")}</p>
          <p className="mt-0.5 text-xs font-bold text-amber-700">{t("p25.learningNav.noScheduleDesc")}</p>
        </div>
      ) : null}
      <div className="mt-3 grid grid-cols-5 gap-1.5" data-testid="learning-nav-steps">
        {nav.navCells.map((cell, idx) => {
          const st = STATE_STYLE[cell.state] || STATE_STYLE.todo;
          const dateShort = cell.dateKey ? fmtDayShort(cell.dateKey, locale) : "";
          const wrap = (inner) =>
            cell.key === "zoom" ? (
              <Link
                key={cell.key}
                to={thuHref}
                data-testid={`nav-step-${cell.key}`}
                data-state={cell.state}
                data-overdue={cell.overdue ? "1" : "0"}
                className={`flex min-h-[92px] flex-col items-center justify-center gap-0.5 rounded-2xl border-2 px-1 py-2 text-center transition hover:brightness-[0.98] ${st.ring}`}
              >
                {inner}
              </Link>
            ) : cell.key === "exam3d" ? (
              <a
                key={cell.key}
                href={nav.missions[2].href}
                target="_blank"
                rel="noopener noreferrer"
                data-testid={`nav-step-${cell.key}`}
                data-state={cell.state}
                data-overdue={cell.overdue ? "1" : "0"}
                className={`flex min-h-[92px] flex-col items-center justify-center gap-0.5 rounded-2xl border-2 px-1 py-2 text-center transition hover:brightness-[0.98] ${st.ring}`}
              >
                {inner}
              </a>
            ) : (
              <Link
                key={cell.key}
                to={cell.state === "locked" ? "/my-learning" : nav.overdue.has && nav.overdue.first && cell.key === nav.overdue.first.key ? nav.overdue.href : `/auto-course?step=1`}
                data-testid={`nav-step-${cell.key}`}
                data-state={cell.state}
                data-overdue={cell.overdue ? "1" : "0"}
                className={`flex min-h-[92px] flex-col items-center justify-center gap-0.5 rounded-2xl border-2 px-1 py-2 text-center transition hover:brightness-[0.98] ${st.ring}`}
              >
                {inner}
              </Link>
            );
          return wrap(
            <>
              <span className="flex items-center gap-1 text-[10px] font-black text-slate-400">
                <span>{idx + 1}</span>
                {idx < nav.navCells.length - 1 ? <span aria-hidden="true">→</span> : null}
              </span>
              <span className="text-[12px] font-black leading-tight text-slate-900">
                {t(cell.labelKey, cell.labelVars || undefined)}
              </span>
              <span className={`text-lg leading-none ${cell.state === "done" ? "text-emerald-600" : cell.state === "active" ? "text-indigo-600" : "text-slate-400"}`} aria-hidden="true">
                {stateIcon(cell)}
              </span>
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-black leading-none ${cell.overdue ? "bg-rose-500 text-white" : st.chip}`} data-testid={`nav-state-${cell.key}`}>
                {stateLabel(cell)}
              </span>
              {dateShort ? <span className="text-[9.5px] font-bold text-slate-400">{dateShort}</span> : null}
            </>
          );
        })}
      </div>

      {/* ③ 오늘의 15분 3단계 — 원클릭 순차 진행 */}
      <div data-testid="learning-nav-today" className="mt-3 rounded-2xl border-2 border-amber-300 bg-white/90 p-3.5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-slate-900 md:text-base">🎯 {t("p25.learningNav.todayTitle")}</h3>
            <p className="text-[11px] font-bold text-slate-500">{t("p25.learningNav.todaySub")}</p>
          </div>
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-black text-amber-800" data-testid="learning-nav-today-count">
            {nav.todayCourse.doneCount}/3
          </span>
        </div>
        <ol className="mt-2.5 space-y-1.5">
          {nav.todayCourse.steps.map((step, index) => {
            const active = !nav.todayCourse.completed && step.step === nav.todayCourse.startStep;
            const st = step.done ? "done" : active ? "active" : "todo";
            const sty = STATE_STYLE[st];
            return (
              <li
                key={step.step}
                data-testid={`nav-today-step-${step.step}`}
                data-state={st}
                className={`flex items-center gap-2.5 rounded-xl border-2 px-2.5 py-2 ${sty.ring}`}
              >
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-black ${step.done ? "bg-emerald-500 text-white" : active ? "bg-amber-500 text-white" : "bg-slate-200 text-slate-500"}`}>
                  {step.done ? "✓" : step.step}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-black text-slate-900">
                    {step.emoji} {t(step.titleKey)}
                  </span>
                  <span className="block truncate text-[10.5px] font-bold text-slate-500">
                    {t("p25.learningNav.stepMinutes", { n: step.minutes })} · {t(step.descKey)}
                  </span>
                </span>
                {active ? (
                  <Link
                    to={nav.todayCourse.href}
                    data-testid={`nav-today-step-cta-${step.step}`}
                    className="shrink-0 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-3 py-2 text-[12px] font-black text-white shadow-md transition hover:brightness-105 active:scale-[0.98]"
                  >
                    {stepCta(step, index, nav.todayCourse)}
                  </Link>
                ) : (
                  <span className={`shrink-0 text-[11px] font-black ${step.done ? "text-emerald-700" : "text-slate-400"}`}>{stepCta(step, index, nav.todayCourse)}</span>
                )}
              </li>
            );
          })}
        </ol>
        {nav.todayCourse.completed ? (
          <p className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-center text-xs font-black text-emerald-700" data-testid="learning-nav-today-complete">
            {t("p25.learningNav.todayComplete")}
          </p>
        ) : nav.todayCourse.hasSchedule ? (
          <Link
            to={nav.todayCourse.href}
            data-testid="learning-nav-today-cta"
            className="mt-2.5 flex min-h-[48px] w-full items-center justify-center rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 text-[15px] font-black text-white shadow-md transition hover:brightness-105 active:scale-[0.99]"
          >
            {nav.todayCourse.doneCount > 0
              ? t("p25.learningNav.stepContinue", { n: nav.todayCourse.startStep })
              : t("p25.learningNav.stepStart")}
          </Link>
        ) : null}
      </div>

      {/* ④ 주간 필수 미션 */}
      <div data-testid="learning-nav-missions" className="mt-3">
        <h3 className="text-sm font-black text-slate-900 md:text-base">✅ {t("p25.learningNav.missionsTitle")}</h3>
        <ul className="mt-2 grid gap-2 md:grid-cols-3">
          {nav.missions.map((m) => (
            <li
              key={m.id}
              data-testid={`nav-mission-${m.id}`}
              data-state={m.done ? "done" : "todo"}
              className={`flex items-center gap-2.5 rounded-2xl border-2 px-3 py-2.5 ${m.done ? "border-emerald-300 bg-emerald-50" : "border-slate-200 bg-white"}`}
            >
              <span className="text-xl" aria-hidden="true">{m.emoji}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-black text-slate-900">{t(m.titleKey)}</span>
                <span className="block truncate text-[10.5px] font-bold text-slate-500">{t(m.descKey)}</span>
              </span>
              {m.done ? (
                <span className="shrink-0 rounded-full bg-emerald-500 px-2.5 py-1 text-[11px] font-black text-white">{t("p25.learningNav.missionDone")}</span>
              ) : m.external ? (
                <a
                  href={m.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid={`nav-mission-cta-${m.id}`}
                  className="shrink-0 rounded-xl bg-indigo-600 px-2.5 py-1.5 text-[11.5px] font-black text-white hover:bg-indigo-700"
                >
                  {t(m.ctaKey)}
                </a>
              ) : (
                <Link
                  to={m.href}
                  data-testid={`nav-mission-cta-${m.id}`}
                  className="shrink-0 rounded-xl bg-indigo-600 px-2.5 py-1.5 text-[11.5px] font-black text-white hover:bg-indigo-700"
                >
                  {t(m.ctaKey)}
                </Link>
              )}
            </li>
          ))}
        </ul>
      </div>

      {/* ⑤ 내 오답 노트 → 웹진 직행 */}
      <div data-testid="learning-nav-wrong" className="mt-3 rounded-2xl border-2 border-amber-200 bg-white/90 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-black text-slate-900 md:text-base">📝 {t("p25.learningNav.wrongTitle")}</h3>
          <Link to="/wrong-notebook" data-testid="learning-nav-wrong-all" className="text-[11.5px] font-black text-amber-700 underline-offset-2 hover:underline">
            {t("p25.learningNav.wrongAll")}
          </Link>
        </div>
        {nav.wrongLinks.length === 0 ? (
          <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-xs font-bold text-slate-500">{t("p25.learningNav.wrongEmpty")}</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {nav.wrongLinks.map((w) => (
              <li key={w.id} data-testid={`nav-wrong-${w.id}`} className="flex items-center gap-2 rounded-xl bg-amber-50/70 px-2.5 py-2 ring-1 ring-amber-100">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-black text-slate-800">{t(w.labelKey)}</span>
                  <span className="block truncate text-[10.5px] font-bold text-slate-500">
                    {t("p25.learningNav.wrongCount", { n: w.count })}{w.sample ? ` · ${w.sample}` : ""}
                  </span>
                </span>
                <Link
                  to={w.href}
                  data-testid={`nav-wrong-cta-${w.id}`}
                  className="shrink-0 rounded-xl border border-amber-300 bg-white px-2.5 py-1.5 text-[11.5px] font-black text-amber-800 hover:bg-amber-100"
                >
                  {t("p25.learningNav.wrongWebzine")}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* ⑥ 권한 분리 안내 + 하단 빠른 메뉴 */}
      <div data-testid="learning-nav-perm" data-approved={nav.canCertificate ? "1" : "0"} className="mt-3 rounded-2xl border border-slate-200 bg-white/80 p-3">
        <h3 className="text-xs font-black text-slate-800">🔐 {t("p25.learningNav.permTitle")}</h3>
        <ul className="mt-1.5 space-y-1 text-[11.5px] font-bold text-slate-600">
          <li><span className="mr-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-black text-emerald-700">FREE</span>{t("p25.learningNav.permFree")}</li>
          <li>
            <span className={`mr-1 rounded px-1.5 py-0.5 text-[10px] font-black ${nav.canCertificate ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"}`}>
              {nav.canCertificate ? t("p25.learningNav.permOk") : t("p25.learningNav.permLocked")}
            </span>
            {t("p25.learningNav.permApproved")}
          </li>
        </ul>
        <div className="mt-2.5 flex flex-wrap gap-1.5" data-testid="learning-nav-quick">
          <Link to="/games/spelling-bee" data-testid="learning-nav-spelling-bee" className="rounded-full bg-amber-100 px-3 py-1.5 text-[11.5px] font-black text-amber-800 hover:bg-amber-200">🐝 {String(lang || "ko").toLowerCase().startsWith("ko") ? "한·영 스펠링 비" : "Spelling Bee"}</Link>
          <Link to="/korean-exams" className="rounded-full bg-slate-100 px-3 py-1.5 text-[11.5px] font-black text-slate-700 hover:bg-slate-200">📝 {t("p25.learningNav.quickExam")}</Link>
          <Link to="/topik-mock" className="rounded-full bg-slate-100 px-3 py-1.5 text-[11.5px] font-black text-slate-700 hover:bg-slate-200">🏛️ {t("p25.learningNav.quickTopik")}</Link>
          <Link to="/my-student-id" className="rounded-full bg-slate-100 px-3 py-1.5 text-[11.5px] font-black text-slate-700 hover:bg-slate-200">🪪 {t("p25.learningNav.quickId")}</Link>
          <Link to="/teacher-messages" className="rounded-full bg-slate-100 px-3 py-1.5 text-[11.5px] font-black text-slate-700 hover:bg-slate-200">💬 {t("p25.learningNav.quickTalk")}</Link>
          <Link to="/career-center" className="rounded-full bg-slate-100 px-3 py-1.5 text-[11.5px] font-black text-slate-700 hover:bg-slate-200">💼 {t("p25.learningNav.quickCareer")}</Link>
        </div>
      </div>
    </section>
  );
}
