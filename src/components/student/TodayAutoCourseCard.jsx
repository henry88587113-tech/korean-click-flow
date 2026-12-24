import React from "react";
import { Link } from "react-router-dom";
import { useI18n } from "@/i18n/I18nContext";
import { getLocale } from "@/i18n/languages";
import { COURSE_STEPS } from "@/lib/autoStudy";

/**
 * 🎯 오늘의 15분 자동 코스 카드 — 학생 마이페이지(#/my-learning) 맨 위 · 원스톱 [▶ 시작하기]
 *   1단계 그림·동사 타이핑(5분) → 2단계 문장 나열·만들기(5분) → 3단계 듣고 따라 말하기(5분)
 *   완료한 단계는 체크 ✓ · 불빛이 켜지고, [▶ 시작하기] 한 번으로 이어서 학습한다.
 */
export default function TodayAutoCourseCard({ schedule, todayStatus, weekStatus, nowMs = Date.now() }) {
  const { t, lang } = useI18n();
  const locale = getLocale(lang);
  let dateLabel = "";
  try {
    dateLabel = new Date(nowMs).toLocaleDateString(locale, { month: "long", day: "numeric", weekday: "short", timeZone: "Asia/Seoul" });
  } catch (e) {
    dateLabel = new Date(nowMs).toISOString().slice(5, 10);
  }

  const hasSchedule = !!(schedule && schedule.valid);
  const doneSteps = todayStatus?.doneSteps || [];
  const doneCount = todayStatus?.doneCount || 0;
  const completed = !!todayStatus?.courseCompleted;
  const activeStep = todayStatus?.activeStep || 1;
  const startStep = activeStep > 3 ? 1 : activeStep;
  const levelMeta = (schedule && schedule.level === "intermediate")
    ? { emoji: "🚀", key: "p15.autoStudy.levelIntermediate" }
    : { emoji: "🌱", key: "p15.autoStudy.levelBeginner" };

  let statusLine = t("p15.autoStudy.todayNoSchedule");
  if (hasSchedule) {
    if (completed) statusLine = t("p15.autoStudy.todayCompletedLine");
    else if (weekStatus?.todayScheduled) statusLine = t("p15.autoStudy.todayScheduledLine");
    else statusLine = t("p15.autoStudy.todayBonusLine");
  }

  const startLabel = completed
    ? t("p15.autoStudy.startAgain")
    : doneCount > 0
      ? t("p15.autoStudy.continueStart", { step: startStep })
      : t("p15.autoStudy.startNow");

  return (
    <div
      data-testid="today-auto-course"
      data-completed={completed ? "1" : "0"}
      data-active-step={activeStep}
      data-done-count={doneCount}
      className="rounded-2xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 via-white to-orange-50 p-4 shadow-md md:p-5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-base font-black tracking-tight text-slate-900 md:text-lg">{t("p15.autoStudy.todayTitle")}</h3>
        <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-black text-amber-700 ring-1 ring-amber-200">
          🗓️ {dateLabel}
        </span>
        {hasSchedule ? (
          <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-black text-white" data-testid="today-level-badge">
            {levelMeta.emoji} {t(levelMeta.key)}
          </span>
        ) : null}
        <span className="ml-auto rounded-full bg-white px-2.5 py-0.5 text-[11px] font-black text-slate-600 ring-1 ring-slate-200">
          ⏱️ 15{lang === "ko" ? "분" : ` ${t("p15.autoStudy.minUnit")}`}
        </span>
      </div>
      <p data-testid="today-course-status-line" className="mt-1.5 break-keep text-sm font-bold text-slate-700">{statusLine}</p>

      {/* 3단계 불빛 진행 바 */}
      <div className="mt-3 flex items-center gap-1.5" data-testid="today-course-progress" aria-label={`${doneCount}/3`}>
        {[1, 2, 3].map((s) => {
          const done = doneSteps.includes(s);
          const active = !completed && s === startStep;
          return (
            <div
              key={s}
              data-testid={`today-progress-dot-${s}`}
              data-done={done ? "1" : "0"}
              className={`h-2.5 flex-1 rounded-full ${done ? "bg-emerald-500" : active ? "bg-amber-400" : "bg-slate-200"}`}
            />
          );
        })}
        <span className="ml-1 text-xs font-black text-slate-500">{doneCount}/3</span>
      </div>

      {/* 3단계 카드 */}
      <ol className="mt-3 grid gap-2.5 md:grid-cols-3">
        {COURSE_STEPS.map((meta) => {
          const done = doneSteps.includes(meta.step);
          const active = !completed && meta.step === startStep;
          return (
            <li
              key={meta.step}
              data-testid={`today-step-${meta.step}`}
              data-state={done ? "done" : active ? "active" : "todo"}
              className={`flex items-center gap-3 rounded-2xl border-2 px-3 py-2.5 transition ${
                done
                  ? "border-emerald-200 bg-emerald-50"
                  : active
                    ? "border-amber-400 bg-white shadow-md"
                    : "border-slate-200 bg-white/70"
              }`}
            >
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-base font-black ${
                  done ? "bg-emerald-500 text-white" : active ? "bg-amber-500 text-white" : "bg-slate-200 text-slate-500"
                }`}
              >
                {done ? "✓" : meta.step}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-black text-slate-900">
                  <span className="mr-1" aria-hidden="true">{meta.emoji}</span>
                  {t(meta.titleKey)}
                </span>
                <span className="block text-[11px] font-bold text-slate-500">
                  {t("p15.autoStudy.stepMinutes", { n: meta.minutes })} · {t(meta.descKey)}
                </span>
              </span>
              <span className={`shrink-0 text-lg ${active ? "animate-pulse" : ""}`} aria-hidden="true">
                {done ? "⚪" : active ? "💡" : "🔒"}
              </span>
            </li>
          );
        })}
      </ol>

      {/* 원스톱 시작 버튼 */}
      {hasSchedule ? (
        <Link
          to={`/auto-course?step=${startStep}`}
          data-testid="today-course-start"
          className="mt-4 flex min-h-[58px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-4 text-lg font-black text-white shadow-lg transition hover:brightness-105 active:scale-[0.99]"
        >
          {startLabel}
        </Link>
      ) : (
        <p className="mt-4 rounded-2xl border-2 border-dashed border-amber-300 bg-white/70 px-4 py-3 text-center text-sm font-black text-amber-800" data-testid="today-need-schedule">
          {t("p15.autoStudy.needScheduleFirst")}
        </p>
      )}

      {/* 이번 주 출석 불빛 + 기존 게임 더 풀기 */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        {hasSchedule && weekStatus && weekStatus.status !== "none" ? (
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-black text-slate-600" data-testid="today-week-lights" data-status={weekStatus.status}>
            <span>{t("p15.autoStudy.thisWeek")}</span>
            {weekStatus.scheduled.map((k) => {
              const done = weekStatus.done.includes(k);
              const isToday = k === weekStatus.todayKey;
              const d = new Date(`${k}T00:00:00Z`).getUTCDay();
              return (
                <span
                  key={k}
                  data-testid={`today-week-day-${k}`}
                  data-done={done ? "1" : "0"}
                  className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[11px] ${
                    done ? "bg-emerald-500 text-white" : isToday ? "bg-amber-400 text-white" : "bg-slate-200 text-slate-500"
                  }`}
                >
                  {t(`p15.autoStudy.dayShort${d}`)}{done ? "✓" : ""}
                </span>
              );
            })}
            <span className="text-slate-500">{t("p15.autoStudy.weekCountLine", { done: weekStatus.doneCount, goal: weekStatus.goal })}</span>
          </div>
        ) : <span />}
        <Link to="/games" data-testid="today-more-games" className="text-xs font-black text-amber-700 underline-offset-2 hover:underline">
          {t("p15.autoStudy.moreGamesLink")} →
        </Link>
      </div>
    </div>
  );
}
