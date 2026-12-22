import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import ClassroomLightPathCard from "@/components/student/ClassroomLightPathCard";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import {
  CLASSROOM_CLASSES,
  CLASSROOM_STEP_COUNT,
  CLASSROOM_THEME_LINKS,
  CLASSROOM_WEEK_COUNT,
  CLASSROOM_WEEKLY_FLOW,
  countDoneSteps,
  getActiveWeek,
  getThemeWeeks,
  isWeekComplete,
  isWeekUnlocked,
  textbookReadUrl,
  themeEmojiOf,
  themeKeyOf,
} from "@/lib/classroom";
import { loadMyClassroom } from "@/lib/classroomService";

/**
 * 🎓 말문클릭 교실 — 초급반 교실(Lv.1~5) · 중급반 교실(Lv.6~10)
 * 우리 반 5주 불빛 길(주차별 교재 + 말문 월드 테마 + 4칸 불빛)을 한눈에 보고,
 * 지금 켜야 할 불빛을 마이페이지와 똑같은 카드에서 바로 켠다.
 */
export default function ClassroomPage() {
  const { user, isAuthenticated } = useAuth();
  const { t } = useI18n();
  const uid = isAuthenticated ? user?.id || "" : "";

  const [state, setState] = useState({ loading: !!uid, progress: null, stamps: [] });

  const load = useCallback(async () => {
    if (!uid) {
      setState({ loading: false, progress: null, stamps: [] });
      return;
    }
    try {
      const res = await loadMyClassroom(uid);
      setState({ loading: false, progress: res.progress, stamps: res.stamps });
    } catch (e) {
      setState({ loading: false, progress: null, stamps: [] });
    }
  }, [uid]);

  useEffect(() => {
    load();
  }, [load]);

  const progress = state.progress;
  const myClassId = progress?.class_id || "";
  // 두 교실(초급반·중급반)의 5주 불빛 길을 모두 보여 준다 — 내 반은 진행 상태(✅/🔒)까지, 다른 반은 안내로.
  const shownClasses = CLASSROOM_CLASSES;

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-8 md:py-12" data-testid="classroom-page">
        <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500 p-6 text-white shadow-lg md:p-10">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1 text-[11px] font-black">
            {t("p11.classroom.heroBadge")}
          </span>
          <h1 className="mt-3 break-keep text-2xl font-black tracking-tight md:text-4xl">{t("p11.classroom.pageTitle")}</h1>
          <p className="mt-2 max-w-3xl break-keep text-sm font-semibold leading-relaxed text-amber-50 md:text-base">
            {t("p11.classroom.pageSub")}
          </p>

          {!isAuthenticated ? (
            <div className="mt-5">
              <Link
                to="/login?returnTo=%2Fclassroom"
                data-testid="classroom-login-cta"
                className="inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-black text-orange-700 shadow-md transition hover:-translate-y-0.5"
              >
                🔑 {t("p11.classroom.loginCta")} →
              </Link>
            </div>
          ) : (
            <div className="mt-5">
              <Link
                to="/my-learning"
                className="inline-flex items-center gap-2 rounded-2xl bg-white/95 px-4 py-2.5 text-xs font-black text-orange-700 shadow transition hover:bg-white"
              >
                {t("p11.classroom.backMyPage")}
              </Link>
            </div>
          )}
        </section>

        {/* 🧩 문장 연결 웹진 — 색깔 짝꿍 조사로 문장 만들기 (1클릭 진입) */}
        <section
          className="mt-6 rounded-3xl border-2 border-fuchsia-200 bg-gradient-to-r from-violet-50 via-fuchsia-50 to-amber-50 p-4 shadow-sm md:p-5"
          data-testid="classroom-sentence-guide-card"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h2 className="text-base font-black text-slate-900 md:text-lg">{t("p14.sentenceGuide.badge")}</h2>
              <p className="mt-0.5 break-keep text-[12.5px] font-semibold text-slate-600">{t("p14.sentenceGuide.subtitle")}</p>
            </div>
            <Link
              to="/sentence-guide"
              data-testid="classroom-sentence-guide-link"
              className="inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-2xl bg-gradient-to-r from-violet-500 to-fuchsia-500 px-4 py-2.5 text-xs font-black text-white shadow-md transition hover:brightness-105"
            >
              {t("p14.sentenceGuide.openCta")}
            </Link>
          </div>
        </section>

        {/* 🗓️ 주간 수업 흐름도 — 월 웹진 → 수 말문 월드 3D 미션 → 금 오답·30초 복습 → 목 Zoom 카훗식 게임 시험 */}
        <section
          className="mt-6 rounded-3xl border-2 border-amber-200 bg-white p-5 shadow-sm md:p-6"
          data-testid="classroom-weekly-flow"
        >
          <h2 className="text-lg font-black text-slate-900 md:text-xl">{t("p11.classroom.flowTitle")}</h2>
          <p className="mt-1 break-keep text-sm font-semibold text-slate-600">{t("p11.classroom.flowSub")}</p>
          <ol className="mt-4 grid gap-2.5 md:grid-cols-4">
            {CLASSROOM_WEEKLY_FLOW.map((f, i) => (
              <li
                key={f.id}
                data-testid={`classroom-flow-${f.id}`}
                data-exam={f.exam ? "1" : "0"}
                className={`relative flex flex-col rounded-2xl border-2 p-3.5 ${
                  f.exam ? "border-indigo-300 bg-indigo-50" : "border-amber-200 bg-amber-50/70"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-black text-white ${
                      f.exam ? "bg-indigo-500" : "bg-amber-400"
                    }`}
                  >
                    {t(f.dayKey)}
                  </span>
                  <span className="text-2xl leading-none" aria-hidden="true">{f.emoji}</span>
                </div>
                <p className="mt-2 text-sm font-black leading-snug text-slate-900">{t(f.titleKey)}</p>
                <p className="mt-0.5 break-keep text-[11.5px] font-semibold leading-snug text-slate-500">{t(f.descKey)}</p>
                {f.exam ? (
                  <p className="mt-2 inline-flex w-fit rounded-full bg-indigo-500 px-2.5 py-0.5 text-[10.5px] font-black text-white">
                    {t("p11.classroom.flowExamBadge")}
                  </p>
                ) : null}
                {i < CLASSROOM_WEEKLY_FLOW.length - 1 ? (
                  <span className="pointer-events-none absolute -right-3.5 top-1/2 hidden -translate-y-1/2 text-base font-black text-amber-500 md:block" aria-hidden="true">
                    →
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
        </section>

        {/* 반 소개 카드 (2개 교실) */}
        <section className="mt-6 grid gap-3 sm:grid-cols-2" data-testid="classroom-classes">
          {CLASSROOM_CLASSES.map((c) => {
            const mine = myClassId === c.id;
            return (
              <div
                key={c.id}
                data-testid={`classroom-class-card-${c.id}`}
                className={`rounded-2xl border-2 bg-white p-4 shadow-sm ${
                  mine ? "border-amber-400 ring-2 ring-amber-100" : "border-slate-200"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-2xl">{c.emoji}</span>
                  <div>
                    <h2 className="text-base font-black text-slate-900">{t(c.nameKey)}</h2>
                    <p className="text-xs font-bold text-slate-500">{t(c.subKey)}</p>
                  </div>
                </div>
                <p className="mt-2 text-xs font-semibold text-slate-600">
                  {c.weeks.map((w) => `${w.emoji} ${t(themeKeyOf(w.theme))}`).filter((v, i, a) => a.indexOf(v) === i).join(" · ")}
                </p>
                {mine ? (
                  <p className="mt-2 inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-black text-amber-800">
                    ✓ {t("p11.classroom.myClass")}
                  </p>
                ) : null}
              </div>
            );
          })}
        </section>

        {/* 로그인한 학생: 불빛길 카드 + 반 선택 */}
        {isAuthenticated ? (
          <div data-testid="classroom-live-area">
            <ClassroomLightPathCard key={myClassId || "none"} />
            {!myClassId && state.loading ? (
              <p className="mt-3 text-center text-xs font-semibold text-slate-400">…</p>
            ) : null}
          </div>
        ) : null}

        {/* 5주 불빛 길 안내 */}
        <section className="mt-8" data-testid="classroom-weeks">
          <h2 className="text-lg font-black text-slate-900 md:text-xl">🗓️ {t("p11.classroom.weeksTitle")}</h2>
          {shownClasses.map((c) => {
            const activeWeek = myClassId === c.id ? getActiveWeek(progress, c.id) : 0;
            return (
              <div key={c.id} className="mt-4" data-testid={`classroom-weeks-${c.id}`}>
                <h3 className="text-sm font-black text-slate-700">
                  {c.emoji} {t(c.nameKey)} <span className="text-xs font-bold text-slate-400">({c.levelRange})</span>
                </h3>
                <ol className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {c.weeks.map((w) => {
                    const mineClass = myClassId === c.id;
                    const unlocked = !mineClass ? true : isWeekUnlocked(progress, c.id, w.week);
                    const completed = mineClass ? isWeekComplete(progress, c.id, w.week) : false;
                    const doneCount = mineClass ? countDoneSteps(progress, c.id, w.week) : 0;
                    const isThisWeek = mineClass && w.week === activeWeek && !completed;
                    return (
                      <li
                        key={w.week}
                        data-testid={`classroom-week-${c.id}-${w.week}`}
                        className={`rounded-2xl border-2 bg-white p-4 ${
                          completed
                            ? "border-slate-300 bg-slate-100"
                            : isThisWeek
                              ? "border-amber-400 bg-amber-50/60 shadow-md"
                              : unlocked
                                ? "border-slate-200"
                                : "border-slate-200 opacity-60"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-slate-500">
                            {t("p11.classroom.weekN", { n: w.week })}
                          </span>
                          {completed ? (
                            <span className="rounded-full bg-slate-400 px-2 py-0.5 text-[10.5px] font-black text-white">
                              {t("p11.classroom.weekComplete")}
                            </span>
                          ) : isThisWeek ? (
                            <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10.5px] font-black text-white">
                              👉 {t("p11.classroom.thisWeek")}
                            </span>
                          ) : !unlocked ? (
                            <span className="text-xs">🔒</span>
                          ) : null}
                        </div>
                        <div className="mt-2 flex items-start gap-2">
                          <span className="text-2xl leading-none">{themeEmojiOf(w.theme)}</span>
                          <div className="min-w-0">
                            <p className="text-sm font-black text-slate-900">
                              {t(themeKeyOf(w.theme))} · {t("p11.classroom.step2")}
                            </p>
                            <Link
                              to={textbookReadUrl(w.bookSlug)}
                              data-testid={`classroom-week-book-${c.id}-${w.week}`}
                              data-slug={w.bookSlug}
                              className="mt-0.5 block break-keep text-[11.5px] font-semibold text-amber-700 underline decoration-dotted underline-offset-2 hover:text-amber-900"
                            >
                              📖 {t(w.bookKey)}
                            </Link>
                          </div>
                        </div>
                        {mineClass ? (
                          <div className="mt-2 flex items-center gap-1.5 text-[11px] font-black text-slate-500">
                            <span className="flex gap-1">
                              {Array.from({ length: CLASSROOM_STEP_COUNT }).map((_, i) => (
                                <span key={i} className={`h-4 w-4 rounded-full ${i < doneCount ? "bg-slate-400" : "bg-slate-200"}`} />
                              ))}
                            </span>
                            <span>{doneCount}/4</span>
                          </div>
                        ) : null}
                        {!unlocked ? (
                          <p className="mt-2 break-keep text-[11px] font-bold text-slate-400">🔒 {t("p11.classroom.weekLocked")}</p>
                        ) : null}
                      </li>
                    );
                  })}
                </ol>
              </div>
            );
          })}
        </section>

        {/* ☕🏪🏥🚇 4가지 테마 웹진 — 실제 살아 있는 교재 읽기 페이지로 바로 연결 (깨진 링크 0) */}
        <section className="mt-8" data-testid="classroom-theme-webzines">
          <h2 className="text-lg font-black text-slate-900 md:text-xl">{t("p11.classroom.themesTitle")}</h2>
          <p className="mt-1 break-keep text-sm font-semibold text-slate-600">{t("p11.classroom.themesSub")}</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {CLASSROOM_THEME_LINKS.map((th) => {
              const weeks = getThemeWeeks(th.id);
              return (
                <div
                  key={th.id}
                  data-testid={`classroom-theme-${th.id}`}
                  className="flex flex-col rounded-2xl border-2 border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-2xl leading-none" aria-hidden="true">{th.emoji}</span>
                    <h3 className="text-base font-black text-slate-900">{t(th.nameKey)}</h3>
                  </div>
                  <p className="mt-1 text-[10.5px] font-black uppercase tracking-wide text-amber-700">{t("p11.classroom.themePrimary")}</p>
                  <p className="break-keep text-[12.5px] font-extrabold text-slate-800">{t(th.bookKey)}</p>
                  <Link
                    to={textbookReadUrl(th.bookSlug)}
                    data-testid={`classroom-theme-link-${th.id}`}
                    data-slug={th.bookSlug}
                    className="mt-2 rounded-xl bg-amber-500 px-3 py-2 text-center text-[11.5px] font-black text-white shadow transition hover:bg-amber-600"
                  >
                    {t("p11.classroom.themeOpenBook", { title: t(th.bookKey) })}
                  </Link>
                  <p className="mt-2 text-[10.5px] font-bold text-slate-400">
                    {t("p11.classroom.themeMoreBooks", { n: weeks.length })}
                  </p>
                  <ul className="mt-1 space-y-1">
                    {weeks.map((w) => (
                      <li key={`${w.classId}-${w.week}`}>
                        <Link
                          to={textbookReadUrl(w.bookSlug)}
                          data-slug={w.bookSlug}
                          className="text-[11px] font-semibold text-slate-600 underline decoration-dotted underline-offset-2 hover:text-amber-700"
                        >
                          · {t(w.classNameKey)} {t("p11.classroom.weekN", { n: w.week })} — {t(w.bookKey)}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>

        {/* 공부 방법 */}
        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 md:p-6" data-testid="classroom-how">
          <h2 className="text-base font-black text-slate-900">💡 {t("p11.classroom.howTitle")}</h2>
          <ul className="mt-2 space-y-1.5 text-sm font-semibold text-slate-600">
            <li>{t("p11.classroom.how1")}</li>
            <li>{t("p11.classroom.how2")}</li>
            <li>{t("p11.classroom.how3")}</li>
          </ul>
          <p className="mt-3 text-[11px] font-bold text-slate-400">
            {CLASSROOM_WEEK_COUNT} × {CLASSROOM_STEP_COUNT} = {CLASSROOM_WEEK_COUNT * CLASSROOM_STEP_COUNT} 💡
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
