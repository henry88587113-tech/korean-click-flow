import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import {
  buildMalmunWorldUrl,
  countUnreviewedWrongItems,
  getClassDef,
  getWeekDef,
  readShadowPractice,
  readVerbStats,
  saveClassroomBridgeContext,
  textbookReadUrl,
} from "@/lib/classroom";
import { MALMUN_WORLD_VERBS_URL } from "@/lib/sentenceGuide";
import { loadMyClassroom } from "@/lib/classroomService";
import { loadWrongNotebook } from "@/lib/wrongAnswerNotebook";
import { getReviewCard } from "@/lib/fsrsReview";
import { formatStudySeconds } from "@/lib/textbookStudyFormat";
import { computeUnifiedStudy, PLACE_THEMES, SHADOW_GOAL_ATTEMPTS } from "@/lib/unifiedStudy";

const PLACE_META = {
  cafe: { emoji: "☕", labelKey: "p13.unifiedStudy.placeCafe" },
  conv: { emoji: "🏪", labelKey: "p13.unifiedStudy.placeConv" },
  hospital: { emoji: "🏥", labelKey: "p13.unifiedStudy.placeHospital" },
  subway: { emoji: "🚇", labelKey: "p13.unifiedStudy.placeSubway" },
};

const COACH_STYLE = {
  webzine: { box: "border-amber-300 bg-amber-50 text-amber-900", btn: "bg-amber-500 hover:bg-amber-600" },
  wrong: { box: "border-rose-300 bg-rose-50 text-rose-900", btn: "bg-rose-500 hover:bg-rose-600" },
  world: { box: "border-indigo-300 bg-indigo-50 text-indigo-900", btn: "bg-indigo-500 hover:bg-indigo-600" },
  shadow: { box: "border-sky-300 bg-sky-50 text-sky-900", btn: "bg-sky-500 hover:bg-sky-600" },
  complete: { box: "border-emerald-300 bg-emerald-50 text-emerald-900", btn: "" },
};

const COACH_MSG_KEY = {
  webzine: "p13.unifiedStudy.coachWebzine",
  wrong: "p13.unifiedStudy.coachWrong",
  world: "p13.unifiedStudy.coachWorld",
  shadow: "p13.unifiedStudy.coachShadow",
  complete: "p13.unifiedStudy.coachComplete",
};

const COACH_CTA_KEY = {
  webzine: "p13.unifiedStudy.ctaStudy",
  wrong: "p13.unifiedStudy.ctaReview",
  world: "p13.unifiedStudy.ctaWorld",
  shadow: "p13.unifiedStudy.ctaShadow",
};

function readLocalWrongCount() {
  try {
    const items = loadWrongNotebook();
    if (!items.length) return 0;
    return countUnreviewedWrongItems(items, getReviewCard);
  } catch {
    return 0;
  }
}

/**
 * 📚 통합 공부 현황 카드 — 마이페이지(#/my-learning) 맨 위
 *  · 말문클릭(일반 사이트 공부): 웹진·교재 완료 · 복습할 오답 · 학습 세션 · 공부 시간
 *  · 말문 월드(3D 시험·말하기): 4개 장소 스탬프 · 평균 정답률 · 최고 점수 · 0.75x 따라 말하기
 *  · 부족한 항목이 있으면 다정한 코칭 배너 + 바로 가기 버튼을 보여 준다.
 */
