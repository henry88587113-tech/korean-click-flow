import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { loadMergedResearch } from "@/lib/kc2027ResearchService";
import {
  CLASS60_DAY_NUMBERS,
  CLASS60_MAX_REVIEW_LEN,
  CLASS60_MILESTONES,
  CLASS60_SKILLS,
  CLASS60_SKILL_BY_ID,
  buildClass60Plan,
  checkedMinutes,
  completedDaysOfWeek,
  curriculumWeekOf,
  formatKstShort,
  isCompleteReview,
  kstDayKey,
  kstWeekKey,
  milestoneStateOf,
  normalizeDoneSteps,
  resolveClass60Level,
  snsConsentOf,
  suggestClass60Day,
  validateHomeworkVideoUrl,
} from "@/lib/class60Flow";
import { loadMyClass60Reviews, saveClass60Review } from "@/lib/class60Service";

const CHECKS_KEY = "kcf_class60_checks_v1";
const LEVELS = ["BEGINNER", "INTERMEDIATE"];

function readLocalChecks(weekKey) {
  try {
    const raw = localStorage.getItem(CHECKS_KEY);
    if (!raw) return {};
    const j = JSON.parse(raw);
    if (!j || j.week !== weekKey || !j.days || typeof j.days !== "object") return {};
    const out = {};
    for (const d of ["1", "2", "3"]) {
      const arr = normalizeDoneSteps(j.days[d]).filter((n) => n <= 4);
      if (arr.length) out[d] = arr;
    }
    return out;
  } catch (e) {
    return {};
  }
}

function writeLocalChecks(weekKey, days) {
  try {
    localStorage.setItem(CHECKS_KEY, JSON.stringify({ week: weekKey, days }));
  } catch (e) {
    /* 저장공간 부족 등은 무시 — 화면 진행은 그대로 */
  }
}

/**
 * 🎓 2027 레벨별 주 3회 × 60분 자동 수업 + ⭐ 오늘 한 줄 후기 + 🎬 게임 영상 숙제 링크 — 마이페이지(#/my-learning) 맨 위.
 *
 *  · 레벨 — KC2027-STD-V1 배정/레벨테스트 결과 자동 감지 + 초급/중급 직접 고르기 토글(시험 전 폴백)
 *  · Day 1 / Day 2 / Day 3 — 이번 주(KST 월~일) 완료한 Day 를 보고 오늘 할 Day 를 추천 · 탭해서 바꾸기
 *  · 60분 5단계 — 🗣️10 · 📖10 · 🎮15 · 🌏15 · ✅10 (레벨·Day 에 맞는 실제 라이브 링크)
 *  · 5단계 — 별점(난이도·만족도) + 한 줄 후기 + 익명 연구·홍보 동의(기본 false)
 *           + 🎬 게임 영상 숙제 링크(https 만 · Day 마다 다른 추천 게임) + 익명 영상 활용 동의(기본 false)
 *  · 저장 — kc2027_session_reviews (기존 Firestore 보안 규칙 그대로 · ₩0 · Storage 업로드 0)
 */
