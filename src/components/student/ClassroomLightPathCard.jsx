import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { getLocale } from "@/i18n/languages";
import {
  CLASSROOM_CLASSES,
  CLASSROOM_STEP_KEYS,
  buildMalmunWorldUrl,
  computeWrongAnswerGate,
  countDoneSteps,
  countReviewedWrongItems,
  countUnreviewedWrongItems,
  getActiveStep,
  getActiveWeek,
  getClassDef,
  getThemeLink,
  getWeekDef,
  getWeekSteps,
  isWeekComplete,
  latestStampFor,
  readClassroomReviewEvidence,
  saveClassroomBridgeContext,
  sortStampsDesc,
  textbookReadUrl,
  themeEmojiOf,
  themeKeyOf,
  CLASSROOM_WEEK_COUNT,
} from "@/lib/classroom";
import {
  chooseClassroomClass,
  loadMyClassroom,
  markClassroomStep,
} from "@/lib/classroomService";
import { loadWrongNotebook } from "@/lib/wrongAnswerNotebook";
import { getReviewCard } from "@/lib/fsrsReview";

function fmtDate(iso, locale) {
  const ms = Date.parse(iso || "");
  if (!ms) return "";
  try {
    return new Date(ms).toLocaleDateString(locale || "ko-KR", { month: "short", day: "numeric" });
  } catch (e) {
    return new Date(ms).toISOString().slice(5, 10);
  }
}

/** 기기에 남아 있는 오답 중 이번 주 ② 시험 이후 것 — 아직 안 푼 수 / 다시 푼 수 */
function readLocalWrongStats(progress, clsId, week) {
  try {
    const items = loadWrongNotebook();
    if (!items.length) return { total: 0, unreviewed: 0, reviewed: 0 };
    const step2 = clsId ? stepOfSafe(progress, clsId, week, 2) : null;
    const sinceIso = (step2 && step2.at) || "";
    const unreviewed = countUnreviewedWrongItems(items, getReviewCard, { sinceIso });
    const reviewed = countReviewedWrongItems(items, getReviewCard, { sinceIso });
    return { total: items.length, unreviewed, reviewed };
  } catch (e) {
    return { total: 0, unreviewed: 0, reviewed: 0 };
  }
}

function stepOfSafe(progress, cls, week, step) {
  const map =
    progress && progress.progress && typeof progress.progress === "object" && !progress.beginner && !progress.intermediate
      ? progress.progress
      : progress || {};
  const node = map && map[cls] && map[cls][`w${week}`] && map[cls][`w${week}`][`s${step}`];
  return node && typeof node === "object" ? node : null;
}

/**
 * 💡 마이페이지 최상단 — 4칸 불빛 순서 공부 길
 *  ① 웹진·교재 공부 → ② 말문 월드 3D 게임 시험 → ③ 오답·30초 복습 → ④ 목요일 Zoom 게임 시험
 *
 * 불빛 규칙
 *  · 지금 해야 할 칸(active)  : 반짝이는 황금빛 불이 켜짐 + "👉 다음 할 일!"
 *  · 이미 끝낸 칸(done)       : 회색으로 불이 꺼짐 — "완료 · 소등"
 *  · 아직 잠긴 칸(locked)     : 흐린 잠금 — "앞의 불빛을 먼저 켜세요"
 *
 * ③ 강제 오답 잠금
 *  · ② 시험에서 틀린 문제(wrong_count)가 있거나 이번 주 오답이 남아 있으면
 *    ③ 칸에 "오답 N개 해결 필수!" 가 뜨고, 오답노트에서 실제로 다시 풀기 전에는 ③ 완료 불을 켤 수 없다.
 */
