import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { ensureBankKey } from "@/api/migratedBank";
import { getMigratedBank } from "@/api/questions";
import {
  EXAM_AREAS,
  EXAM_AREA_SIZE,
  EXAM_MINUTES,
  EXAM_PASS_SCORE,
  EXAM_TOTAL,
  GRADE_BANDS,
  buildLevelExam,
  examProgress,
  examSeed,
  flattenExam,
  gradeLevelExam,
  isExamPassed,
  makeAttemptId,
} from "@/lib/levelExam";
import {
  clearExamDraft,
  loadMyExamResults,
  readExamDraft,
  saveExamDraft,
  saveLevelExamResult,
} from "@/lib/levelExamService";
import { appendLearningLog, loadMyStudySchedule } from "@/lib/autoStudyService";
import { reportUserBlock } from "@/lib/errorReporter";
import { kstDay, normalizeLogEntry } from "@/lib/autoStudy";
import LevelExamQuestion from "@/components/student/LevelExamQuestion";

const EXAM_BANK_KEYS = ["verb_typing", "wrong_sentence", "image_word_typing", "sentence_transform", "sentence_order", "fill_blank", "listening"];

async function loadExamBanks() {
  await Promise.all(EXAM_BANK_KEYS.map((k) => ensureBankKey(k)));
  const vb = getMigratedBank("verb_typing") || {};
  const ws = getMigratedBank("wrong_sentence") || {};
  const iw = getMigratedBank("image_word_typing") || {};
  const st = getMigratedBank("sentence_transform") || {};
  const so = getMigratedBank("sentence_order") || {};
  const fb = getMigratedBank("fill_blank") || {};
  const ls = getMigratedBank("listening") || {};
  return {
    vbBeginner: vb.beginner || [],
    vbIntermediate: vb.intermediate || [],
    wsBeginner: ws.beginner || [],
    wsIntermediate: ws.intermediate || [],
    iwBeginner: iw.beginner || [],
    stBeginner: st.beginner || [],
    stIntermediate: st.intermediate_advanced || [],
    soBeginner: so.beginner || [],
    soIntermediate: so.intermediate || [],
    fbBeginner: fb.beginner || [],
    fbIntermediate: fb.intermediate || [],
    lsBeginner: ls.beginner || [],
    lsIntermediate: ls.intermediate || [],
  };
}

function fmtDateTime(iso) {
  const ms = Date.parse(iso || "");
  if (!Number.isFinite(ms)) return "—";
  try {
    return new Date(ms).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  } catch (e) {
    return String(iso).slice(0, 16).replace("T", " ");
  }
}