export default function Class60Section() {
  const { user, isAuthenticated } = useAuth();
  const { t } = useI18n();
  const uid = isAuthenticated ? user?.id || "" : "";
  const email = user?.email || "";
  const displayName = useMemo(() => {
    const fn = user?.full_name || user?.user_metadata?.full_name || "";
    if (fn && fn !== email) return String(fn);
    return email ? String(email).split("@")[0] : "";
  }, [user, email]);

  const [nowMs] = useState(() => Date.now());
  const weekKey = useMemo(() => kstWeekKey(nowMs), [nowMs]);
  const todayKey = useMemo(() => kstDayKey(nowMs), [nowMs]);

  /* ── 레벨 자동 감지(KC2027-STD-V1) + 직접 고르기 ── */
  const [levelInfo, setLevelInfo] = useState({ loading: true, level: "BEGINNER", source: "fallback", accuracy: null, stage: "" });
  const [levelOverride, setLevelOverride] = useState("");
  const [curWeek, setCurWeek] = useState(0); // 12주 로드맵 지금 주차 (0 = Pre 전)
  const activeLevel = levelOverride || levelInfo.level;

  useEffect(() => {
    let alive = true;
    if (!uid && !email) {
      setLevelInfo({ loading: false, level: "BEGINNER", source: "fallback", accuracy: null, stage: "" });
      setCurWeek(0);
      return () => { alive = false; };
    }
    loadMergedResearch({ uid, email })
      .then((data) => {
        if (!alive) return;
        const r = resolveClass60Level({ placement: data?.placement, levelTests: data?.level_tests });
        setLevelInfo({ loading: false, ...r });
        setCurWeek(curriculumWeekOf({ levelTests: data?.level_tests, nowMs }));
      })
      .catch(() => {
        if (alive) {
          setLevelInfo({ loading: false, level: "BEGINNER", source: "fallback", accuracy: null, stage: "" });
          setCurWeek(0);
        }
      });
    return () => { alive = false; };
  }, [uid, email, nowMs]);

  /* ── 내 후기 불러오기 (kc2027_session_reviews · owner_user_id == 내 uid) ── */
  const [reviews, setReviews] = useState([]);
  const [reviewsLoaded, setReviewsLoaded] = useState(false);
  const [reviewsError, setReviewsError] = useState(false);

  const loadReviews = useCallback(async () => {
    if (!uid) {
      setReviews([]);
      setReviewsLoaded(true);
      return;
    }
    const res = await loadMyClass60Reviews(uid);
    if (res.ok) {
      setReviews(res.reviews);
      setReviewsError(false);
    } else {
      setReviewsError(true);
    }
    setReviewsLoaded(true);
  }, [uid]);

  useEffect(() => { loadReviews(); }, [loadReviews]);

  const weekReviews = useMemo(
    () => reviews.filter((r) => String(r.week_key || "") === weekKey),
    [reviews, weekKey]
  );
  const completedDays = useMemo(() => completedDaysOfWeek(reviews, weekKey), [reviews, weekKey]);
  const suggestion = useMemo(() => suggestClass60Day({ completedDays, nowMs }), [completedDays, nowMs]);

  const [pickedDay, setPickedDay] = useState(0);
  const activeDay = pickedDay || suggestion.day;
  const reviewForDay = useMemo(
    () => weekReviews.find((r) => Number(r.day) === Number(activeDay)) || null,
    [weekReviews, activeDay]
  );

  /* ── 1~4단계 체크 (localStorage · 후기 steps_done 과 합집합) ── */
  const [checks, setChecks] = useState(() => readLocalChecks(weekKey));
  useEffect(() => {
    setChecks(readLocalChecks(weekKey));
  }, [weekKey]);
  useEffect(() => {
    if (!weekReviews.length) return;
    setChecks((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const r of weekReviews) {
        const d = String(Number(r.day));
        const merged = [...new Set([
          ...(next[d] || []),
          ...normalizeDoneSteps(r.steps_done).filter((n) => n <= 4),
        ])].sort((a, b) => a - b);
        if (JSON.stringify(merged) !== JSON.stringify(normalizeDoneSteps(next[d] || []))) {
          next[d] = merged;
          changed = true;
        }
      }
      if (changed) writeLocalChecks(weekKey, next);
      return changed ? next : prev;
    });
  }, [weekReviews, weekKey]);

  const doneStepsForDay = useMemo(() => {
    const base = normalizeDoneSteps(checks[String(activeDay)] || []).filter((n) => n <= 4);
    return reviewForDay && isCompleteReview(reviewForDay) ? [...base, 5] : base;
  }, [checks, activeDay, reviewForDay]);

  const plan = useMemo(() => buildClass60Plan({ level: activeLevel, day: activeDay }), [activeLevel, activeDay]);
  const step5 = plan.steps[plan.steps.length - 1];
  const doneMinutes = useMemo(() => checkedMinutes(plan.steps, doneStepsForDay), [plan, doneStepsForDay]);
  const doneCount = doneStepsForDay.length;
  const pct = Math.max(0, Math.min(100, Math.round((doneMinutes / 60) * 100)));

  // 🎯 2027-01-01 듀오링고식 — 1→2→3→4→5 중 「아직 안 한 가장 앞 1단계」 하나만 크게 강조한다.
  //    완료한 단계는 작은 ✓ 한 줄, 뒤에 남은 단계는 조용한 작은 줄. (기존 데이터·저장 방식 그대로)
  const nextStepNo = useMemo(() => {
    for (const n of [1, 2, 3, 4]) {
      if (!doneStepsForDay.includes(n)) return n;
    }
    return doneStepsForDay.includes(5) ? null : 5;
  }, [doneStepsForDay]);
  const nextStepMeta = useMemo(
    () => (nextStepNo ? plan.steps.find((x) => x.no === nextStepNo) || null : null),
    [nextStepNo, plan],
  );
  const reviewDone = doneStepsForDay.includes(5);
  const reviewIsNext = nextStepNo === 5;
  const [reviewOpen, setReviewOpen] = useState(false);
  const reviewFormVisible = reviewIsNext || reviewOpen;
  useEffect(() => {
    setReviewOpen(false);
  }, [activeDay]);

  const toggleStep = (no) => {
    if (no >= 5) return;
    const key = String(activeDay);
    const cur = new Set(normalizeDoneSteps(checks[key] || []).filter((n) => n <= 4));
    if (cur.has(no)) cur.delete(no);
    else cur.add(no);
    const next = { ...checks, [key]: [...cur].sort((a, b) => a - b) };
    setChecks(next);
    writeLocalChecks(weekKey, next);
    // ✅ 방금 완료했으면 → 다음 1단계 카드가 바로 눈에 들어오게 부드럽게 이동
    if (cur.has(no)) {
      const arr = next[key];
      const nextNo = [1, 2, 3, 4].find((n) => !arr.includes(n));
      const target = nextNo ? `class60-step-${nextNo}` : (reviewDone ? "" : "class60-step-5");
      if (target) {
        setTimeout(() => {
          try {
            document.querySelector(`[data-testid="${target}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
          } catch { /* noop */ }
        }, 120);
      }
    }
  };

  /* ── 5단계 후기 폼 ── */
  const [difficulty, setDifficulty] = useState(0);
  const [satisfaction, setSatisfaction] = useState(0);
  const [reviewText, setReviewText] = useState("");
  const [shareConsent, setShareConsent] = useState(false);
  const [videoUrl, setVideoUrl] = useState("");
  const [snsConsent, setSnsConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const reviewStamp = reviewForDay
    ? `${reviewForDay.id}:${reviewForDay.updated_at || ""}`
    : `none:${activeDay}`;

  useEffect(() => {
    const r = reviewForDay;
    setDifficulty(r && isCompleteReview(r) ? Number(r.difficulty) : 0);
    setSatisfaction(r && isCompleteReview(r) ? Number(r.satisfaction) : 0);
    setReviewText(r ? String(r.review_text || "") : "");
    setShareConsent(r ? r.share_consent === true : false);
    setVideoUrl(r ? String(r.homeworkVideoUrl || "") : "");
    setSnsConsent(r ? snsConsentOf(r) : false);
    setErrorMsg("");
    // reviewStamp 가 바뀔 때만(다른 Day 로 이동 · 저장 완료) 폼을 맞춘다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reviewStamp]);

  const videoCheck = useMemo(() => validateHomeworkVideoUrl(videoUrl), [videoUrl]);
  const videoInvalid = !!videoUrl.trim() && !videoCheck.ok;
  const videoMissing = !videoUrl.trim(); // 🎬 실제 게임 플레이 15~30초 영상 숙제는 필수
  const ratingsOk = difficulty >= 1 && satisfaction >= 1;

  const handleSave = async () => {
    if (saving) return;
    setNotice("");
    setErrorMsg("");
    if (!uid) {
      setErrorMsg(t("p28.class60.loginNeeded"));
      return;
    }
    if (!ratingsOk) {
      setErrorMsg(t("p28.class60.needRating"));
      return;
    }
    if (videoMissing) {
      // 부드러운 안내 — 영상 링크가 비어 있으면 저장하지 않는다
      setErrorMsg(t("p28.class60.needVideo"));
      return;
    }
    if (videoInvalid) {
      setErrorMsg(t(videoCheck.error === "not-https" || videoCheck.error === "too-long"
        ? "p28.class60.homeworkInvalidHttps"
        : "p28.class60.homeworkInvalidUrl"));
      return;
    }
    setSaving(true);
    try {
      const res = await saveClass60Review({
        uid,
        email,
        displayName,
        level: activeLevel,
        day: activeDay,
        dayKey: todayKey,
        weekKey,
        difficulty,
        satisfaction,
        reviewText,
        stepsDone: doneStepsForDay.filter((n) => n <= 4),
        shareConsent,
        homeworkVideoUrl: videoCheck.url,
        snsConsent,
        videoConsent: snsConsent,
      });
      if (!res.ok) throw new Error(res.error || "save-failed");
      setReviews((prev) => [res.review, ...prev.filter((r) => r.id !== res.review.id)]);
      setPickedDay(Number(activeDay));
      setNotice(t("p28.class60.savedToast"));
    } catch (e) {
      setErrorMsg(t("p28.class60.saveError"));
    } finally {
      setSaving(false);
    }
  };

  const clsLabel = (lv) => t(lv === "INTERMEDIATE" ? "p28.class60.levelIntermediate" : "p28.class60.levelBeginner");
  const levelBadgeText = levelInfo.loading
    ? t("p28.class60.levelLoading")
    : levelOverride
      ? t("p28.class60.levelManual", { cls: clsLabel(activeLevel) })
      : levelInfo.source === "fallback"
        ? clsLabel(activeLevel)
        : t("p28.class60.levelAuto", { cls: clsLabel(activeLevel) });

  const nextCtaCls = "mt-2.5 flex min-h-[64px] w-full items-center justify-center rounded-2xl bg-gradient-to-r from-sky-600 to-indigo-600 px-4 text-center text-lg font-black text-white shadow-lg transition active:scale-[0.99]";

  return (
    <section
      data-testid="class60-section"
      data-level={activeLevel}
      data-level-source={levelOverride ? "manual" : levelInfo.source}
      data-day={activeDay}
      data-loaded={reviewsLoaded ? "1" : "0"}
      className="mt-6 overflow-hidden rounded-3xl border-2 border-sky-300 bg-gradient-to-br from-sky-50 via-white to-amber-50 p-4 shadow-md md:p-6"
    >
      <style>{`
        @keyframes kcfClass60Pop { 0% { transform: scale(.96); } 60% { transform: scale(1.03); } 100% { transform: scale(1); } }
        .kcf-class60-pop { animation: kcfClass60Pop .25s ease-out; }
        @keyframes kcfClass60Next { 0%, 100% { box-shadow: 0 0 0 0 rgba(245,158,11,.42), 0 8px 18px -12px rgba(245,158,11,.55); } 50% { box-shadow: 0 0 0 7px rgba(245,158,11,0), 0 8px 18px -10px rgba(245,158,11,.85); } }
        .kcf-class60-next { animation: kcfClass60Next 1.9s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .kcf-class60-next { animation: none; } }
      `}</style>

      {/* 헤더 */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-black tracking-tight text-slate-900 md:text-xl">{t("p28.class60.sectionTitle")}</h2>
            <span className="rounded-full bg-sky-600 px-2.5 py-0.5 text-[11px] font-black text-white">{t("p28.class60.badge")}</span>
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-black text-emerald-700">{t("p28.class60.freeBadge")}</span>
          </div>
          <p className="mt-1 break-keep text-sm font-semibold text-slate-600">{t("p28.class60.sectionSub")}</p>
        </div>
      </div>

      {/* 🎯 2027-01-01 듀오링고식 — 오늘 할 「다음 1단계」 하나만 크게 (화면 맨 위에서 1초에 보이게) */}
      {nextStepNo && nextStepMeta ? (
        <div
          data-testid="class60-next-strip"
          data-next-step={nextStepNo}
          className="kcf-class60-next mt-3 rounded-2xl border-2 border-amber-400 bg-white p-3"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-amber-500 px-2.5 py-0.5 text-[11.5px] font-black text-white">{t("p28.class60.nextStripLabel")}</span>
            <span data-testid="class60-next-badge" className="text-[12.5px] font-black text-amber-800">{t("p28.class60.nextBadge")}</span>
          </div>
          <p className="mt-1.5 flex items-center gap-1.5 text-[15px] font-black leading-snug text-slate-900">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-500 text-base font-black text-white" aria-hidden="true">{nextStepNo}</span>
            <span className="text-lg leading-none" aria-hidden="true">{nextStepMeta.emoji}</span>
            <span className="min-w-0 flex-1 break-keep">{t(nextStepMeta.titleKey)}</span>
          </p>
          {nextStepNo === 5 ? (
            <button
              type="button"
              data-testid="class60-next-cta"
              onClick={() => {
                setReviewOpen(true);
                setTimeout(() => {
                  try {
                    document.querySelector('[data-testid="class60-step-5"]')?.scrollIntoView({ behavior: "smooth", block: "start" });
                  } catch { /* noop */ }
                }, 120);
              }}
              className="mt-2 flex min-h-[60px] w-full items-center justify-center rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 text-center text-lg font-black text-white shadow-md transition active:scale-[0.99]"
            >
              {t("p28.class60.nextReviewCta")}
            </button>
          ) : nextStepMeta.external ? (
            <a href={nextStepMeta.href} target="_blank" rel="noopener noreferrer" data-testid="class60-next-cta" className={nextCtaCls}>
              {t(nextStepMeta.ctaKey)}
            </a>
          ) : (
            <Link to={nextStepMeta.href} data-testid="class60-next-cta" className={nextCtaCls}>
              {t(nextStepMeta.ctaKey)}
            </Link>
          )}
        </div>
      ) : (
        <div data-testid="class60-all-done" className="mt-3 rounded-2xl border-2 border-emerald-300 bg-emerald-50 px-3 py-2.5 text-center text-[14px] font-black text-emerald-800">
          {t("p28.class60.allDoneBadge")}
        </div>
      )}

      {/* 12주 마일스톤 바 — Pre → W1~4 → Mid 1 → W5~8 → Mid 2 → W9~12 → Post */}
      <div data-testid="class60-milestones" data-week={curWeek} className="mt-3 rounded-2xl border border-indigo-200 bg-white/90 p-3">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <p className="text-xs font-black text-slate-700">{t("p28.class60.msTitle")}</p>
          <span data-testid="class60-milestone-now" className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-[10.5px] font-black text-white">
            {curWeek > 0 ? t("p28.class60.msNow", { w: curWeek }) : t("p28.class60.msBeforePre")}
          </span>
        </div>
        <ol className="mt-1.5 flex flex-wrap items-center gap-x-1 gap-y-1">
          {CLASS60_MILESTONES.map((ms, i) => {
            const state = milestoneStateOf(ms, curWeek);
            return (
              <li key={ms.id} className="flex items-center gap-1">
                {i > 0 ? <span className="text-[10px] font-black text-slate-300" aria-hidden="true">→</span> : null}
                <span
                  data-testid={`class60-ms-${ms.id}`}
                  data-state={state}
                  className={`inline-block rounded-full px-2 py-0.5 text-[10.5px] font-black leading-tight ${
                    state === "current"
                      ? "bg-indigo-600 text-white ring-2 ring-indigo-300"
                      : state === "done"
                        ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                        : "bg-slate-50 text-slate-500 ring-1 ring-slate-200"
                  }`}
                >
                  {t(ms.labelKey)}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      {/* 내 레벨 — 자동 감지 + 직접 고르기 */}
      <div data-testid="class60-level" className="mt-3 rounded-2xl border border-sky-200 bg-white/90 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-black text-slate-500">{t("p28.class60.levelLabel")}</span>
          <span
            data-testid="class60-level-badge"
            data-source={levelOverride ? "manual" : levelInfo.source}
            className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-black text-sky-800"
          >
            {levelBadgeText}
          </span>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label={t("p28.class60.levelAria")}>
          {LEVELS.map((lv) => {
            const on = activeLevel === lv;
            const key = lv === "BEGINNER" ? "beginner" : "intermediate";
            return (
              <button
                key={lv}
                type="button"
                data-testid={`class60-level-${key}`}
                aria-pressed={on ? "true" : "false"}
                onClick={() => setLevelOverride(lv === levelInfo.level ? "" : lv)}
                className={`min-h-[56px] rounded-2xl border-2 px-2 py-2 text-center transition active:scale-[0.99] ${
                  on
                    ? "border-sky-500 bg-sky-500 text-white shadow-md"
                    : "border-slate-200 bg-white text-slate-700 hover:border-sky-300"
                }`}
              >
                <span className="block text-[15px] font-black leading-tight">{clsLabel(lv)}</span>
                <span className={`block text-[11px] font-bold ${on ? "text-sky-50" : "text-slate-500"}`}>
                  {lv === "BEGINNER" ? t("p28.class60.levelBeginnerDesc") : t("p28.class60.levelIntermediateDesc")}
                </span>
              </button>
            );
          })}
        </div>
        {!levelInfo.loading && levelInfo.source === "fallback" && !levelOverride ? (
          <div data-testid="class60-level-note" className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
            <p className="break-keep text-[12px] font-bold text-amber-800">{t("p28.class60.levelFallback")}</p>
            <Link
              to="/kc2027-level-test"
              data-testid="class60-level-test-link"
              className="mt-0.5 inline-flex min-h-[36px] items-center text-[12.5px] font-black text-indigo-700 underline underline-offset-2"
            >
              {t("p28.class60.levelTestCta")}
            </Link>
          </div>
        ) : null}
      </div>

      {/* 5가지 핵심 실력 — 왜 이 활동이 한국어를 늘리는지 한눈에 */}
      <div data-testid="class60-skills" className="mt-3 rounded-2xl border border-emerald-200 bg-white/90 p-3">
        <p className="text-xs font-black text-slate-700">{t("p28.class60.skillsTitle")}</p>
        <ul className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-5">
          {CLASS60_SKILLS.map((s) => (
            <li key={s.id} data-testid={`class60-skill-${s.id}`} className="flex items-start gap-1.5 rounded-xl bg-slate-50 px-2 py-1.5 ring-1 ring-slate-100">
              <span className="text-base leading-none" aria-hidden="true">{s.emoji}</span>
              <span className="min-w-0">
                <span className="block text-[11.5px] font-black leading-tight text-slate-800">{t(s.labelKey)}</span>
                <span className="block break-keep text-[10px] font-semibold leading-tight text-slate-500">{t(s.whyKey)}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      {/* 이번 주 Day 1 · Day 2 · Day 3 */}
      <div data-testid="class60-days" className="mt-3">
        <p className="text-xs font-black text-slate-600">{t("p28.class60.daysTitle")}</p>
        <div className="mt-1.5 grid grid-cols-3 gap-2" role="group" aria-label={t("p28.class60.daysAria")}>
          {CLASS60_DAY_NUMBERS.map((n) => {
            const done = completedDays.includes(n);
            const isActive = activeDay === n;
            const isSuggested = suggestion.day === n && !suggestion.allDone;
            return (
              <button
                key={n}
                type="button"
                data-testid={`class60-day-${n}`}
                data-done={done ? "1" : "0"}
                data-active={isActive ? "1" : "0"}
                aria-pressed={isActive ? "true" : "false"}
                onClick={() => setPickedDay(n)}
                className={`min-h-[60px] rounded-2xl border-2 px-2 py-1.5 text-center transition active:scale-[0.99] ${
                  isActive
                    ? "border-indigo-500 bg-indigo-600 text-white shadow-md"
                    : done
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                      : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300"
                }`}
              >
                <span className="block text-[15px] font-black leading-tight">{t("p28.class60.dayLabel", { n })}</span>
                <span className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-black leading-tight ${
                  isActive
                    ? "bg-white/20 text-white"
                    : done
                      ? "bg-emerald-500 text-white"
                      : isSuggested
                        ? "bg-amber-400 text-white"
                        : "bg-slate-100 text-slate-500"
                }`}>
                  {done ? t("p28.class60.dayDoneChip") : isSuggested ? t("p28.class60.dayTodayChip") : t("p28.class60.dayTodoChip")}
                </span>
              </button>
            );
          })}
        </div>
        <p data-testid="class60-week-progress" className="mt-1.5 text-[12px] font-black text-slate-600">
          {suggestion.allDone ? t("p28.class60.weekComplete") : t("p28.class60.weekProgress", { n: suggestion.completedCount })}
        </p>
      </div>

      {/* 오늘 진행률 */}
      <div data-testid="class60-progress" data-done={doneCount} data-minutes={doneMinutes} className="mt-3 rounded-2xl border border-amber-200 bg-white/90 p-3">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <p className="text-sm font-black text-slate-900">{t("p28.class60.todayTitle", { n: activeDay })}</p>
          <p className="text-[12px] font-black tabular-nums text-slate-600">
            <span data-testid="class60-progress-count">{t("p28.class60.progressCount", { done: doneCount })}</span>
            {" · "}
            <span data-testid="class60-progress-minutes">{t("p28.class60.progressMinutes", { min: doneMinutes })}</span>
          </p>
        </div>
        <div
          className="mt-1.5 h-3.5 w-full overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
          aria-label={t("p28.class60.progressAria")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          data-testid="class60-progress-bar"
        >
          <div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>

      {/* 60분 5단계 — 오늘 할 「다음 1단계」만 크게+반짝, 끝난 단계는 작은 ✓, 남은 단계는 조용히 */}
      <ol data-testid="class60-steps" className="mt-3 space-y-2.5">
        {plan.steps.filter((s) => s.no <= 4).map((step) => {
          const done = doneStepsForDay.includes(step.no);
          const isNext = nextStepNo === step.no;

          /* ① 이미 끝낸 단계 — 작고 깔끔한 ✓ 한 줄 */
          if (done && !isNext) {
            return (
              <li
                key={step.no}
                data-testid={`class60-step-${step.no}`}
                data-done="1"
                data-state="done"
                className="scroll-mt-24 rounded-2xl border-2 border-emerald-200 bg-emerald-50/70 px-3 py-2"
              >
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-[13px] font-black leading-none text-white" aria-hidden="true">✓</span>
                  <span className="text-base leading-none" aria-hidden="true">{step.emoji}</span>
                  <h3 className="min-w-0 flex-1 break-keep text-[13px] font-black leading-tight text-emerald-900">{t(step.titleKey)}</h3>
                  <span className="shrink-0 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-black text-emerald-700">{t("p28.class60.minutes", { n: step.minutes })}</span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1 pl-9">
                  {step.external ? (
                    <a href={step.href} target="_blank" rel="noopener noreferrer" data-testid={`class60-step-${step.no}-link`} className="inline-flex min-h-[36px] items-center px-1 text-[11.5px] font-black text-emerald-700 underline underline-offset-2">
                      {t(step.ctaKey)}
                    </a>
                  ) : (
                    <Link to={step.href} data-testid={`class60-step-${step.no}-link`} className="inline-flex min-h-[36px] items-center px-1 text-[11.5px] font-black text-emerald-700 underline underline-offset-2">
                      {t(step.ctaKey)}
                    </Link>
                  )}
                  {step.altHref ? (
                    <a href={step.altHref} target="_blank" rel="noopener noreferrer" data-testid={`class60-step-${step.no}-alt`} className="inline-flex min-h-[36px] items-center px-1 text-[11.5px] font-black text-emerald-700 underline underline-offset-2">
                      {t(step.altLabelKey)}
                    </a>
                  ) : null}
                  <button
                    type="button"
                    data-testid={`class60-step-${step.no}-done`}
                    aria-pressed="true"
                    aria-label={t("p28.class60.stepDoneAria", { n: step.no })}
                    onClick={() => toggleStep(step.no)}
                    className="ml-auto inline-flex h-8 shrink-0 items-center justify-center rounded-lg border border-emerald-300 bg-white px-2 text-[11px] font-black text-emerald-700 transition active:scale-[0.98]"
                  >
                    {t("p28.class60.stepDoneChip")}
                  </button>
                </div>
              </li>
            );
          }

          /* ② 아직 차례가 아닌 뒤 단계 — 작게 조용히 (버튼은 그대로 눌러도 된다) */
          if (!isNext) {
            return (
              <li
                key={step.no}
                data-testid={`class60-step-${step.no}`}
                data-done="0"
                data-state="todo"
                className="scroll-mt-24 rounded-2xl border-2 border-slate-100 bg-white/70 px-3 py-2"
              >
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[13px] font-black leading-none text-slate-500" aria-hidden="true">{step.no}</span>
                  <span className="text-base leading-none opacity-60" aria-hidden="true">{step.emoji}</span>
                  <h3 className="min-w-0 flex-1 break-keep text-[13px] font-bold leading-tight text-slate-500">{t(step.titleKey)}</h3>
                  <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-black text-slate-500">{t("p28.class60.minutes", { n: step.minutes })}</span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1 pl-9">
                  {step.external ? (
                    <a href={step.href} target="_blank" rel="noopener noreferrer" data-testid={`class60-step-${step.no}-link`} className="inline-flex min-h-[36px] items-center px-1 text-[11.5px] font-black text-slate-500 underline underline-offset-2">
                      {t(step.ctaKey)}
                    </a>
                  ) : (
                    <Link to={step.href} data-testid={`class60-step-${step.no}-link`} className="inline-flex min-h-[36px] items-center px-1 text-[11.5px] font-black text-slate-500 underline underline-offset-2">
                      {t(step.ctaKey)}
                    </Link>
                  )}
                  {step.altHref ? (
                    <a href={step.altHref} target="_blank" rel="noopener noreferrer" data-testid={`class60-step-${step.no}-alt`} className="inline-flex min-h-[36px] items-center px-1 text-[11.5px] font-black text-slate-500 underline underline-offset-2">
                      {t(step.altLabelKey)}
                    </a>
                  ) : null}
                  <button
                    type="button"
                    data-testid={`class60-step-${step.no}-done`}
                    aria-pressed="false"
                    aria-label={t("p28.class60.stepDoneAria", { n: step.no })}
                    onClick={() => toggleStep(step.no)}
                    className="ml-auto inline-flex h-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-black text-slate-500 transition active:scale-[0.98]"
                  >
                    {t("p28.class60.stepDoneBtn")}
                  </button>
                </div>
              </li>
            );
          }

          /* ③ 오늘 할 「다음 1단계」 — 가장 큰 버튼 + 은은한 펄스 하이라이트 */
          return (
            <li
              key={step.no}
              data-testid={`class60-step-${step.no}`}
              data-done="0"
              data-state="next"
              className="kcf-class60-next scroll-mt-24 rounded-3xl border-2 border-amber-400 bg-white p-4"
            >
              <span data-testid="class60-next-step-badge" className="inline-flex items-center rounded-full bg-gradient-to-r from-amber-500 to-orange-500 px-2.5 py-1 text-[12.5px] font-black text-white shadow-sm">
                {t("p28.class60.nextBadge")}
              </span>
              <div className="mt-2 flex items-start gap-2.5">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-amber-500 text-lg font-black leading-none text-white shadow" aria-hidden="true">{step.no}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xl leading-none" aria-hidden="true">{step.emoji}</span>
                    <h3 className="break-keep text-[17px] font-black leading-snug text-slate-900">{t(step.titleKey)}</h3>
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-black text-amber-800">
                      {t("p28.class60.minutes", { n: step.minutes })}
                    </span>
                    {step.levelChipKey ? (
                      <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10.5px] font-black text-indigo-700 ring-1 ring-indigo-200">
                        {t(step.levelChipKey)}
                      </span>
                    ) : null}
                    {(step.skillIds || []).map((sid) => {
                      const sk = CLASS60_SKILL_BY_ID[sid];
                      if (!sk) return null;
                      return (
                        <span
                          key={sid}
                          data-testid={`class60-step-${step.no}-skill-${sid}`}
                          title={t(sk.whyKey)}
                          className="inline-flex items-center gap-1 rounded-full bg-indigo-600 px-2 py-0.5 text-[11.5px] font-black text-white"
                        >
                          <span className="text-[13px] leading-none" aria-hidden="true">{sk.emoji}</span>
                          {t(sk.labelKey)}
                        </span>
                      );
                    })}
                  </div>
                  <p className="mt-0.5 break-keep text-[13px] font-semibold text-slate-600">{t(step.detailKey)}</p>
                </div>
              </div>
              {step.external ? (
                <a href={step.href} target="_blank" rel="noopener noreferrer" data-testid={`class60-step-${step.no}-link`} className={nextCtaCls}>
                  {t(step.ctaKey)}
                </a>
              ) : (
                <Link to={step.href} data-testid={`class60-step-${step.no}-link`} className={nextCtaCls}>
                  {t(step.ctaKey)}
                </Link>
              )}
              <button
                type="button"
                data-testid={`class60-step-${step.no}-done`}
                aria-pressed="false"
                aria-label={t("p28.class60.stepDoneAria", { n: step.no })}
                onClick={() => toggleStep(step.no)}
                className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border-2 border-slate-200 bg-white px-3 text-[13px] font-black text-slate-500 transition hover:bg-slate-50 active:scale-[0.98]"
              >
                ✓ {t("p28.class60.stepDoneBtn")}
              </button>
              {step.altHref ? (
                <a
                  href={step.altHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid={`class60-step-${step.no}-alt`}
                  className="mt-1 inline-flex min-h-[36px] items-center text-[12.5px] font-black text-sky-700 underline underline-offset-2"
                >
                  {t(step.altLabelKey)}
                </a>
              ) : null}
            </li>
          );
        })}

        {/* 5단계 — 오늘의 정리 + ⭐ 한 줄 후기 + 🎬 게임 영상 숙제 링크 */}
        {reviewFormVisible ? (
        <li
          data-testid="class60-step-5"
          data-done={reviewDone ? "1" : "0"}
          data-state={reviewIsNext ? "next" : "open"}
          className={`scroll-mt-24 rounded-2xl border-2 bg-white p-3.5 ${reviewIsNext ? "kcf-class60-next border-amber-400" : "border-emerald-300"}`}
        >
          {reviewIsNext ? (
            <span data-testid="class60-next-step-badge" className="mb-2 inline-flex items-center rounded-full bg-gradient-to-r from-amber-500 to-orange-500 px-2.5 py-1 text-[12.5px] font-black text-white shadow-sm">
              {t("p28.class60.nextBadge")}
            </span>
          ) : (
            <button
              type="button"
              data-testid="class60-step-5-toggle"
              aria-expanded="true"
              onClick={() => setReviewOpen(false)}
              className="mb-2 inline-flex min-h-[36px] items-center rounded-full border border-slate-200 bg-slate-50 px-3 text-[11.5px] font-black text-slate-600"
            >
              🔼 {t("p28.class60.closeReviewBtn")}
            </button>
          )}
          <div className="flex items-start gap-2.5">
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-base font-black ${
                reviewDone ? "bg-emerald-500 text-white" : reviewIsNext ? "bg-amber-500 text-white" : "bg-emerald-100 text-emerald-800"
              }`}
              aria-hidden="true"
            >
              {reviewDone ? "✓" : 5}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-lg leading-none" aria-hidden="true">{step5.emoji}</span>
                <h3 className="break-keep text-[15px] font-black leading-snug text-slate-900">{t(step5.titleKey)}</h3>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-black text-amber-800">
                  {t("p28.class60.minutes", { n: step5.minutes })}
                </span>
                {reviewForDay ? (
                  <span data-testid="class60-saved-chip" className="kcf-class60-pop rounded-full bg-emerald-500 px-2 py-0.5 text-[10.5px] font-black text-white">
                    {t("p28.class60.savedChip")}
                  </span>
                ) : null}
              </div>
              <p className="mt-0.5 break-keep text-[12.5px] font-semibold text-slate-600">{t(step5.detailKey)}</p>
            </div>
          </div>

          <p data-testid="class60-summary" className="mt-2 rounded-xl bg-slate-50 px-3 py-1.5 text-[12px] font-black text-slate-700">
            {t("p28.class60.summaryDone", { done: [1, 2, 3, 4].filter((n) => doneStepsForDay.includes(n)).length })}
          </p>

          {/* 난이도 1~5 */}
          <p className="mt-3 text-[13px] font-black text-slate-800">{t("p28.class60.difficultyQ")}</p>
          <div className="mt-1.5 grid grid-cols-5 gap-1.5" role="group" aria-label={t("p28.class60.difficultyQ")}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                data-testid={`class60-difficulty-${n}`}
                aria-pressed={difficulty === n ? "true" : "false"}
                aria-label={t("p28.class60.difficultyAria", { n })}
                onClick={() => setDifficulty(n)}
                className={`flex h-12 items-center justify-center rounded-xl border-2 text-lg font-black transition active:scale-[0.97] ${
                  difficulty === n
                    ? "border-amber-500 bg-amber-400 text-white shadow"
                    : "border-slate-200 bg-white text-slate-700 hover:border-amber-300"
                }`}
              >
                {n}
              </button>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[10.5px] font-bold text-slate-400">
            <span>{t("p28.class60.difficultyLow")}</span>
            <span>{t("p28.class60.difficultyHigh")}</span>
          </div>

          {/* 만족도 1~5 별 */}
          <p className="mt-3 text-[13px] font-black text-slate-800">{t("p28.class60.satisfactionQ")}</p>
          <div className="mt-1.5 grid grid-cols-5 gap-1.5" role="group" aria-label={t("p28.class60.satisfactionQ")}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                data-testid={`class60-satisfaction-${n}`}
                aria-pressed={satisfaction === n ? "true" : "false"}
                aria-label={t("p28.class60.satisfactionAria", { n })}
                onClick={() => setSatisfaction(n)}
                className={`flex h-12 items-center justify-center rounded-xl border-2 text-2xl transition active:scale-[0.97] ${
                  satisfaction >= n ? "border-amber-400 bg-amber-50" : "border-slate-200 bg-white"
                } ${satisfaction === n ? "ring-2 ring-amber-400" : ""}`}
              >
                <span aria-hidden="true">{satisfaction >= n ? "⭐" : "☆"}</span>
              </button>
            ))}
          </div>

          {/* 한 줄 후기 */}
          <label htmlFor="class60-review-text" className="mt-3 block text-[13px] font-black text-slate-800">
            {t("p28.class60.reviewLabel")}
          </label>
          <textarea
            id="class60-review-text"
            data-testid="class60-review-text"
            rows={2}
            maxLength={CLASS60_MAX_REVIEW_LEN}
            value={reviewText}
            onChange={(e) => setReviewText(e.target.value.slice(0, CLASS60_MAX_REVIEW_LEN))}
            placeholder={t("p28.class60.reviewPlaceholder")}
            className="mt-1 w-full rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-base font-semibold text-slate-800 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-200"
          />
          <p data-testid="class60-review-count" className="text-right text-[10.5px] font-bold tabular-nums text-slate-400">
            {t("p28.class60.reviewCount", { n: reviewText.length })}
          </p>

          {/* 익명 연구·홍보 소개 동의 (기본 false) */}
          <label
            htmlFor="class60-consent"
            className={`mt-1 flex min-h-[48px] cursor-pointer items-start gap-2.5 rounded-xl border-2 px-3 py-2.5 transition ${
              shareConsent ? "border-emerald-300 bg-emerald-50" : "border-slate-200 bg-slate-50 hover:border-emerald-200"
            }`}
          >
            <input
              id="class60-consent"
              data-testid="class60-consent"
              type="checkbox"
              className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-600"
              checked={shareConsent}
              onChange={(e) => setShareConsent(e.target.checked)}
            />
            <span className="break-keep text-[12px] font-black leading-relaxed text-slate-800">{t("p28.class60.consentLabel")}</span>
          </label>
          <p className="mt-1 text-[10.5px] font-bold text-slate-400">{t("p28.class60.consentNote")}</p>

          {/* 🎬 실제 게임 플레이 15~30초 영상 숙제 (필수 · ₩0 · Storage 업로드 없음) */}
          <div data-testid="class60-homework" className="mt-3 rounded-2xl border-2 border-sky-300 bg-sky-50/60 p-3">
            <p className="text-[13px] font-black text-slate-800">{t("p28.class60.homeworkTitle")}</p>
            <p data-testid="class60-homework-mission" className="mt-0.5 break-keep text-[12px] font-bold text-sky-800">
              {t(`p28.class60.homeworkMissionD${activeDay}`)}
            </p>

            {/* 3줄 안내 — 초1·70대도 3초에 이해 */}
            <div data-testid="class60-homework-guide" className="mt-2 rounded-xl bg-white px-2.5 py-2 ring-1 ring-sky-200">
              <p className="text-[12px] font-black text-sky-900">{t("p28.class60.homeworkGuideTitle")}</p>
              <ol className="mt-1 space-y-1">
                {["homeworkGuide1", "homeworkGuide2", "homeworkGuide3"].map((k) => (
                  <li key={k} data-testid={`class60-${k}`} className="break-keep text-[12.5px] font-bold leading-snug text-slate-700">
                    {t(`p28.class60.${k}`)}
                  </li>
                ))}
              </ol>
            </div>

            <p className="mt-1 break-keep text-[11.5px] font-semibold text-slate-600">{t("p28.class60.homeworkTip")}</p>
            <label htmlFor="class60-video-url" className="mt-2 block text-[12px] font-black text-slate-700">
              {t("p28.class60.homeworkLabel")}
            </label>
            <input
              id="class60-video-url"
              data-testid="class60-video-url"
              type="url"
              inputMode="url"
              aria-required="true"
              aria-invalid={videoInvalid ? "true" : "false"}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder={t("p28.class60.homeworkPlaceholder")}
              className={`mt-1 h-12 w-full rounded-xl border-2 bg-white px-3 text-base font-semibold text-slate-800 outline-none ${
                videoInvalid
                  ? "border-rose-400 focus:ring-2 focus:ring-rose-200"
                  : videoMissing
                    ? "border-amber-300 focus:border-sky-400 focus:ring-2 focus:ring-sky-200"
                    : "border-slate-200 focus:border-sky-400 focus:ring-2 focus:ring-sky-200"
              }`}
            />
            {videoInvalid ? (
              <p data-testid="class60-video-error" className="mt-1 break-keep text-[11.5px] font-black text-rose-600">
                {t(videoCheck.error === "not-https" || videoCheck.error === "too-long"
                  ? "p28.class60.homeworkInvalidHttps"
                  : "p28.class60.homeworkInvalidUrl")}
              </p>
            ) : null}
            {videoMissing ? (
              <p data-testid="class60-need-video" role="status" className="mt-1 break-keep rounded-lg bg-amber-50 px-2 py-1.5 text-[11.5px] font-black text-amber-800 ring-1 ring-amber-200">
                {t("p28.class60.needVideo")}
              </p>
            ) : null}
            <p className="mt-1 break-keep text-[10.5px] font-bold text-slate-500">{t("p28.class60.homeworkFileNote")}</p>

            {/* 📢 SNS 홍보 활용 동의 — 선택 · 기본 꺼짐(미체크) · 체크 안 해도 불이익 0 */}
            <label
              htmlFor="class60-sns-consent"
              data-testid="class60-sns-consent-wrap"
              className={`mt-2 flex min-h-[48px] cursor-pointer items-start gap-2.5 rounded-xl border-2 px-3 py-2.5 transition ${
                snsConsent ? "border-sky-300 bg-white" : "border-slate-200 bg-white/70 hover:border-sky-200"
              }`}
            >
              <input
                id="class60-sns-consent"
                data-testid="class60-sns-consent"
                data-default="false"
                type="checkbox"
                className="mt-0.5 h-5 w-5 shrink-0 accent-sky-600"
                checked={snsConsent}
                onChange={(e) => setSnsConsent(e.target.checked)}
              />
              <span className="break-keep text-[12px] font-black leading-relaxed text-slate-800">{t("p28.class60.snsConsentLabel")}</span>
            </label>
            <p className="mt-1 text-[10.5px] font-bold text-slate-400">{t("p28.class60.snsConsentNote")}</p>
          </div>

          {!uid ? (
            <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-[12px] font-bold text-amber-800">{t("p28.class60.loginNeeded")}</p>
          ) : null}

          <button
            type="button"
            data-testid="class60-save"
            disabled={saving || !ratingsOk || videoInvalid || videoMissing}
            onClick={handleSave}
            className={`mt-3 flex min-h-[56px] w-full items-center justify-center rounded-2xl px-4 text-[15px] font-black text-white shadow-md transition active:scale-[0.99] ${
              saving || !ratingsOk || videoInvalid || videoMissing
                ? "cursor-not-allowed bg-slate-300"
                : "bg-gradient-to-r from-emerald-500 to-teal-600 hover:brightness-105"
            }`}
          >
            {saving ? t("p28.class60.saving") : t(reviewForDay ? "p28.class60.resaveBtn" : "p28.class60.saveBtn")}
          </button>
          {!ratingsOk ? (
            <p data-testid="class60-need-rating" className="mt-1.5 text-center text-[12px] font-black text-amber-700">
              {t("p28.class60.needRating")}
            </p>
          ) : null}
          {notice ? (
            <p data-testid="class60-save-notice" role="status" className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-center text-[13px] font-black text-emerald-700 ring-1 ring-emerald-200">
              {notice}
            </p>
          ) : null}
          {errorMsg ? (
            <p data-testid="class60-save-error" role="alert" className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-center text-[12px] font-black text-rose-700 ring-1 ring-rose-200">
              {errorMsg}
            </p>
          ) : null}
          {reviewForDay && reviewForDay.updated_at ? (
            <p data-testid="class60-saved-at" className="mt-1.5 text-center text-[10.5px] font-bold text-slate-400">
              {t("p28.class60.savedAt", { date: formatKstShort(reviewForDay.updated_at) })}
            </p>
          ) : null}
        </li>
        ) : (
          <li
            data-testid="class60-step-5"
            data-done={reviewDone ? "1" : "0"}
            data-state={reviewDone ? "done" : "todo"}
            className={`scroll-mt-24 rounded-2xl border-2 px-3 py-2 ${reviewDone ? "border-emerald-200 bg-emerald-50/70" : "border-slate-100 bg-white/70"}`}
          >
            <div className="flex items-center gap-2">
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-black leading-none ${reviewDone ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-500"}`} aria-hidden="true">
                {reviewDone ? "✓" : 5}
              </span>
              <span className={`text-base leading-none ${reviewDone ? "" : "opacity-60"}`} aria-hidden="true">{step5.emoji}</span>
              <h3 className={`min-w-0 flex-1 break-keep text-[13px] leading-tight ${reviewDone ? "font-black text-emerald-900" : "font-bold text-slate-500"}`}>{t(step5.titleKey)}</h3>
              <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-black ${reviewDone ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{t("p28.class60.minutes", { n: step5.minutes })}</span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 pl-9">
              <button
                type="button"
                data-testid="class60-step-5-toggle"
                aria-expanded="false"
                onClick={() => setReviewOpen(true)}
                className={`inline-flex h-8 shrink-0 items-center justify-center rounded-lg border bg-white px-2.5 text-[11.5px] font-black ${reviewDone ? "border-emerald-300 text-emerald-700" : "border-slate-200 text-slate-600"}`}
              >
                {reviewDone ? t("p28.class60.viewReviewBtn") : t("p28.class60.openReviewBtn")}
              </button>
              {!reviewDone ? (
                <span data-testid="class60-step-5-hint" className="break-keep text-[11px] font-bold text-slate-400">
                  {t("p28.class60.step5WaitHint")}
                </span>
              ) : null}
            </div>
          </li>
        )}
      </ol>

      {/* 이번 주 내가 남긴 후기 */}
      <div data-testid="class60-my-reviews" className="mt-3 rounded-2xl border border-slate-200 bg-white/90 p-3">
        <p className="text-[12.5px] font-black text-slate-700">{t("p28.class60.myReviewsTitle")}</p>
        {reviewsError ? (
          <p className="mt-1 text-[11.5px] font-bold text-amber-700">{t("p28.class60.loadError")}</p>
        ) : null}
        {weekReviews.length === 0 ? (
          <p className="mt-1 text-[11.5px] font-semibold text-slate-500">{t("p28.class60.myReviewsEmpty")}</p>
        ) : (
          <ul className="mt-1.5 space-y-1.5">
            {CLASS60_DAY_NUMBERS.filter((n) => weekReviews.some((r) => Number(r.day) === n)).map((n) => {
              const r = weekReviews.find((x) => Number(x.day) === n);
              return (
                <li key={n} data-testid={`class60-my-review-${n}`} className="rounded-xl bg-slate-50 px-2.5 py-2 ring-1 ring-slate-100">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] font-black text-slate-700">
                    <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-indigo-800">{t("p28.class60.myReviewDay", { n })}</span>
                    <span aria-hidden="true">{"⭐".repeat(Math.max(0, Math.min(5, Number(r.satisfaction) || 0)))}</span>
                    <span className="font-bold text-slate-500">· {Number(r.difficulty) || 0}/5</span>
                    {r.homeworkVideoUrl ? (
                      <span className="rounded-full bg-sky-100 px-2 py-0.5 text-sky-800">
                        {t("p28.class60.videoLink")}{snsConsentOf(r) ? ` · ${t("p28.class60.snsBadgeYes")}` : ` · ${t("p28.class60.snsBadgeNo")}`}
                      </span>
                    ) : null}
                    {r.updated_at ? (
                      <span className="ml-auto text-[10.5px] font-bold tabular-nums text-slate-400">{formatKstShort(r.updated_at)}</span>
                    ) : null}
                  </div>
                  <p className="mt-1 break-keep text-[12px] font-semibold text-slate-600">
                    {r.review_text ? r.review_text : t("p28.class60.noText")}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <p className="mt-2 px-1 text-[11px] font-semibold text-slate-400">{t("p28.class60.footerNote")}</p>
    </section>
  );
}