export default function UnifiedStudyCard({ stats = null, allSessions = [], listenSessions = [], statsLoading = false }) {
  const { user, isAuthenticated } = useAuth();
  const { t } = useI18n();
  const uid = isAuthenticated ? user?.id || "" : "";
  const aliveRef = useRef(true);

  const [state, setState] = useState({
    loading: true,
    sid: "",
    progress: null,
    stamps: [],
    completedSlugs: new Set(),
    textbookStats: { booksStarted: 0, booksCompleted: 0, totalActiveSeconds: 0 },
    localWrong: 0,
    shadowLocal: { shadowAttempts: 0, shadowPassed: 0, lastShadowAt: "" },
    verbLocal: null,
  });

  const load = useCallback(async () => {
    const localWrong = readLocalWrongCount();
    const shadowLocal = readShadowPractice();
    const verbLocal = readVerbStats();
    if (!uid) {
      setState((prev) => ({ ...prev, loading: false, localWrong, shadowLocal, verbLocal }));
      return;
    }
    try {
      const res = await loadMyClassroom(uid);
      if (!aliveRef.current) return;
      setState({
        loading: false,
        sid: res?.sid || "",
        progress: res?.progress || null,
        stamps: res?.stamps || [],
        completedSlugs: res?.completedSlugs || new Set(),
        textbookStats: res?.textbookStats || { booksStarted: 0, booksCompleted: 0, totalActiveSeconds: 0 },
        localWrong,
        shadowLocal,
        verbLocal,
      });
    } catch {
      if (!aliveRef.current) return;
      setState((prev) => ({ ...prev, loading: false, localWrong, shadowLocal, verbLocal }));
    }
  }, [uid]);

  useEffect(() => {
    aliveRef.current = true;
    load();
    const refreshLocal = () => {
      setState((prev) => ({
        ...prev,
        localWrong: readLocalWrongCount(),
        shadowLocal: readShadowPractice(),
        verbLocal: readVerbStats(),
      }));
    };
    const onFocus = () => load();
    const onPageShow = (ev) => {
      if (ev && ev.persisted) load();
    };
    const onStorage = () => load();
    window.addEventListener("focus", onFocus);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("storage", onStorage);
    window.addEventListener("kcf-wrong-notebook-changed", refreshLocal);
    window.addEventListener("kcf-shadow-practice-changed", refreshLocal);
    return () => {
      aliveRef.current = false;
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("kcf-wrong-notebook-changed", refreshLocal);
      window.removeEventListener("kcf-shadow-practice-changed", refreshLocal);
    };
  }, [load]);

  const sessionsCount = (allSessions?.length || 0) + (listenSessions?.length || 0);
  const listenSeconds = useMemo(
    () => (listenSessions || []).reduce((sum, s) => sum + (Number(s?.listened_seconds) || 0), 0),
    [listenSessions]
  );
  const studySeconds =
    (Number(stats?.totalActiveSeconds) || 0) +
    listenSeconds +
    (Number(state.textbookStats?.totalActiveSeconds) || 0);
  const completedBooks = Math.max(
    Number(state.textbookStats?.booksCompleted) || 0,
    state.completedSlugs?.size || 0
  );

  const summary = useMemo(
    () =>
      computeUnifiedStudy({
        progress: state.progress,
        stamps: state.stamps,
        completedBooks,
        wrongRemaining: state.localWrong,
        sessions: sessionsCount,
        studySeconds,
        shadowLocal: state.shadowLocal,
        verbLocal: state.verbLocal,
      }),
    [state.progress, state.stamps, state.localWrong, state.shadowLocal, state.verbLocal, completedBooks, sessionsCount, studySeconds]
  );

  if (!isAuthenticated || !uid) return null;

  const loaded = !state.loading && !statsLoading;

  /* ── 불러오는 중 스켈레톤 ── */
  if (state.loading && !state.progress && !state.stamps.length) {
    return (
      <section
        data-testid="unified-study-card"
        data-loaded="0"
        className="overflow-hidden rounded-3xl border-2 border-sky-300 bg-gradient-to-br from-sky-50 via-white to-amber-50 p-5 shadow-md md:p-7"
      >
        <div className="h-5 w-48 animate-pulse rounded bg-sky-100" />
        <div className="mt-2 h-3 w-72 max-w-full animate-pulse rounded bg-slate-100" />
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <div className="h-40 animate-pulse rounded-2xl bg-slate-100" />
          <div className="h-40 animate-pulse rounded-2xl bg-slate-100" />
        </div>
        <p className="mt-3 text-xs font-semibold text-slate-500">{t("p13.unifiedStudy.loading")}</p>
      </section>
    );
  }

  const cls = summary.classId ? getClassDef(summary.classId) : null;
  const weekDef = cls ? getWeekDef(cls.id, summary.activeWeek) : null;
  const bridgeCtx = {
    sid: state.sid,
    cls: summary.classId || "beginner",
    week: summary.activeWeek || 1,
    theme: (weekDef && weekDef.theme) || "cafe",
  };
  const malmunUrl = buildMalmunWorldUrl(bridgeCtx);
  const coachKind = summary.coachKind;
  const coachVars = coachKind === "wrong" || coachKind === "world" ? { n: summary.coachValue } : undefined;
  const coachText = t(COACH_MSG_KEY[coachKind] || COACH_MSG_KEY.complete, coachVars);
  const coachStyle = COACH_STYLE[coachKind] || COACH_STYLE.complete;
  const coachCtaLabel = COACH_CTA_KEY[coachKind] ? t(COACH_CTA_KEY[coachKind]) : "";
  const goWorld = () => saveClassroomBridgeContext(bridgeCtx);

  const placesDoneSet = new Set(summary.world.placesDone);

  return (
    <section
      data-testid="unified-study-card"
      data-loaded={loaded ? "1" : "0"}
      data-coach={coachKind}
      data-caught-up={summary.caughtUp ? "1" : "0"}
      className="overflow-hidden rounded-3xl border-2 border-sky-300 bg-gradient-to-br from-sky-50 via-white to-amber-50 p-5 shadow-md md:p-7"
    >
      <style>{`
        @keyframes kcfCoachGlow {
          0%, 100% { box-shadow: 0 0 0 0 rgba(251, 191, 36, .55), 0 8px 18px -6px rgba(245, 158, 11, .55); }
          50% { box-shadow: 0 0 0 10px rgba(251, 191, 36, .10), 0 12px 24px -6px rgba(245, 158, 11, .8); }
        }
        .kcf-coach-glow { animation: kcfCoachGlow 1.6s ease-in-out infinite; }
      `}</style>

      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-black tracking-tight text-slate-900 md:text-xl">{t("p13.unifiedStudy.title")}</h2>
            <span className="inline-flex max-w-full items-center rounded-full bg-sky-500 px-2.5 py-0.5 text-[11px] font-black text-white">
              {t("p13.unifiedStudy.badge")}
            </span>
          </div>
          <p className="mt-1 break-keep text-sm font-semibold text-slate-600">{t("p13.unifiedStudy.subtitle")}</p>
        </div>
        <span
          data-testid="unified-coach-status"
          className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-black ${
            summary.caughtUp ? "bg-emerald-100 text-emerald-700 ring-1 ring-emerald-300" : "bg-amber-100 text-amber-800 ring-1 ring-amber-300"
          }`}
        >
          {summary.caughtUp ? `🎉 ${t("p13.unifiedStudy.placeDone")}` : `💪 ${t("p13.unifiedStudy.placeTodo")}`}
        </span>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {/* ── 말문클릭 (일반 사이트 공부) ── */}
        <div data-testid="unified-malmun" className="min-w-0 rounded-2xl border-2 border-amber-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-xl" aria-hidden="true">💬</span>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-slate-900 md:text-base">{t("p13.unifiedStudy.malmunTitle")}</h3>
              <p className="text-[11px] font-bold text-slate-500">{t("p13.unifiedStudy.malmunSub")}</p>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="min-w-0 rounded-xl border border-amber-100 bg-amber-50/70 px-2.5 py-2">
              <p className="break-keep text-[10.5px] font-bold leading-tight text-amber-800/80">{t("p13.unifiedStudy.statBooks")}</p>
              <p data-testid="unified-malmun-books" className="mt-0.5 text-base font-black text-slate-900">
                {t("p13.unifiedStudy.statBooksValue", { n: summary.malmun.completedBooks })}
              </p>
            </div>
            <div className="min-w-0 rounded-xl border border-rose-100 bg-rose-50/70 px-2.5 py-2">
              <p className="break-keep text-[10.5px] font-bold leading-tight text-rose-800/80">{t("p13.unifiedStudy.statWrong")}</p>
              <p data-testid="unified-malmun-wrong" className="mt-0.5 text-base font-black text-slate-900">
                {t("p13.unifiedStudy.statWrongValue", { n: summary.malmun.wrongRemaining })}
              </p>
            </div>
            <div className="min-w-0 rounded-xl border border-sky-100 bg-sky-50/70 px-2.5 py-2">
              <p className="break-keep text-[10.5px] font-bold leading-tight text-sky-800/80">{t("p13.unifiedStudy.statSessions")}</p>
              <p data-testid="unified-malmun-sessions" className="mt-0.5 text-base font-black text-slate-900">
                {t("p13.unifiedStudy.statSessionsValue", { n: summary.malmun.sessions })}
              </p>
            </div>
            <div className="min-w-0 rounded-xl border border-emerald-100 bg-emerald-50/70 px-2.5 py-2">
              <p className="break-keep text-[10.5px] font-bold leading-tight text-emerald-800/80">{t("p13.unifiedStudy.statTime")}</p>
              <p data-testid="unified-malmun-time" className="mt-0.5 text-base font-black text-slate-900">
                {formatStudySeconds(summary.malmun.studySeconds, t)}
              </p>
            </div>
          </div>
          {/* 🧩 문장 연결 웹진 1클릭 진입 */}
          <Link
            to="/sentence-guide"
            data-testid="unified-sentence-guide-link"
            className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border-2 border-amber-300 bg-amber-50 px-3 py-2 text-center text-xs font-black text-amber-900 shadow-sm transition hover:bg-amber-100"
          >
            🧩 {t("p14.sentenceGuide.navLabel")} →
          </Link>
        </div>

        {/* ── 말문 월드 (3D 시험 · 말하기) ── */}
        <div data-testid="unified-world" className="min-w-0 rounded-2xl border-2 border-indigo-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-100 text-xl" aria-hidden="true">🌍</span>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-slate-900 md:text-base">{t("p13.unifiedStudy.worldTitle")}</h3>
              <p className="text-[11px] font-bold text-slate-500">{t("p13.unifiedStudy.worldSub")}</p>
            </div>
          </div>

          {/* 4개 장소: 카페 · 편의점 · 병원 · 지하철 */}
          <div data-testid="unified-world-places" className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {PLACE_THEMES.map((id) => {
              const meta = PLACE_META[id];
              const done = placesDoneSet.has(id);
              return (
                <div
                  key={id}
                  data-testid={`unified-place-${id}`}
                  data-done={done ? "1" : "0"}
                  className={`min-w-0 rounded-xl border px-1.5 py-1.5 text-center ${
                    done
                      ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                      : "border-slate-200 bg-slate-50 text-slate-500"
                  }`}
                >
                  <div className="text-lg leading-none" aria-hidden="true">{meta.emoji}</div>
                  <div className="mt-1 break-keep text-[10.5px] font-black leading-tight">{t(meta.labelKey)}</div>
                  <div className={`mt-0.5 text-[10px] font-black ${done ? "text-emerald-700" : "text-slate-400"}`}>
                    {done ? `✓ ${t("p13.unifiedStudy.placeDone")}` : t("p13.unifiedStudy.placeTodo")}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="min-w-0 rounded-xl border border-indigo-100 bg-indigo-50/70 px-2.5 py-2">
              <p className="break-keep text-[10.5px] font-bold leading-tight text-indigo-800/80">{t("p13.unifiedStudy.statPlaces")}</p>
              <p data-testid="unified-world-places-count" className="mt-0.5 text-base font-black text-slate-900">
                {t("p13.unifiedStudy.statPlacesValue", { n: summary.world.placesDoneCount })}
              </p>
            </div>
            <div className="min-w-0 rounded-xl border border-indigo-100 bg-indigo-50/70 px-2.5 py-2">
              <p className="break-keep text-[10.5px] font-bold leading-tight text-indigo-800/80">{t("p13.unifiedStudy.statStamps")}</p>
              <p data-testid="unified-world-stamps" className="mt-0.5 text-base font-black text-slate-900">
                {t("p13.unifiedStudy.statStampsValue", { n: summary.world.totalStamps })}
              </p>
            </div>
            <div className="min-w-0 rounded-xl border border-indigo-100 bg-indigo-50/70 px-2.5 py-2">
              <p className="break-keep text-[10.5px] font-bold leading-tight text-indigo-800/80">{t("p13.unifiedStudy.statAvg")}</p>
              <p data-testid="unified-world-avg" className="mt-0.5 text-base font-black text-slate-900">
                {t("p13.unifiedStudy.statAvgValue", { n: summary.world.avgAccuracy })}
              </p>
            </div>
            <div className="min-w-0 rounded-xl border border-indigo-100 bg-indigo-50/70 px-2.5 py-2">
              <p className="break-keep text-[10.5px] font-bold leading-tight text-indigo-800/80">{t("p13.unifiedStudy.statBest")}</p>
              <p data-testid="unified-world-best" className="mt-0.5 text-base font-black text-slate-900">
                {t("p13.unifiedStudy.statBestValue", { n: summary.world.bestScore })}
              </p>
            </div>
          </div>

          {/* 0.75x 따라 말하기 */}
          <div
            data-testid="unified-shadow"
            data-attempts={summary.world.shadowAttempts}
            data-passed={summary.world.shadowPassed}
            className={`mt-2 flex flex-wrap items-center justify-between gap-1.5 rounded-xl border px-2.5 py-2 ${
              summary.world.shadowLow ? "border-sky-200 bg-sky-50" : "border-emerald-200 bg-emerald-50"
            }`}
          >
            <p className="break-keep text-[11px] font-black text-slate-800">{t("p13.unifiedStudy.statShadow")}</p>
            <p className="text-[11.5px] font-black text-slate-900">
              {t("p13.unifiedStudy.statShadowValue", {
                attempts: summary.world.shadowAttempts,
                passed: summary.world.shadowPassed,
              })}
              <span className="ml-1 text-[10.5px] font-bold text-slate-500">
                ({Math.min(summary.world.shadowAttempts, SHADOW_GOAL_ATTEMPTS)}/{SHADOW_GOAL_ATTEMPTS})
              </span>
            </p>
          </div>

          {/* 🏃 일상 동사 60 · 어제·지금·내일 시제 뱃지 (말문 월드 verbStats) */}
          {summary.world.verb.has ? (
            <div
              data-testid="unified-verbs"
              data-has="1"
              data-completed={summary.world.verb.totalCompleted}
              className="mt-2 rounded-xl border border-fuchsia-200 bg-fuchsia-50/70 px-2.5 py-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <p className="break-keep text-[11px] font-black text-slate-800">{t("p13.unifiedStudy.verbTitle")}</p>
                <p className="text-[11.5px] font-black text-slate-900">
                  <span data-testid="unified-verbs-count">
                    {t("p13.unifiedStudy.verbProgress", {
                      done: summary.world.verb.totalCompleted,
                      total: summary.world.verb.totalVerbs,
                    })}
                  </span>
                  <span data-testid="unified-verbs-packs" className="ml-1.5 text-[10.5px] font-bold text-slate-500">
                    · {t("p13.unifiedStudy.verbPacks", {
                      done: summary.world.verb.packsCompleted,
                      total: 10,
                    })}
                  </span>
                </p>
              </div>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {[
                  { key: "past", icon: "⏪", labelKey: "p13.unifiedStudy.verbTensePast" },
                  { key: "present", icon: "▶️", labelKey: "p13.unifiedStudy.verbTensePresent" },
                  { key: "future", icon: "⏩", labelKey: "p13.unifiedStudy.verbTenseFuture" },
                ].map((tn) => {
                  const node = summary.world.verb.byTense[tn.key] || { done: 0, total: 0 };
                  const allDone = node.total > 0 && node.done >= node.total;
                  return (
                    <div
                      key={tn.key}
                      data-testid={`unified-verbs-${tn.key}`}
                      data-done={node.done}
                      data-total={node.total}
                      className={`min-w-0 rounded-lg border px-1.5 py-1 text-center ${
                        allDone
                          ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                          : node.done > 0
                            ? "border-fuchsia-300 bg-white text-fuchsia-900"
                            : "border-slate-200 bg-white/70 text-slate-500"
                      }`}
                    >
                      <div className="break-keep text-[10.5px] font-black leading-tight">
                        {tn.icon} {t(tn.labelKey)}
                      </div>
                      <div className="mt-0.5 text-[10.5px] font-black">
                        {node.total > 0 ? `${node.done}/${node.total}` : node.done}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div
              data-testid="unified-verbs"
              data-has="0"
              className="mt-2 flex flex-wrap items-center justify-between gap-1.5 rounded-xl border border-dashed border-fuchsia-300 bg-fuchsia-50/50 px-2.5 py-2"
            >
              <p data-testid="unified-verbs-empty" className="break-keep text-[11px] font-black text-fuchsia-900">
                {t("p13.unifiedStudy.verbEmpty")}
              </p>
              <a
                href={MALMUN_WORLD_VERBS_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="unified-verbs-cta"
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-fuchsia-500 px-3 py-2 text-[11px] font-black text-white shadow-sm transition hover:bg-fuchsia-600"
              >
                {t("p13.unifiedStudy.verbCta")}
              </a>
            </div>
          )}
        </div>
      </div>

      {/* ── 부족 코칭 배너 ── */}
      <div
        data-testid="unified-coach-banner"
        data-kind={coachKind}
        className={`mt-4 rounded-2xl border-2 px-4 py-3.5 ${coachStyle.box}`}
      >
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <p data-testid="unified-coach-text" className="break-keep text-sm font-black leading-snug md:text-base">
            {coachText}
          </p>
          {coachKind !== "complete" ? (
            coachKind === "webzine" ? (
              <Link
                to={cls && weekDef ? textbookReadUrl(weekDef.bookSlug) : "/classroom"}
                data-testid="unified-coach-cta"
                className={`kcf-coach-glow inline-flex min-h-[44px] w-full shrink-0 items-center justify-center rounded-xl px-4 py-3 text-xs font-black text-white shadow-md transition sm:w-auto ${coachStyle.btn}`}
              >
                {coachCtaLabel}
              </Link>
            ) : coachKind === "wrong" ? (
              <Link
                to="/wrong-notebook"
                data-testid="unified-coach-cta"
                className={`kcf-coach-glow inline-flex min-h-[44px] w-full shrink-0 items-center justify-center rounded-xl px-4 py-3 text-xs font-black text-white shadow-md transition sm:w-auto ${coachStyle.btn}`}
              >
                {coachCtaLabel}
              </Link>
            ) : (
              <a
                href={malmunUrl}
                onClick={goWorld}
                data-testid="unified-coach-cta"
                className={`kcf-coach-glow inline-flex min-h-[44px] w-full shrink-0 items-center justify-center rounded-xl px-4 py-3 text-xs font-black text-white shadow-md transition sm:w-auto ${coachStyle.btn}`}
              >
                {coachCtaLabel}
              </a>
            )
          ) : null}
        </div>
      </div>

      <p className="mt-2.5 break-keep text-[11px] font-bold text-slate-500">🎯 {t("p13.unifiedStudy.goalLine")}</p>
    </section>
  );
}
