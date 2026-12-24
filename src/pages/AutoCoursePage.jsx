import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { ensureBankKey } from "@/api/migratedBank";
import { getMigratedBank } from "@/api/questions";
import {
  COURSE_STEPS,
  buildTodayCourse,
  kstDay,
  normalizeLogEntry,
  todayCourseStatus,
} from "@/lib/autoStudy";
import {
  appendLearningLog,
  loadMyLearningLog,
  loadMyStudySchedule,
} from "@/lib/autoStudyService";
import { reportUserBlock } from "@/lib/errorReporter";
import {
  StepSentenceOrderPlayer,
  StepSpeakPlayer,
  StepTypingPlayer,
} from "@/components/student/AutoCourseStepPlayers";

function gameLinksForStep(step, level) {
  const lv = level === "intermediate" ? "intermediate" : "beginner";
  if (step === 1) {
    return [
      { to: `/games/verb-typing/${lv}`, key: "p15.autoCourse.moreVerbTyping" },
      { to: "/games/image-word-typing/beginner", key: "p15.autoCourse.moreImageTyping" },
    ];
  }
  if (step === 2) {
    return [
      { to: "/sentence-guide", key: "p15.autoCourse.moreSentenceGuide" },
      { to: `/games/sentence-order/${lv}`, key: "p15.autoCourse.moreSentenceOrder" },
    ];
  }
  return [
    { to: "/listen-repeat-books", key: "p15.autoCourse.moreListenRepeat" },
    { to: `/games/listening/${lv}`, key: "p15.autoCourse.moreListening" },
  ];
}

/**
 * 🎓 오늘의 15분 자동 코스 실행 화면 (#/auto-course)
 *   1단계 그림·동사 타이핑 → 2단계 문장 나열·만들기 → 3단계 듣고 따라 말하기 (0.75배속 → 1배속)
 *   각 단계를 마치면 체크표시·불빛이 켜지고 점수가 learning_logs 에 자동 기록된다(같은 날 중복 없음).
 *   외부 유료 API·AI 호출 0원 — 기존 문제은행(kcf-bank)만 사용한다.
 */