export default function ClassroomLightPathCard() {
  const { user, isAuthenticated } = useAuth();
  const { t, lang } = useI18n();
  const locale = getLocale(lang);
  const uid = user?.id || "";

  const [state, setState] = useState({
    loading: true,
    sid: "",
    progress: null,
    stamps: [],
    completedSlugs: new Set(),
    evidence: null,
    localWrong: { total: 0, unreviewed: 0, reviewed: 0 },
  });
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const aliveRef = useRef(true);

  const load = useCallback(async () => {
    if (!uid) {
      setState({ loading: false, sid: "", progress: null, stamps: [], completedSlugs: new Set(), evidence: null, localWrong: { total: 0, unreviewed: 0, reviewed: 0 } });
      return;
    }
    try {
      const res = await loadMyClassroom(uid);
      if (!aliveRef.current) return;
      const clsId = (res.progress && res.progress.class_id) || "";
      const week = clsId ? getActiveWeek(res.progress, clsId) : 0;
      const evidence = clsId && week ? readClassroomReviewEvidence(clsId, week) : null;
      const localWrong = clsId && week ? readLocalWrongStats(res.progress, clsId, week) : { total: 0, unreviewed: 0, reviewed: 0 };
      setState({ loading: false, ...res, evidence, localWrong });
    } catch (e) {
      if (!aliveRef.current) return;
      setState((prev) => ({ ...prev, loading: false }));
    }
  }, [uid]);

  useEffect(() => {
    aliveRef.current = true;
    load();
    const onFocus = () => load();
    const onPageShow = (ev) => {
      if (ev && ev.persisted) load();
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      aliveRef.current = false;
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [load]);

  if (!isAuthenticated || !uid) return null;

  const progress = state.progress;
  const classId = progress?.class_id || "";
  const cls = getClassDef(classId);

  const pickClass = async (id) => {
    if (busy) return;
    setBusy(`pick-${id}`);
    setNotice("");
    try {
      const saved = await chooseClassroomClass(uid, id);
      setState((prev) => ({ ...prev, progress: { ...(prev.progress || {}), ...saved, class_id: id } }));
      await load();
    } catch (e) {
      setNotice("⚠️");
    } finally {
      setBusy("");
    }
  };

  const switchClass = () => {
    const other = classId === "intermediate" ? "beginner" : "intermediate";
    pickClass(other);
  };

  const activeWeek = cls ? getActiveWeek(progress, cls.id) : 1;

  const completeStep = async (step, extra = {}) => {
    if (!cls || busy) return;
    const week = activeWeek;
    setBusy(`step-${step}`);
    setNotice("");
    try {
      const patch = await markClassroomStep({ uid, cls: cls.id, week, step, extra });
      setState((prev) => {
        const baseDoc = { ...(prev.progress || {}) };
        const map = { ...(baseDoc.progress && typeof baseDoc.progress === "object" ? baseDoc.progress : {}) };
        const clsNode = { ...(map[cls.id] || {}) };
        const wkKey = `w${week}`;
        clsNode[wkKey] = { ...(clsNode[wkKey] || {}), [`s${step}`]: patch.node };
        map[cls.id] = clsNode;
        return { ...prev, progress: { ...baseDoc, class_id: cls.id, last_active_at: patch.node.at, progress: map } };
      });
    } catch (e) {
      setNotice("⚠️");
    } finally {
      setBusy("");
    }
  };

  /* ── 불러오는 중 (반 선택 화면이 깜빡이지 않게) ── */
  if (state.loading && !progress) {
    return (
      <section
        data-testid="classroom-light-path"
        data-loaded="0"
        className="mt-6 overflow-hidden rounded-3xl border-2 border-amber-200 bg-gradient-to-br from-amber-50 via-white to-indigo-50 p-5 shadow-sm md:p-7"
      >
        <div className="h-5 w-52 animate-pulse rounded bg-amber-100" />
        <div className="mt-2 h-3 w-72 max-w-full animate-pulse rounded bg-slate-100" />
        <div className="mt-4 grid gap-3 md:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-100" />
          ))}
        </div>
      </section>
    );
  }

  /* ── 반 선택 전 ── */
  if (!cls) {
    return (
      <section
        data-testid="classroom-light-path"
        data-loaded="1"
        className="mt-6 overflow-hidden rounded-3xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 via-white to-indigo-50 p-5 shadow-md md:p-7"
      >
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-black tracking-tight text-slate-900 md:text-xl">{t("p11.classroom.cardTitle")}</h2>
          <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-black text-white">🎓 2027</span>
        </div>
        <p className="mt-1 break-keep text-sm font-semibold text-slate-600">{t("p11.classroom.pickSub")}</p>
        <h3 className="mt-4 text-base font-extrabold text-slate-800">{t("p11.classroom.pickTitle")}</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {CLASSROOM_CLASSES.map((c) => (
            <button
              key={c.id}
              type="button"
              data-testid={`classroom-pick-${c.id}`}
              onClick={() => pickClass(c.id)}
              disabled={!!busy}
              className="group flex items-center justify-between gap-3 rounded-2xl border-2 border-slate-200 bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-amber-400 hover:shadow-lg disabled:opacity-60"
            >
              <span className="flex items-center gap-3">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-2xl">{c.emoji}</span>
                <span>
                  <span className="block text-base font-black text-slate-900">{t(c.nameKey)}</span>
                  <span className="mt-0.5 block text-xs font-bold text-slate-500">{t(c.subKey)}</span>
                </span>
              </span>
              <span className="shrink-0 rounded-xl bg-amber-500 px-3 py-2 text-xs font-black text-white group-hover:bg-amber-600">
                {t("p11.classroom.chooseClass")} →
              </span>
            </button>
          ))}
        </div>
        {state.loading ? <p className="mt-3 text-xs font-semibold text-slate-400">…</p> : null}
      </section>
    );
  }

  /* ── 반 선택 후: 이번 주 4칸 불빛 ── */
  const weekDef = getWeekDef(cls.id, activeWeek) || cls.weeks[0];
  const steps = getWeekSteps(progress, cls.id, activeWeek);
  const activeStep = getActiveStep(progress, cls.id, activeWeek);
  const doneSteps = countDoneSteps(progress, cls.id, activeWeek);
  const weekDone = isWeekComplete(progress, cls.id, activeWeek);
  const allDone = weekDone && activeWeek === CLASSROOM_WEEK_COUNT;
  const stamps = sortStampsDesc(state.stamps || []);
  const myStamps = stamps.filter((s) => s.cls === cls.id);
  const malmunUrl = buildMalmunWorldUrl({ sid: state.sid, cls: cls.id, week: activeWeek, theme: weekDef.theme });
  const themeLink = getThemeLink(weekDef.theme);

  /* ③ 강제 오답 잠금 계산 */
  const step2Node = steps.find((x) => x.step === 2)?.data || null;
  const latestStamp = latestStampFor(stamps, cls.id, activeWeek);
  const stampWrong = step2Node && step2Node.done ? Number(step2Node.wrong_count ?? latestStamp?.wrong_count ?? 0) : 0;
  const localWrong = state.localWrong || { total: 0, unreviewed: 0, reviewed: 0 };
  const reviewedCount = Math.max(Number(state.evidence?.reviewed || 0), Number(localWrong.reviewed || 0));
  const gate = computeWrongAnswerGate({ stampWrong, localWrong: localWrong.unreviewed, reviewed: reviewedCount });

  const handleGoWorld = () => {
    saveClassroomBridgeContext({ sid: state.sid, cls: cls.id, week: activeWeek, theme: weekDef.theme });
  };

  const goReviewUrl = `/wrong-notebook?from=classroom&cls=${cls.id}&week=${activeWeek}&need=${gate.need}`;

  const completeStep3 = async () => {
    if (!gate.resolved) return;
    await completeStep(3, {
      auto: gate.need > 0 ? "wrong_notebook_verified" : "manual",
      wrong_count: gate.need,
      reviewed: reviewedCount,
    });
  };

  return (
    <section
      data-testid="classroom-light-path"
      data-loaded="1"
      data-class={cls.id}
      data-week={activeWeek}
      data-active-step={activeStep}
      className="mt-6 overflow-hidden rounded-3xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 via-white to-indigo-50 p-5 shadow-md md:p-7"
    >
      <style>{`
        @keyframes kcfLightGlow {
          0%, 100% { box-shadow: 0 0 0 0 rgba(251, 191, 36, .65), 0 10px 24px -8px rgba(245, 158, 11, .65); }
          50% { box-shadow: 0 0 0 12px rgba(251, 191, 36, .10), 0 16px 32px -8px rgba(245, 158, 11, .9); }
        }
        .kcf-light-active { animation: kcfLightGlow 1.5s ease-in-out infinite; }
        @keyframes kcfBulbBlink { 0%, 100% { transform: rotate(-8deg) scale(1); } 50% { transform: rotate(8deg) scale(1.12); } }
        .kcf-bulb-active { animation: kcfBulbBlink 1.1s ease-in-out infinite; display: inline-block; }
      `}</style>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-black tracking-tight text-slate-900 md:text-xl">{t("p11.classroom.cardTitle")}</h2>
            <span
              data-testid="classroom-class-badge"
              className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-black text-white"
            >
              {cls.emoji} {t(cls.nameKey)} · {t("p11.classroom.weekN", { n: activeWeek })}
            </span>
          </div>
          <p className="mt-1 break-keep text-sm font-semibold text-slate-600">{t("p11.classroom.cardSubtitle")}</p>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-bold text-slate-500">
            <span>💡 {t("p11.classroom.activeLegend")}</span>
            <span>⚪ {t("p11.classroom.doneOffLabel")}</span>
            <span>🔒 {t("p11.classroom.lockedLabel")}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="classroom-switch-class"
            onClick={switchClass}
            disabled={!!busy}
            className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-500 transition hover:border-amber-300 hover:text-amber-700 disabled:opacity-50"
          >
            🔄 {t("p11.classroom.switchClass")}
          </button>
          <Link
            to="/classroom"
            data-testid="classroom-open-page"
            className="rounded-full border border-amber-300 bg-white px-3 py-1.5 text-xs font-black text-amber-700 transition hover:bg-amber-50"
          >
            {t("p11.classroom.openClassroom")} →
          </Link>
        </div>
      </div>

      {/* 이번 주 교재 + 불빛 진행 */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-white/80 px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-extrabold text-slate-800">
          <span className="text-xl">{weekDef.emoji}</span>
          <span>
            {t("p11.classroom.weekN", { n: activeWeek })} · {t(themeKeyOf(weekDef.theme))} · {t(weekDef.bookKey)}
          </span>
        </div>
        <div className="flex items-center gap-1.5" data-testid="classroom-week-dots" aria-label={`${doneSteps}/4`}>
          {steps.map((s) => (
            <span
              key={s.step}
              className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-black ${
                s.done ? "bg-slate-400 text-white" : s.step === activeStep ? "bg-amber-400 text-white" : "bg-slate-200 text-slate-400"
              }`}
            >
              {s.done ? "✓" : s.step}
            </span>
          ))}
          <span className="ml-1 text-xs font-black text-slate-500">{doneSteps}/4</span>
        </div>
      </div>

      {/* 4칸 불빛 */}
      <ol className="mt-4 grid gap-3 md:grid-cols-4">
        {CLASSROOM_STEP_KEYS.map((meta) => {
          const cur = steps.find((x) => x.step === meta.step);
          const done = !!cur?.done;
          const isActive = !done && meta.step === activeStep;
          const locked = !done && !isActive;
          const stepData = cur?.data || {};
          const step3Locked = meta.step === 3 && isActive && !gate.resolved;
          return (
            <li
              key={meta.step}
              data-testid={`classroom-step-${meta.step}`}
              data-state={done ? "done" : isActive ? "active" : "locked"}
              data-light={done ? "off" : isActive ? "on" : "locked"}
              className={`relative flex flex-col rounded-2xl border-2 p-4 transition ${
                done
                  ? "border-slate-300 bg-slate-100 text-slate-500"
                  : isActive
                    ? "kcf-light-active border-amber-400 bg-amber-50 bg-gradient-to-b from-amber-50 to-yellow-50"
                    : "border-slate-200 bg-slate-50 opacity-60 grayscale"
              }`}
            >
              {isActive ? (
                <span className="absolute -top-3 left-3 rounded-full bg-amber-500 px-2.5 py-0.5 text-[11px] font-black text-white shadow">
                  👉 {t("p11.classroom.nextTodo")}
                </span>
              ) : null}
              <div className="flex items-center justify-between">
                <span className={`flex items-center gap-1.5 text-xs font-black ${done ? "text-slate-400" : "text-slate-500"}`}>
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-black ${
                      done ? "bg-slate-400 text-white" : isActive ? "bg-amber-400 text-white" : "bg-slate-300 text-white"
                    }`}
                  >
                    {meta.step}
                  </span>
                  {t("p11.classroom.weekN", { n: activeWeek })}
                </span>
                <span className={`text-2xl ${isActive ? "kcf-bulb-active" : ""} ${done ? "opacity-40 grayscale" : ""}`} aria-hidden="true">
                  {done ? "💡" : isActive ? "💡" : "🔒"}
                </span>
              </div>
              <div className="mt-2 flex items-start gap-1.5">
                <span className="text-xl leading-none">{meta.emoji}</span>
                <div>
                  <h3 className={`text-sm font-black leading-snug ${done ? "text-slate-500" : "text-slate-900"}`}>{t(meta.titleKey)}</h3>
                  <p className={`mt-0.5 break-keep text-[11.5px] font-semibold leading-snug ${done ? "text-slate-400" : "text-slate-500"}`}>{t(meta.descKey)}</p>
                </div>
              </div>

              {/* 상태/점수 */}
              {done ? (
                <p className="mt-2 text-[11px] font-black text-slate-500" data-testid={`classroom-step-${meta.step}-done-info`}>
                  ⚪ {t("p11.classroom.doneOffLabel")}
                  {stepData.at ? ` · ${fmtDate(stepData.at, locale)}` : ""}
                  {meta.step === 2 && stepData.score != null
                    ? ` · ${t("p11.classroom.scoreLine", { score: stepData.score, wrong: stepData.wrong_count ?? 0 })}`
                    : ""}
                </p>
              ) : locked ? (
                <p className="mt-2 text-[11px] font-bold text-slate-400">🔒 {t("p11.classroom.lockedLabel")}</p>
              ) : null}

              {/* 행동 버튼 — 지금 켜야 할 불빛에만 보인다 */}
              {isActive ? (
                <div className="mt-3 flex flex-col gap-1.5" data-testid={`classroom-step-${meta.step}-actions`}>
                  {meta.step === 1 ? (
                    <>
                      <Link
                        to={textbookReadUrl(weekDef.bookSlug)}
                        data-testid="classroom-step-1-open-book"
                        className="rounded-xl bg-white px-3 py-2 text-center text-xs font-black text-amber-700 ring-1 ring-amber-300 transition hover:bg-amber-100"
                      >
                        {t("p11.classroom.goStudy")}
                      </Link>
                      <button
                        type="button"
                        data-testid="classroom-step-1-done"
                        onClick={() => completeStep(1, { auto: "manual" })}
                        disabled={busy === "step-1"}
                        className="rounded-xl bg-amber-500 px-3 py-2.5 text-xs font-black text-white shadow transition hover:bg-amber-600 disabled:opacity-60"
                      >
                        {t("p11.classroom.doneStudy")}
                      </button>
                    </>
                  ) : null}

                  {meta.step === 2 ? (
                    <>
                      <a
                        href={malmunUrl}
                        onClick={handleGoWorld}
                        data-testid="classroom-step-2-link"
                        className="rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-3 py-2.5 text-center text-xs font-black text-white shadow-md transition hover:brightness-105"
                      >
                        {t("p11.classroom.goWorld")}
                      </a>
                      <p className="text-center text-[10.5px] font-bold text-amber-700/80">
                        {weekDef.emoji} {t(themeKeyOf(weekDef.theme))} · {t(cls.nameKey)}
                      </p>
                      {themeLink ? (
                        <Link
                          to={textbookReadUrl(themeLink.bookSlug)}
                          data-testid="classroom-step-2-theme-book"
                          className="rounded-xl bg-white px-3 py-2 text-center text-[11px] font-black text-amber-700 ring-1 ring-amber-300 transition hover:bg-amber-100"
                        >
                          {t("p11.classroom.goThemeBook", { theme: t(themeKeyOf(weekDef.theme)) })}
                        </Link>
                      ) : null}
                    </>
                  ) : null}

                  {meta.step === 3 ? (
                    <>
                      {gate.need > 0 ? (
                        <div
                          data-testid="classroom-step-3-lock"
                          data-resolved={gate.resolved ? "1" : "0"}
                          className={`rounded-xl border-2 px-3 py-2 ${
                            gate.resolved
                              ? "border-slate-200 bg-slate-50"
                              : "border-rose-300 bg-rose-50"
                          }`}
                        >
                          <p className={`text-xs font-black ${gate.resolved ? "text-slate-500" : "text-rose-700"}`}>
                            {gate.resolved ? "✓" : "🔒"} {t("p11.classroom.wrongForceLock", { n: gate.need })}
                          </p>
                          <p className="mt-0.5 break-keep text-[10.5px] font-bold text-slate-500">
                            {gate.resolved
                              ? t("p11.classroom.wrongReviewed", { done: gate.need, need: gate.need })
                              : t("p11.classroom.wrongForceSub", { n: gate.need })}
                          </p>
                          {!gate.resolved ? (
                            <p className="mt-1 text-[10.5px] font-black text-rose-600">
                              {t("p11.classroom.wrongReviewed", { done: Math.min(gate.reviewed, gate.need), need: gate.need })}
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                      <Link
                        to={goReviewUrl}
                        data-testid="classroom-step-3-link"
                        className={`rounded-xl px-3 py-2 text-center text-xs font-black transition ${
                          step3Locked
                            ? "bg-rose-500 text-white shadow hover:bg-rose-600"
                            : "bg-white text-amber-700 ring-1 ring-amber-300 hover:bg-amber-100"
                        }`}
                      >
                        {gate.need > 0 && !gate.resolved
                          ? t("p11.classroom.goReviewNeed", { n: gate.need })
                          : t("p11.classroom.goReview")}
                      </Link>
                      <button
                        type="button"
                        data-testid="classroom-step-3-done"
                        data-gate={gate.resolved ? "open" : "locked"}
                        onClick={completeStep3}
                        disabled={busy === "step-3" || !gate.resolved}
                        className={`rounded-xl px-3 py-2.5 text-xs font-black shadow transition ${
                          gate.resolved
                            ? "bg-amber-500 text-white hover:bg-amber-600 disabled:opacity-60"
                            : "cursor-not-allowed bg-slate-300 text-slate-500"
                        }`}
                      >
                        {gate.resolved ? t("p11.classroom.doneReview") : t("p11.classroom.wrongLockedBtn")}
                      </button>
                    </>
                  ) : null}

                  {meta.step === 4 ? (
                    <p
                      data-testid="classroom-step-4-wait"
                      className="rounded-xl bg-white px-3 py-2.5 text-center text-[11.5px] font-black text-indigo-700 ring-1 ring-indigo-200"
                    >
                      {t("p11.classroom.zoomWait")}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {done && meta.step === 4 ? (
                <p className="mt-1.5 text-[11px] font-black text-slate-500">{t("p11.classroom.zoomDone")}</p>
              ) : null}
            </li>
          );
        })}
      </ol>

      {/* 이번 주 완료 메시지 */}
      {weekDone ? (
        <div
          data-testid="classroom-week-done"
          className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-black text-amber-900"
        >
          {allDone ? `🎉 ${t("p11.classroom.allDoneMsg")}` : `🎉 ${t("p11.classroom.weekDoneMsg")}`}
          {!allDone ? (
            <span className="ml-2 font-bold text-amber-800">
              → {t("p11.classroom.weekN", { n: activeWeek + 1 })}
            </span>
          ) : null}
        </div>
      ) : null}

      {/* 내 스탬프 기록 */}
      <div className="mt-5 rounded-2xl border border-slate-200 bg-white/80 p-4" data-testid="classroom-stamp-history">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-black text-slate-800">{t("p11.classroom.stampTitle")}</h3>
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-black text-amber-800">
            {t("p11.classroom.stampsN", { n: myStamps.length })}
          </span>
        </div>
        {myStamps.length === 0 ? (
          <p className="mt-2 break-keep text-xs font-semibold text-slate-500">{t("p11.classroom.stampEmpty")}</p>
        ) : (
          <ul className="mt-2 flex flex-wrap gap-2">
            {myStamps.slice(0, 12).map((s, idx) => (
              <li
                key={s.id || idx}
                data-testid="classroom-stamp-item"
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-900"
              >
                <span>🎟️</span>
                <span>
                  {t("p11.classroom.weekN", { n: s.week })} · {themeEmojiOf(s.theme)} {t(themeKeyOf(s.theme))}
                </span>
                <span className="rounded-full bg-white px-1.5 py-0.5 font-black text-amber-800">
                  {t("p11.classroom.scoreLine", { score: s.score, wrong: s.wrong_count })}
                </span>
                <span className="text-amber-700/70">{fmtDate(s.completed_at, locale)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {notice ? <p className="mt-2 text-xs font-bold text-rose-600">{notice}</p> : null}
    </section>
  );
}