function fmtDuration(ms) {
  const s = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * 📝 레벨별 종합 시험 (#/level-exam) — 6개 영역 × 20문항 = 120문항 (약 30~35분)
 *   소개 → 응시(중간 저장·이어 풀기) → 채점(100점 환산 · K1~K6 등급 · 영역별 정답률)
 *   외부 유료 API·AI 0원 — 기존 문제은행(kcf-bank)만 사용한다.
 */
export default function LevelExamPage() {
  const { user, isAuthenticated } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const uid = isAuthenticated ? user?.id || "" : "";

  const [phase, setPhase] = useState("intro"); // intro | running | result
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [schedule, setSchedule] = useState(null);
  const [history, setHistory] = useState([]);
  const [draft, setDraft] = useState(null);
  const [level, setLevel] = useState("beginner");

  const [exam, setExam] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [resultMeta, setResultMeta] = useState(null);
  const [saveNotice, setSaveNotice] = useState("");

  const banksRef = useRef(null);
  const submittingRef = useRef(false);
  const topRef = useRef(null);
  const startedAtRef = useRef("");
  const attemptIdRef = useRef("");

  const loadIntro = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [s, list] = await Promise.all([loadMyStudySchedule(uid), loadMyExamResults(uid)]);
      setSchedule(s);
      setHistory(list || []);
      setDraft(readExamDraft(uid));
      setLevel(s?.level === "intermediate" ? "intermediate" : "beginner");
    } catch (e) {
      setError(t("p16.levelExam.loadError"));
    } finally {
      setLoading(false);
    }
  }, [uid, t]);

  useEffect(() => {
    loadIntro();
  }, [loadIntro]);

  const ensureBanks = useCallback(async () => {
    if (banksRef.current) return banksRef.current;
    const b = await loadExamBanks();
    banksRef.current = b;
    return b;
  }, []);

  const startNew = useCallback(async (lvl) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const banks = await ensureBanks();
      const attemptId = makeAttemptId();
      const seed = examSeed(uid, attemptId);
      const ex = buildLevelExam({ level: lvl, seed, banks });
      const startedAt = new Date().toISOString();
      startedAtRef.current = startedAt;
      attemptIdRef.current = attemptId;
      setExam(ex);
      setAnswers({});
      setResult(null);
      setResultMeta(null);
      saveExamDraft(uid, { attemptId, seed, level: lvl, answers: {}, startedAt, updatedAt: startedAt });
      submittingRef.current = false;
      setPhase("running");
      window.scrollTo?.({ top: 0 });
    } catch (e) {
      setError(t("p16.levelExam.loadError"));
      reportUserBlock({ site: "korean-click-flow", action: "game_start", code: e?.code || "level-exam-start-failed", message: `[level-exam] ${e?.message || "start_failed"}` });
    } finally {
      setBusy(false);
    }
  }, [busy, ensureBanks, uid, t]);

  const resumeDraft = useCallback(async () => {
    if (busy || !draft) return;
    setBusy(true);
    setError("");
    try {
      const banks = await ensureBanks();
      const ex = buildLevelExam({ level: draft.level, seed: draft.seed, banks });
      startedAtRef.current = draft.startedAt || new Date().toISOString();
      attemptIdRef.current = draft.attemptId;
      setExam(ex);
      setAnswers(draft.answers || {});
      setResult(null);
      setResultMeta(null);
      submittingRef.current = false;
      setPhase("running");
      window.scrollTo?.({ top: 0 });
    } catch (e) {
      setError(t("p16.levelExam.loadError"));
      reportUserBlock({ site: "korean-click-flow", action: "game_start", code: e?.code || "level-exam-resume-failed", message: `[level-exam] ${e?.message || "resume_failed"}` });
    } finally {
      setBusy(false);
    }
  }, [busy, draft, ensureBanks, t]);

  const flat = useMemo(() => (exam ? flattenExam(exam) : []), [exam]);
  const progress = useMemo(() => (exam ? examProgress(exam, answers) : { answered: 0, total: 0, cursor: 0, done: false }), [exam, answers]);

  const finishExam = useCallback(async (finalAnswers, durationMs) => {
    if (!exam || submittingRef.current) return;
    submittingRef.current = true;
    setBusy(true);
    try {
      const graded = gradeLevelExam(exam, finalAnswers);
      const finishedAt = new Date().toISOString();
      const startedAt = startedAtRef.current || finishedAt;
      const meta = {
        attemptId: attemptIdRef.current || String(exam?.seed || makeAttemptId()),
        level: exam.level,
        durationMs,
        startedAt,
        finishedAt,
      };
      setResult(graded);
      setResultMeta({ ...meta, saved: null });
      setPhase("result");
      window.scrollTo?.({ top: 0 });

      // Firestore level_exam_results/{uid}_{timestamp} + learning_logs 자동 합산
      const saved = await saveLevelExamResult(uid, graded, meta);
      if (saved && saved.ok === false) {
        reportUserBlock({ site: "korean-click-flow", action: "result_save", code: saved.error || "level-exam-save-failed", message: "[level-exam] result save failed" });
      }
      const entry = normalizeLogEntry({
        id: `exam:${meta.attemptId}`,
        at: finishedAt,
        date: kstDay(Date.parse(finishedAt) || Date.now()),
        source: "game",
        game: "level_exam",
        area: "",
        level: exam.level,
        total: graded.total,
        correct: graded.correct,
        accuracy: graded.total ? Math.round((graded.correct / graded.total) * 100) : 0,
        score: graded.score100,
        minutes: Math.max(1, Math.round(durationMs / 60000)),
      });
      if (entry) {
        await appendLearningLog(uid, entry, { startDate: (schedule && schedule.start_date) || "" }).catch(() => null);
      }
      clearExamDraft(uid);
      setDraft(null);
      setResultMeta((prev) => (prev ? { ...prev, saved: saved.ok, docId: saved.docId || "" } : prev));
      loadMyExamResults(uid).then((list) => setHistory(list || [])).catch(() => {});
    } catch (e) {
      setError(t("p16.levelExam.loadError"));
      reportUserBlock({ site: "korean-click-flow", action: "result_save", code: e?.code || "level-exam-finish-failed", message: `[level-exam] ${e?.message || "finish_failed"}` });
    } finally {
      setBusy(false);
    }
  }, [exam, uid, schedule, draft, phase, t]);

  const handleAnswer = useCallback((value) => {
    if (!exam) return;
    const q = flat[progress.cursor];
    if (!q) return;
    const next = { ...answers, [q.id]: value };
    setAnswers(next);
    saveExamDraft(uid, {
      attemptId: attemptIdRef.current || String(exam.seed),
      seed: exam.seed,
      level: exam.level,
      answers: next,
      startedAt: startedAtRef.current,
      updatedAt: new Date().toISOString(),
    });
    setSaveNotice(t("p16.levelExam.savedDraft"));
    try { topRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" }); } catch (e) { /* noop */ }
    const p2 = examProgress(exam, next);
    if (p2.done) {
      const startedMs = Date.parse(startedAtRef.current || "");
      const durationMs = startedMs ? Math.max(1000, Date.now() - startedMs) : 1000;
      finishExam(next, durationMs);
    }
  }, [exam, flat, progress.cursor, answers, uid, finishExam, t]);

  const quitAndSave = useCallback(() => {
    // 답은 문항마다 이미 저장되어 있다 — 그만두고 마이페이지로
    navigate("/my-learning");
  }, [navigate]);

  const currentQ = phase === "running" ? flat[progress.cursor] : null;
  const currentAreaIndex = currentQ ? EXAM_AREAS.findIndex((a) => a.id === currentQ.area) : 0;
  const areaMeta = EXAM_AREAS[currentAreaIndex] || EXAM_AREAS[0];

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <SiteHeader />
      <div ref={topRef} className="mx-auto max-w-4xl px-4 py-8 md:py-12">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link to="/my-learning" data-testid="level-exam-back" className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-black text-slate-600 hover:border-indigo-300 hover:text-indigo-700">
            ← {t("p16.levelExam.goMyLearning")}
          </Link>
          <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-black text-indigo-800">📝 2027 · ₩0</span>
        </div>

        <div className="mt-4 text-center">
          <h1 className="text-2xl font-black tracking-tight text-slate-900 md:text-3xl">{t("p16.levelExam.title")}</h1>
          <p className="mt-2 break-keep text-sm font-semibold text-slate-600">{t("p16.levelExam.subtitle")}</p>
        </div>

        {error ? (
          <p data-testid="level-exam-error" className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700">{error}</p>
        ) : null}

        {/* ─────────── 소개 화면 ─────────── */}
        {phase === "intro" ? (
          <div data-testid="level-exam-intro" className="mt-6 space-y-4">
            {loading ? (
              <div className="rounded-3xl border-2 border-indigo-100 bg-white p-6">
                <div className="h-6 w-48 animate-pulse rounded bg-indigo-100" />
                <div className="mt-4 h-28 animate-pulse rounded-2xl bg-slate-100" />
              </div>
            ) : (
              <>
                <div className="rounded-3xl border-2 border-indigo-200 bg-gradient-to-br from-indigo-50 via-white to-sky-50 p-4 shadow-md md:p-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-indigo-600 px-3 py-1 text-xs font-black text-white">{t("p16.levelExam.totalQuestions", { total: EXAM_TOTAL })}</span>
                    <span className="rounded-full bg-white px-3 py-1 text-xs font-black text-indigo-700 ring-1 ring-indigo-200">⏱️ {t("p16.levelExam.duration", { min: EXAM_MINUTES })}</span>
                    <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-700">{t("p16.levelExam.passLine", { score: EXAM_PASS_SCORE })}</span>
                  </div>

                  {/* 6개 영역 안내 */}
                  <div className="mt-4 grid gap-2 sm:grid-cols-2" data-testid="level-exam-areas">
                    {EXAM_AREAS.map((a, i) => (
                      <div key={a.id} className="flex items-start gap-2 rounded-2xl bg-white p-3 ring-1 ring-indigo-100">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-base">{a.emoji}</span>
                        <div className="min-w-0">
                          <p className="text-sm font-black text-slate-800">{i + 1}. {t(a.titleKey)} <span className="ml-1 text-[11px] font-black text-indigo-500">{EXAM_AREA_SIZE}</span></p>
                          <p className="break-keep text-[11.5px] font-bold text-slate-500">{t(a.descKey)}</p>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* 레벨 선택 */}
                  <div className="mt-4">
                    <p className="text-xs font-black text-slate-600">{t("p16.levelExam.levelLabel")}</p>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {[
                        { id: "beginner", emoji: "🌱", key: "p16.levelExam.levelBeginnerDesc" },
                        { id: "intermediate", emoji: "🚀", key: "p16.levelExam.levelIntermediateDesc" },
                      ].map((lv) => (
                        <button
                          key={lv.id}
                          type="button"
                          data-testid={`level-exam-level-${lv.id}`}
                          data-selected={level === lv.id ? "1" : "0"}
                          onClick={() => setLevel(lv.id)}
                          className={`min-h-[64px] rounded-2xl border-2 px-4 py-2 text-left transition ${
                            level === lv.id ? "border-indigo-500 bg-indigo-50 text-indigo-900" : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300"
                          }`}
                        >
                          <span className="text-base font-black">{lv.emoji} {t(lv.id === "intermediate" ? "p15.autoStudy.levelIntermediate" : "p15.autoStudy.levelBeginner")}</span>
                          <span className="mt-0.5 block break-keep text-[11px] font-bold text-slate-500">{t(lv.key)}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 등급 기준 */}
                  <div className="mt-4">
                    <p className="text-xs font-black text-slate-600">{t("p16.levelExam.gradeBandsTitle")}</p>
                    <div className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-6" data-testid="level-exam-grade-bands">
                      {GRADE_BANDS.map((b) => (
                        <div key={b.id} data-testid={`grade-band-${b.id}`} className={`rounded-xl px-2 py-1.5 text-center ring-1 ${b.min >= EXAM_PASS_SCORE ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-slate-50 text-slate-600 ring-slate-200"}`}>
                          <p className="text-xs font-black">{b.id} {t(b.nameKey)}</p>
                          <p className="text-[10.5px] font-bold opacity-80">{b.min}–{b.max}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <ol className="mt-4 space-y-1 rounded-2xl bg-white/70 p-3 text-[12px] font-bold text-slate-600 ring-1 ring-indigo-100">
                    <li>1️⃣ {t("p16.levelExam.rule1")}</li>
                    <li>2️⃣ {t("p16.levelExam.rule2")}</li>
                    <li>3️⃣ {t("p16.levelExam.rule3")}</li>
                  </ol>

                  <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                    {draft ? (
                      <button
                        type="button"
                        data-testid="level-exam-resume"
                        onClick={resumeDraft}
                        disabled={busy}
                        className="flex min-h-[56px] flex-1 items-center justify-center rounded-2xl bg-amber-500 px-6 text-base font-black text-white shadow-md transition hover:bg-amber-600 disabled:opacity-50"
                      >
                        ▶ {t("p16.levelExam.resumeBtn")} · {draft.attemptId ? "" : ""}{t("p16.levelExam.draftFound", { done: Object.keys(draft.answers || {}).length, total: EXAM_TOTAL })}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      data-testid="level-exam-start"
                      onClick={() => startNew(level)}
                      disabled={busy || loading}
                      className={`flex min-h-[56px] flex-1 items-center justify-center rounded-2xl px-6 text-base font-black text-white shadow-md transition disabled:opacity-50 ${draft ? "border-2 border-indigo-300 bg-white text-indigo-700 hover:bg-indigo-50" : "bg-indigo-600 hover:bg-indigo-700"}`}
                    >
                      {draft ? `🔄 ${t("p16.levelExam.restart")}` : `📝 ${t("p16.levelExam.startBtn")}`}
                    </button>
                  </div>
                  <p className="mt-2 break-keep text-center text-[11px] font-bold text-slate-500">{t("p16.levelExam.passCriteria", { score: EXAM_PASS_SCORE })}</p>
                </div>

                {/* 내 응시 기록 */}
                <div className="rounded-3xl border border-slate-200 bg-white p-4 md:p-5">
                  <h2 className="text-base font-black text-slate-800">{t("p16.levelExam.historyTitle")}</h2>
                  {(!history || history.length === 0) ? (
                    <p data-testid="level-exam-history-empty" className="mt-2 text-sm font-bold text-slate-400">{t("p16.levelExam.historyEmpty")}</p>
                  ) : (
                    <ul className="mt-2 space-y-1.5" data-testid="level-exam-history">
                      {history.map((h) => (
                        <li key={h.id} data-testid="level-exam-history-row" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs font-bold text-slate-600">
                          <span>{fmtDateTime(h.finished_at || h.created_at)}</span>
                          <span className={`rounded-full px-2 py-0.5 font-black ${h.passed ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>
                            {h.score100}점 · {h.grade} {h.grade_label}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            )}
          </div>
        ) : null}

        {/* ─────────── 응시 화면 ─────────── */}
        {phase === "running" && exam && currentQ ? (
          <div data-testid="level-exam-running" data-answered={progress.answered} data-total={progress.total} className="mt-6">
            <div className="rounded-3xl border-2 border-indigo-200 bg-white p-4 shadow-sm md:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-black text-slate-600" data-testid="level-exam-progress-text">
                  {t("p16.levelExam.overallProgress", { done: progress.answered + 1, total: progress.total })}
                </span>
                <button type="button" data-testid="level-exam-quit" onClick={quitAndSave} className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-black text-slate-500 hover:border-rose-300 hover:text-rose-600">
                  💾 {t("p16.levelExam.quitSave")}
                </button>
              </div>
              <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-slate-200" data-testid="level-exam-progress-bar">
                <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-sky-400 transition-all" style={{ width: `${Math.round(((progress.answered) / progress.total) * 100)}%` }} />
              </div>
            </div>

            <LevelExamQuestion
              key={currentQ.id}
              q={currentQ}
              areaMeta={areaMeta}
              areaIndex={currentAreaIndex}
              areaCount={EXAM_AREAS.length}
              number={progress.cursor + 1}
              total={progress.total}
              busy={busy}
              onSubmit={handleAnswer}
            />

            {saveNotice ? (
              <p data-testid="level-exam-save-notice" className="mt-3 text-center text-[11px] font-bold text-slate-400">💾 {saveNotice}</p>
            ) : null}
          </div>
        ) : null}

        {/* ─────────── 결과 화면 ─────────── */}
        {phase === "result" && result ? (
          <div data-testid="level-exam-result" data-score={result.score100} data-grade={result.grade.id} data-passed={result.passed ? "1" : "0"} className="mt-6 space-y-4">
            <div className={`rounded-3xl border-2 p-5 text-center shadow-md md:p-8 ${result.passed ? "border-emerald-300 bg-gradient-to-br from-emerald-50 via-white to-sky-50" : "border-amber-300 bg-gradient-to-br from-amber-50 via-white to-rose-50"}`}>
              <p className="text-sm font-black text-slate-600">{t("p16.levelExam.resultTitle")}</p>
              <p className="mt-2 text-6xl font-black tracking-tight text-slate-900" data-testid="level-exam-result-score">{result.score100}<span className="ml-1 text-2xl text-slate-500">/ 100</span></p>
              <p className="mt-2 text-lg font-black text-slate-800" data-testid="level-exam-result-grade">
                {result.grade.id} · {t(result.grade.nameKey)}
              </p>
              <p className={`mt-2 inline-flex rounded-full px-4 py-1.5 text-sm font-black ${result.passed ? "bg-emerald-500 text-white" : "bg-rose-500 text-white"}`} data-testid="level-exam-result-pass">
                {result.passed ? `🎉 ${t("p16.levelExam.resultPass")}` : `💪 ${t("p16.levelExam.resultFail")}`}
              </p>
              <p className="mt-2 break-keep text-xs font-bold text-slate-600">{result.passed ? t("p16.levelExam.resultPassDesc") : t("p16.levelExam.resultFailDesc", { score: EXAM_PASS_SCORE })}</p>
              <p className="mt-1 text-[11px] font-bold text-slate-400">
                {t("p16.levelExam.correctOf", { correct: result.correct, total: result.total })}
                {resultMeta?.durationMs ? ` · ⏱️ ${fmtDuration(resultMeta.durationMs)}` : ""}
              </p>
              <p data-testid="level-exam-result-saved" data-synced={resultMeta?.saved ? "1" : "0"} className="mt-1 text-[11px] font-bold text-slate-400">
                {resultMeta?.saved ? "💾 저장됨 · level_exam_results" : "📱 이 기기에만 표시 (로그인하면 저장돼요)"}
              </p>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-4 md:p-5" data-testid="level-exam-area-results">
              <h2 className="text-base font-black text-slate-800">{t("p16.levelExam.areaResultTitle")}</h2>
              <ul className="mt-3 space-y-2.5">
                {result.areas.map((a) => {
                  const meta = EXAM_AREAS.find((m) => m.id === a.id);
                  return (
                    <li key={a.id} data-testid={`level-exam-area-${a.id}`} data-correct={a.correct} data-total={a.total} className="flex items-center gap-3">
                      <span className="w-28 shrink-0 text-xs font-black text-slate-700 md:w-40">{meta?.emoji} {meta ? t(meta.titleKey) : a.id}</span>
                      <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <div className={`h-full rounded-full ${a.accuracy >= 60 ? "bg-emerald-500" : a.accuracy >= 40 ? "bg-amber-400" : "bg-rose-400"}`} style={{ width: `${a.accuracy}%` }} />
                      </div>
                      <span className="w-20 shrink-0 text-right text-xs font-black text-slate-700">{a.correct}/{a.total} · {a.accuracy}%</span>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <Link to="/my-student-id" data-testid="level-exam-go-student-id" className="flex min-h-[56px] flex-1 items-center justify-center rounded-2xl bg-emerald-600 px-5 text-base font-black text-white shadow-md hover:bg-emerald-700">
                🪪 {t("p16.levelExam.goStudentId")} →
              </Link>
              <button type="button" data-testid="level-exam-retry" onClick={() => startNew(level)} className="flex min-h-[56px] flex-1 items-center justify-center rounded-2xl border-2 border-indigo-300 bg-white px-5 text-base font-black text-indigo-700 hover:bg-indigo-50">
                🔁 {t("p16.levelExam.retry")}
              </button>
              <Link to="/my-learning" className="flex min-h-[56px] flex-1 items-center justify-center rounded-2xl border-2 border-slate-200 bg-white px-5 text-base font-black text-slate-600 hover:bg-slate-50">
                🏠 {t("p16.levelExam.goMyLearning")}
              </Link>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