export default function AutoCoursePage() {
  const { user, isAuthenticated } = useAuth();
  const { t } = useI18n();
  const uid = isAuthenticated ? user?.id || "" : "";
  const [searchParams] = useSearchParams();
  const stepParam = searchParams.get("step");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [schedule, setSchedule] = useState(null);
  const [course, setCourse] = useState(null);
  const [doneMap, setDoneMap] = useState({});
  const [activeStep, setActiveStep] = useState(1);
  const [busyStep, setBusyStep] = useState(0);
  const [saveNotice, setSaveNotice] = useState(null);
  const cardRefs = useRef({});

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const s = await loadMyStudySchedule(uid);
      setSchedule(s);
      if (!s || !s.valid) {
        setLoading(false);
        return;
      }
      const dateKey = kstDay();
      await Promise.all([
        ensureBankKey("image_word_typing"),
        ensureBankKey("sentence_transform"),
        ensureBankKey("sentence_order"),
      ]);
      const iw = getMigratedBank("image_word_typing") || {};
      const st = getMigratedBank("sentence_transform") || {};
      const so = getMigratedBank("sentence_order") || {};
      const banks = {
        imageWords: iw.beginner || [],
        transforms: st.beginner || [],
        transformsIntermediate: st.intermediate_advanced || [],
        orderRows: so.beginner || [],
        orderRowsIntermediate: so.intermediate || so.beginner || [],
      };
      const built = buildTodayCourse({ level: s.level, dateKey, uid, banks });
      setCourse(built);
      if (!built.steps.some((st2) => st2.questions.length > 0)) {
        setError(t("p15.autoCourse.loadError"));
      }
      const log = await loadMyLearningLog(uid, { startDate: s.start_date });
      const today = log.days && log.days[dateKey];
      setDoneMap((today && today.steps) || {});
      const ts = todayCourseStatus(log, s);
      const wanted = Number(stepParam);
      const initial = [1, 2, 3].includes(wanted) ? wanted : (ts.activeStep <= 3 ? ts.activeStep : 0);
      setActiveStep(initial);
    } catch (e) {
      setError(t("p15.autoCourse.loadError"));
      reportUserBlock({ site: "korean-click-flow", action: "game_start", code: e?.code || "auto-course-start-failed", message: `[auto-course] ${e?.message || "start_failed"}` });
    } finally {
      setLoading(false);
    }
  }, [uid, stepParam, t]);

  useEffect(() => {
    load();
  }, [load]);

  const completedSteps = useMemo(() => [1, 2, 3].filter((s) => !!doneMap[s]), [doneMap]);
  const allDone = completedSteps.length === 3 || activeStep === 0;

  const handleStepComplete = useCallback(async (step, result) => {
    if (!course || !schedule || busyStep) return;
    const meta = COURSE_STEPS.find((x) => x.step === step);
    const entry = normalizeLogEntry({
      id: `course:${course.date}:${schedule.level}:${step}`,
      at: new Date().toISOString(),
      date: course.date,
      source: "course",
      game: `auto_course_step${step}`,
      area: meta ? meta.area : "",
      step,
      level: schedule.level,
      total: result.total,
      correct: result.correct,
      accuracy: result.accuracy,
      score: result.score,
      minutes: result.minutes,
      wrong: Array.isArray(result.wrong) ? result.wrong : [],
    });
    setBusyStep(step);
    setSaveNotice(null);
    try {
      const res = await appendLearningLog(uid, entry, { startDate: schedule.start_date });
      if (res && res.synced === false && !res.localOnly) {
        reportUserBlock({ site: "korean-click-flow", action: "score_save", code: "auto-course-log-unsynced", message: `[auto-course] step${step} saved to device only` });
      }
      const saved = res.entry || entry;
      setDoneMap((prev) => ({ ...prev, [step]: saved }));
      setSaveNotice({ step, synced: !!res.synced, duplicate: !!res.duplicate });
      if (step < 3) {
        setActiveStep(step + 1);
        setTimeout(() => {
          try { cardRefs.current[step + 1]?.scrollIntoView({ behavior: "smooth", block: "start" }); } catch (e) { /* noop */ }
        }, 120);
      } else {
        setActiveStep(0);
      }
    } catch (e) {
      reportUserBlock({ site: "korean-click-flow", action: "score_save", code: e?.code || "auto-course-save-failed", message: `[auto-course] step${step} ${e?.message || "save_failed"}` });
      throw e;
    } finally {
      setBusyStep(0);
    }
  }, [course, schedule, busyStep, uid]);

  const stepMetaOf = (n) => COURSE_STEPS.find((x) => x.step === n) || COURSE_STEPS[0];

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <SiteHeader />
      <div className="mx-auto max-w-4xl px-4 py-8 md:py-12">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link to="/my-learning" data-testid="auto-course-back" className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-black text-slate-600 hover:border-amber-300 hover:text-amber-700">
            ← {t("p15.autoCourse.backToMyLearning")}
          </Link>
          {schedule ? (
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-black text-amber-800" data-testid="auto-course-level-badge">
              {schedule.level === "intermediate" ? "🚀" : "🌱"} {t(schedule.level === "intermediate" ? "p15.autoStudy.levelIntermediate" : "p15.autoStudy.levelBeginner")} · {t("p15.autoStudy.daysLabel")} {schedule.days.map((d) => t(`p15.autoStudy.dayShort${d}`)).join("·")}
            </span>
          ) : null}
        </div>

        <div className="mt-4 text-center">
          <h1 className="text-2xl font-black tracking-tight text-slate-900 md:text-3xl">{t("p15.autoCourse.title")}</h1>
          <p className="mt-2 break-keep text-sm font-semibold text-slate-600">{t("p15.autoCourse.subtitle")}</p>
        </div>

        {loading ? (
          <div data-testid="auto-course-loading" className="mt-8 rounded-3xl border-2 border-amber-200 bg-white p-6">
            <div className="h-6 w-52 animate-pulse rounded bg-amber-100" />
            <div className="mt-4 h-28 animate-pulse rounded-2xl bg-slate-100" />
            <div className="mt-3 h-28 animate-pulse rounded-2xl bg-slate-100" />
          </div>
        ) : null}

        {!loading && (!schedule || !schedule.valid) ? (
          <div data-testid="auto-course-no-schedule" className="mt-8 rounded-3xl border-2 border-amber-300 bg-amber-50 p-6 text-center">
            <p className="text-lg font-black text-amber-900">{t("p15.autoCourse.needScheduleTitle")}</p>
            <p className="mt-2 break-keep text-sm font-semibold text-amber-800">{t("p15.autoCourse.needScheduleDesc")}</p>
            <Link to="/my-learning" className="mt-4 inline-flex min-h-[52px] items-center justify-center rounded-2xl bg-amber-500 px-6 text-base font-black text-white shadow">
              {t("p15.autoCourse.goMyLearning")} →
            </Link>
          </div>
        ) : null}

        {!loading && schedule && schedule.valid && course ? (
          <>
            {/* 3단계 불빛 진행 바 */}
            <div className="mt-6 flex items-center justify-center gap-2 md:gap-4" data-testid="auto-course-progress">
              {[1, 2, 3].map((n) => {
                const meta = stepMetaOf(n);
                const done = !!doneMap[n];
                const active = activeStep === n;
                return (
                  <React.Fragment key={n}>
                    <div
                      data-testid={`course-step-light-${n}`}
                      data-state={done ? "done" : active ? "active" : "todo"}
                      className={`flex flex-col items-center gap-1 ${done || active ? "" : "opacity-60"}`}
                    >
                      <span
                        className={`flex h-12 w-12 items-center justify-center rounded-full text-lg font-black shadow-sm ${
                          done ? "bg-emerald-500 text-white" : active ? "kcf-auto-bulb bg-amber-400 text-white" : "bg-slate-200 text-slate-500"
                        }`}
                      >
                        {done ? "✓" : meta.emoji}
                      </span>
                      <span className="text-[11px] font-black text-slate-600">{t("p15.autoStudy.stepN", { n })}</span>
                    </div>
                    {n < 3 ? <span className="pb-4 text-lg font-black text-slate-300" aria-hidden="true">→</span> : null}
                  </React.Fragment>
                );
              })}
            </div>

            {allDone ? (
              <div data-testid="auto-course-complete" className="mt-5 rounded-3xl border-2 border-emerald-300 bg-emerald-50 p-5 text-center">
                <p className="text-xl font-black text-emerald-900">🎉 {t("p15.autoCourse.allDoneTitle")}</p>
                <p className="mt-1 break-keep text-sm font-semibold text-emerald-800">{t("p15.autoCourse.allDoneDesc")}</p>
                <div className="mt-3 flex flex-col justify-center gap-2 sm:flex-row">
                  <Link to="/my-learning" data-testid="auto-course-go-report" className="inline-flex min-h-[52px] items-center justify-center rounded-2xl bg-emerald-500 px-6 text-base font-black text-white shadow hover:bg-emerald-600">
                    📈 {t("p15.autoCourse.goReport")} →
                  </Link>
                  <button
                    type="button"
                    data-testid="auto-course-replay"
                    onClick={() => setActiveStep(1)}
                    className="inline-flex min-h-[52px] items-center justify-center rounded-2xl border-2 border-emerald-300 bg-white px-6 text-base font-black text-emerald-700"
                  >
                    🔁 {t("p15.autoCourse.replayAll")}
                  </button>
                </div>
              </div>
            ) : null}

            {/* 3단계 카드 */}
            <ol className="mt-6 space-y-4">
              {COURSE_STEPS.map((meta) => {
                const stepData = course.steps.find((s) => s.step === meta.step) || { questions: [] };
                const done = !!doneMap[meta.step];
                const active = activeStep === meta.step;
                const result = doneMap[meta.step];
                const links = gameLinksForStep(meta.step, schedule.level);
                return (
                  <li
                    key={meta.step}
                    ref={(el) => { cardRefs.current[meta.step] = el; }}
                    data-testid={`course-step-${meta.step}`}
                    data-state={done ? "done" : active ? "active" : "todo"}
                    className={`scroll-mt-24 rounded-3xl border-2 p-4 md:p-5 ${
                      done
                        ? "border-emerald-200 bg-emerald-50/60"
                        : active
                          ? "border-amber-400 bg-white shadow-lg"
                          : "border-slate-200 bg-white/70"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`flex h-10 w-10 items-center justify-center rounded-full text-base font-black ${done ? "bg-emerald-500 text-white" : active ? "bg-amber-500 text-white" : "bg-slate-200 text-slate-500"}`}>
                        {done ? "✓" : meta.step}
                      </span>
                      <div className="min-w-0 flex-1">
                        <h2 className="text-base font-black text-slate-900 md:text-lg">
                          <span className="mr-1" aria-hidden="true">{meta.emoji}</span>
                          {t(meta.titleKey)}
                          <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-black text-slate-600">
                            {t("p15.autoStudy.stepMinutes", { n: meta.minutes })}
                          </span>
                        </h2>
                        <p className="text-xs font-bold text-slate-500">{t(meta.descKey)}</p>
                      </div>
                      {done ? (
                        <span data-testid={`course-step-${meta.step}-done`} className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-black text-emerald-800">
                          ✓ {t("p15.autoCourse.stepDoneScore", { accuracy: result?.accuracy ?? 0, score: result?.score ?? 0 })}
                        </span>
                      ) : !active ? (
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-black text-slate-500">🔒 {t("p15.autoCourse.stepLocked")}</span>
                      ) : null}
                    </div>

                    {active ? (
                      <>
                        {meta.step === 1 ? (
                          <StepTypingPlayer stepMeta={meta} questions={stepData.questions} onComplete={(r) => handleStepComplete(1, r)} busy={busyStep === 1} />
                        ) : null}
                        {meta.step === 2 ? (
                          <StepSentenceOrderPlayer questions={stepData.questions} onComplete={(r) => handleStepComplete(2, r)} busy={busyStep === 2} />
                        ) : null}
                        {meta.step === 3 ? (
                          <StepSpeakPlayer questions={stepData.questions} onComplete={(r) => handleStepComplete(3, r)} busy={busyStep === 3} />
                        ) : null}
                        <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-[11px] font-bold text-slate-500">
                          {t("p15.autoCourse.gameAggregateNote")}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {links.map((l) => (
                            <Link key={l.to} to={l.to} className="rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-black text-amber-700 hover:bg-amber-50">
                              {t(l.key)} →
                            </Link>
                          ))}
                        </div>
                      </>
                    ) : null}

                    {done && !active ? (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-500">
                          {t("p15.autoCourse.stepSavedNote")}
                        </span>
                        <button
                          type="button"
                          data-testid={`course-step-${meta.step}-review`}
                          onClick={() => setActiveStep(meta.step)}
                          className="rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs font-black text-emerald-700 hover:bg-emerald-50"
                        >
                          🔁 {t("p15.autoCourse.reviewStep")}
                        </button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ol>

            {saveNotice ? (
              <p
                data-testid="auto-course-save-notice"
                data-synced={saveNotice.synced ? "1" : "0"}
                data-duplicate={saveNotice.duplicate ? "1" : "0"}
                className="mt-4 rounded-2xl bg-white px-4 py-2.5 text-center text-xs font-black text-slate-600 ring-1 ring-slate-200"
              >
                {saveNotice.synced ? "💾" : "📱"} {saveNotice.synced ? t("p15.autoCourse.savedSynced") : t("p15.autoCourse.savedLocal")}
                {saveNotice.duplicate ? ` · ${t("p15.autoCourse.alreadyRecorded")}` : ""}
              </p>
            ) : null}

            {error ? (
              <div data-testid="auto-course-error" className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700">
                <span>{error}</span>
                <button type="button" onClick={load} className="rounded-xl border border-rose-300 bg-white px-3 py-1.5 text-xs font-black text-rose-700">{t("p15.autoCourse.retry")}</button>
              </div>
            ) : null}
          </>
        ) : null}

        {!loading && error && !course ? (
          <div data-testid="auto-course-error" className="mt-6 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700">
            <span>{error}</span>
            <button type="button" onClick={load} className="rounded-xl border border-rose-300 bg-white px-3 py-1.5 text-xs font-black text-rose-700">{t("p15.autoCourse.retry")}</button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
