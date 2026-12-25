import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { ensureBankKey } from "@/api/migratedBank";
import { getMigratedBank } from "@/api/questions";
import {
  MOCK_BANK_KEYS,
  MOCK_MODES,
  MOCK_SECTION_EMOJI,
  MOCK_SECTION_LABEL_KEYS,
  buildMockExam,
  countMockAnswered,
  countSectionAnswered,
  formatClock,
  gradeMock,
  makeMockAttemptId,
  mockSeed,
  mockTotalQuestions,
  normalizeMockLevel,
  normalizeMockMode,
} from "@/lib/topikMock";
import {
  clearMockDraft,
  loadMyMockResults,
  readLastMockResult,
  readMockDraft,
  saveLastMockResult,
  saveMockDraft,
  saveTopikMockResult,
} from "@/lib/topikMockService";
import { appendLearningLog, loadMyStudySchedule } from "@/lib/autoStudyService";
import { kstDay, normalizeLogEntry } from "@/lib/autoStudy";
import { recordWrongAnswers } from "@/lib/wrongAnswerNotebook";
import { reportUserBlock } from "@/lib/errorReporter";
import TopikMockQuestion from "@/components/topik/TopikMockQuestion";
import TopikMockOmr from "@/components/topik/TopikMockOmr";
import TopikMockResult from "@/components/topik/TopikMockResult";

const SOUND_SAMPLE_KO = "안녕하세요. 토픽 모의고사 소리 확인입니다.";
const OMR_TRY_QUESTION_KO = "‘사과’는 무엇입니까?";
const OMR_TRY_OPTIONS_KO = ["과일", "채소", "고기", "빵"];

async function loadMockBanks() {
  await Promise.all(MOCK_BANK_KEYS.map((k) => ensureBankKey(k)));
  return {
    listening: getMigratedBank("listening") || {},
    fill_blank: getMigratedBank("fill_blank") || {},
    sentence_order: getMigratedBank("sentence_order") || {},
  };
}

function koreanVoice() {
  if (typeof window === "undefined" || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  return voices.find((v) => /^ko[-_]KR/i.test(v.lang)) || voices.find((v) => /^ko/i.test(v.lang)) || null;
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

/**
 * 🏛️ TOPIK 실전 모의 시험장 (#/topik-mock) — ₩0 (외부 유료 AI·API 호출 없음)
 *   소개(+ 1장 따라하기 패널) → 응시(교시별 카운트다운·OMR 답안지 점프·중간 저장·이어 풀기) → 결과 리포트
 *   · TOPIK I  : 듣기 30/40분 + 읽기 40/60분 = 100분 / 200점
 *   · TOPIK II : 듣기 50/60분 + 읽기 50/70분 + 쓰기 4/50분 = 180분 / 300점
 *   · 하프 진단: TOPIK I(듣기 10+읽기 10, 25분) / TOPIK II(듣기 10+읽기 10+쓰기 2, 30분) → 환산 추정치
 */
export default function TopikMockPage() {
  const { user, isAuthenticated } = useAuth();
  const { t } = useI18n();
  const [searchParams] = useSearchParams();
  const uid = isAuthenticated ? user?.id || "" : "";

  const [phase, setPhase] = useState("intro"); // intro | running | result
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [schedule, setSchedule] = useState(null);
  const [draft, setDraft] = useState(null);
  const [history, setHistory] = useState([]);
  const [level, setLevel] = useState("topik1");
  const [mode, setMode] = useState("full");

  // 따라하기 패널
  const [guideOpen, setGuideOpen] = useState(true);
  const [soundState, setSoundState] = useState("idle"); // idle | ok | fail
  const [omrTryOpen, setOmrTryOpen] = useState(false);
  const [omrTryPick, setOmrTryPick] = useState(-1);

  // 응시 상태
  const [exam, setExam] = useState(null);
  const [answers, setAnswers] = useState({});
  const [self, setSelf] = useState({});
  const [sectionIndex, setSectionIndex] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingSec, setRemainingSec] = useState(0);
  const [plays, setPlays] = useState({});
  const [timeUpNotice, setTimeUpNotice] = useState("");
  const [omrSheetOpen, setOmrSheetOpen] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);

  // 결과
  const [result, setResult] = useState(null);
  const [resultMeta, setResultMeta] = useState(null);
  const [resultSelf, setResultSelf] = useState({});
  const [resultAnswers, setResultAnswers] = useState({});

  const banksRef = useRef(null);
  const startedAtRef = useRef("");
  const attemptIdRef = useRef("");
  const submittingRef = useRef(false);
  const answersRef = useRef({});
  const selfRef = useRef({});
  const topRef = useRef(null);

  useEffect(() => { answersRef.current = answers; }, [answers]);
  useEffect(() => { selfRef.current = self; }, [self]);

  useEffect(() => {
    if (searchParams.get("guide") === "1") setGuideOpen(true);
  }, [searchParams]);

  /* ── 소개 화면 데이터 ── */
  const loadIntro = useCallback(async () => {
    setLoading(true);
    try {
      const [s, list] = await Promise.all([loadMyStudySchedule(uid), loadMyMockResults(uid)]);
      setSchedule(s);
      const localLast = readLastMockResult(uid);
      if (list && list.length) setHistory(list);
      else if (localLast) setHistory([{ ...localLast, id: "local-last", finishedAt: localLast.finishedAt }]);
      else setHistory([]);
      const d = readMockDraft(uid);
      setDraft(d);
    } catch (e) {
      setHistory([]);
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useEffect(() => { loadIntro(); }, [loadIntro]);

  const ensureBanks = useCallback(async () => {
    if (banksRef.current) return banksRef.current;
    const b = await loadMockBanks();
    banksRef.current = b;
    return b;
  }, []);

  /* ── 시험 시작 ── */
  const startNew = useCallback(async (lvl, md) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const banks = await ensureBanks();
      const L = normalizeMockLevel(lvl);
      const M = normalizeMockMode(md);
      const attemptId = makeMockAttemptId();
      const seed = mockSeed(uid, attemptId);
      const ex = buildMockExam({ level: L, mode: M, seed, banks });
      const want = mockTotalQuestions(L, M);
      const got = ex.sections.reduce((s, x) => s + x.questions.length, 0);
      if (got !== want) throw new Error(`question_count ${got}/${want}`);
      const startedAt = new Date().toISOString();
      startedAtRef.current = startedAt;
      attemptIdRef.current = attemptId;
      submittingRef.current = false;
      setExam(ex);
      setAnswers({});
      setSelf({});
      setPlays({});
      setSectionIndex(0);
      setCurrentIndex(0);
      setRemainingSec(ex.sections[0].minutes * 60);
      setTimeUpNotice("");
      setConfirmSubmit(false);
      setOmrSheetOpen(false);
      setResult(null);
      setResultMeta(null);
      setPhase("running");
      saveMockDraft(uid, {
        attemptId, seed, level: L, mode: M, answers: {}, self: {}, sectionIndex: 0,
        remainingSec: ex.sections[0].minutes * 60, startedAt,
      });
      window.scrollTo?.(0, 0);
    } catch (e) {
      setError(t("p17.topikMock.loadError"));
      reportUserBlock({ site: "malmun", action: "game_start", code: e?.code || "topik-mock-start-failed", message: `[topik-mock] ${e?.message || "start_failed"}` });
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
      const ex = buildMockExam({ level: draft.level, mode: draft.mode, seed: draft.seed, banks });
      startedAtRef.current = draft.startedAt || new Date().toISOString();
      attemptIdRef.current = draft.attemptId;
      const si = Math.max(0, Math.min(ex.sections.length - 1, Number(draft.sectionIndex) || 0));
      const sec = ex.sections[si];
      const nextAnswers = draft.answers || {};
      const nextSelf = draft.self || {};
      let ci = 0;
      const qs = sec.questions || [];
      const firstTodo = qs.findIndex((q) => {
        const v = nextAnswers[q.id];
        if (q.kind === "writing") return !String(v || "").trim();
        if (q.kind === "order") return !(Array.isArray(v) && v.length);
        return v === undefined || v === null || String(v) === "";
      });
      if (firstTodo >= 0) ci = firstTodo;
      submittingRef.current = false;
      setExam(ex);
      setAnswers(nextAnswers);
      setSelf(nextSelf);
      setPlays({});
      setSectionIndex(si);
      setCurrentIndex(ci);
      setRemainingSec(draft.remainingSec > 0 ? draft.remainingSec : sec.minutes * 60);
      setTimeUpNotice("");
      setConfirmSubmit(false);
      setOmrSheetOpen(false);
      setResult(null);
      setResultMeta(null);
      setPhase("running");
      window.scrollTo?.(0, 0);
    } catch (e) {
      setError(t("p17.topikMock.loadError"));
      reportUserBlock({ site: "malmun", action: "game_start", code: e?.code || "topik-mock-resume-failed", message: `[topik-mock] ${e?.message || "resume_failed"}` });
    } finally {
      setBusy(false);
    }
  }, [busy, draft, ensureBanks, t]);

  /* ── 응시: 초안 자동 저장 ── */
  useEffect(() => {
    if (phase !== "running" || !exam) return;
    saveMockDraft(uid, {
      attemptId: attemptIdRef.current,
      seed: exam.seed,
      level: exam.level,
      mode: exam.mode,
      answers,
      self,
      sectionIndex,
      remainingSec,
      startedAt: startedAtRef.current,
    });
  }, [phase, exam, answers, self, sectionIndex, remainingSec, uid]);

  /* ── 응시: 카운트다운 ── */
  useEffect(() => {
    if (phase !== "running" || !exam) return undefined;
    const id = setInterval(() => setRemainingSec((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearInterval(id);
  }, [phase, exam, sectionIndex]);

  /* ── 제출 ── */
  const finishExam = useCallback(async (finalAnswers, finalSelf) => {
    if (!exam || submittingRef.current) return;
    submittingRef.current = true;
    setBusy(true);
    setConfirmSubmit(false);
    setOmrSheetOpen(false);
    try {
      const graded = gradeMock(exam, finalAnswers, finalSelf);
      const finishedAt = new Date().toISOString();
      const startedAt = startedAtRef.current || finishedAt;
      const startedMs = Date.parse(startedAt) || Date.now();
      const durationMs = Math.max(1000, Date.now() - startedMs);
      const attemptId = attemptIdRef.current || String(exam.seed);
      setResult(graded);
      setResultAnswers(finalAnswers);
      setResultSelf(finalSelf);
      setResultMeta({ attemptId, startedAt, finishedAt, durationMs, saved: null, wrongSaved: 0 });
      setPhase("result");
      window.scrollTo?.(0, 0);

      // 오답노트 자동 저장 (기존 시스템 재사용 · 기기 localStorage)
      const wrongRecords = graded.wrong.map((w) => ({
        prompt: [w.prompt, w.passage].filter(Boolean).join(" ").slice(0, 240),
        userAnswer: w.userAnswer || t("p17.topikMock.unanswered"),
        correctAnswer: w.correctAnswer,
        isCorrect: false,
        explanation: w.why,
        options: w.options || [],
      }));
      let wrongSaved = 0;
      try {
        if (wrongRecords.length) {
          recordWrongAnswers(wrongRecords, { gameType: "topik_mock" });
          wrongSaved = wrongRecords.length;
        }
      } catch (e) { /* 오답노트 실패해도 결과는 그대로 */ }

      // learning_logs 자동 합산 — topik:{attemptId}
      const objective = graded.sections.filter((s) => s.id !== "writing");
      const objTotal = objective.reduce((s, x) => s + x.total, 0);
      const objCorrect = objective.reduce((s, x) => s + x.correct, 0);
      const wrongItems = graded.wrong
        .slice(0, 5)
        .map((w) => {
          const base = { id: w.id, prompt: [w.prompt, w.passage].filter(Boolean).join(" ").slice(0, 200), answer: w.correctAnswer };
          if (w.kind === "order") return { ...base, type: "order", tokens: w.tokens.slice(0, 8), correctOrder: w.correctOrder.slice(0, 8) };
          if (w.options && w.options.length) return { ...base, type: "choice", options: w.options.slice(0, 4) };
          return null;
        })
        .filter(Boolean);
      const entry = normalizeLogEntry({
        id: `topik:${attemptId}`,
        at: finishedAt,
        date: kstDay(Date.parse(finishedAt) || Date.now()),
        source: "game",
        game: "topik_mock",
        level: exam.level === "topik1" ? "beginner" : "intermediate",
        total: objTotal,
        correct: objCorrect,
        accuracy: objTotal ? Math.round((objCorrect / objTotal) * 100) : 0,
        score: graded.percent,
        minutes: Math.max(1, Math.round(durationMs / 60000)),
        wrong: wrongItems,
      });
      if (entry) {
        await appendLearningLog(uid, entry, { startDate: (schedule && schedule.start_date) || "" }).catch(() => null);
      }

      // 응시 기록 저장 — topik_mock_results/{uid}_{timestamp} (로그인 시)
      let saved = null;
      if (uid) {
        saved = await saveTopikMockResult(uid, graded, { attemptId, startedAt, finishedAt, durationMs });
        if (saved && saved.ok === false) {
          reportUserBlock({ site: "malmun", action: "result_save", code: saved.error || "topik-mock-save-failed", message: "[topik-mock] result save failed" });
        }
      }
      saveLastMockResult(uid, {
        level: exam.level,
        mode: exam.mode,
        totalScore: graded.totalScore,
        maxScore: graded.maxScore,
        grade: graded.grade.grade || "",
        passed: graded.grade.passed,
        nextGrade: graded.grade.nextGrade || "",
        shortfall: graded.grade.shortfall || 0,
        finishedAt,
      });
      clearMockDraft(uid);
      setDraft(null);
      setResultMeta((prev) => (prev ? { ...prev, saved: !!(saved && saved.ok), docId: (saved && saved.docId) || "", wrongSaved } : prev));
      loadMyMockResults(uid).then((list) => setHistory(list && list.length ? list : [])).catch(() => {});
    } catch (e) {
      setError(t("p17.topikMock.loadError"));
      reportUserBlock({ site: "malmun", action: "result_save", code: e?.code || "topik-mock-finish-failed", message: `[topik-mock] ${e?.message || "finish_failed"}` });
    } finally {
      setBusy(false);
    }
  }, [exam, uid, schedule, t]);

  /* ── 응시: 시간 종료 → 자동 다음 교시 / 최종 제출 ── */
  useEffect(() => {
    if (phase !== "running" || !exam) return;
    if (remainingSec > 0) return;
    if (submittingRef.current) return;
    const sec = exam.sections[sectionIndex];
    if (!sec) return;
    const nextIdx = sectionIndex + 1;
    if (nextIdx < exam.sections.length) {
      setSectionIndex(nextIdx);
      setCurrentIndex(0);
      setRemainingSec(exam.sections[nextIdx].minutes * 60);
      setTimeUpNotice("p17.topikMock.timeUpNext");
      setOmrSheetOpen(false);
    } else {
      setTimeUpNotice("p17.topikMock.timeUpSubmit");
      finishExam(answersRef.current, selfRef.current);
    }
  }, [remainingSec, phase, exam, sectionIndex, finishExam]);

  const sec = exam?.sections?.[sectionIndex] || null;
  const secQs = sec?.questions || [];
  const curQ = phase === "running" ? secQs[currentIndex] : null;
  const overall = useMemo(() => (exam ? countMockAnswered(exam, answers) : { total: 0, answered: 0, unanswered: 0 }), [exam, answers]);
  const secCount = useMemo(() => (sec ? countSectionAnswered(sec, answers) : { total: 0, answered: 0, unanswered: 0 }), [sec, answers]);

  const handleAnswer = useCallback((value) => {
    if (!curQ) return;
    setAnswers((prev) => ({ ...prev, [curQ.id]: value }));
  }, [curQ]);

  const goSection = useCallback((idx) => {
    if (!exam) return;
    const n = Math.max(0, Math.min(exam.sections.length - 1, idx));
    setSectionIndex(n);
    setCurrentIndex(0);
    setRemainingSec(exam.sections[n].minutes * 60);
    setTimeUpNotice("");
    setConfirmSubmit(false);
    setOmrSheetOpen(false);
    window.scrollTo?.(0, 0);
  }, [exam]);

  const handleNext = useCallback(() => {
    if (!exam || !sec) return;
    if (currentIndex < secQs.length - 1) {
      setCurrentIndex(currentIndex + 1);
      window.scrollTo?.(0, 0);
      return;
    }
    if (sectionIndex < exam.sections.length - 1) {
      goSection(sectionIndex + 1);
      return;
    }
    // 마지막 교시 마지막 문제 → 제출
    const { unanswered } = countMockAnswered(exam, answers);
    if (unanswered > 0) setConfirmSubmit(true);
    else finishExam(answers, self);
  }, [exam, sec, secQs.length, currentIndex, sectionIndex, answers, self, goSection, finishExam]);

  const handlePrev = useCallback(() => {
    if (currentIndex > 0) {
      setCurrentIndex(currentIndex - 1);
      window.scrollTo?.(0, 0);
    }
  }, [currentIndex]);

  const askSubmit = useCallback(() => {
    if (!exam) return;
    const { unanswered } = countMockAnswered(exam, answers);
    if (unanswered > 0) setConfirmSubmit(true);
    else finishExam(answers, self);
  }, [exam, answers, self, finishExam]);

  const quitAndSave = useCallback(() => {
    // 답은 문제마다 이미 저장되어 있다 — 그만두고 마이페이지로
    window.location.hash = "#/my-learning";
  }, []);

  /* ── 결과: 쓰기 자기평가 변경 → 즉시 재채점 (+ 저장된 결과·마지막 기록도 최신 점수로 갱신) ── */
  const handleSelfChange = useCallback((qid, lvl) => {
    if (!exam) return;
    const next = { ...resultSelf, [qid]: lvl };
    setResultSelf(next);
    const regraded = gradeMock(exam, resultAnswers, next);
    setResult(regraded);
    const meta = resultMeta;
    saveLastMockResult(uid, {
      level: exam.level,
      mode: exam.mode,
      totalScore: regraded.totalScore,
      maxScore: regraded.maxScore,
      grade: regraded.grade.grade || "",
      passed: regraded.grade.passed,
      nextGrade: regraded.grade.nextGrade || "",
      shortfall: regraded.grade.shortfall || 0,
      finishedAt: (meta && meta.finishedAt) || undefined,
    });
    if (uid && meta && meta.attemptId && meta.finishedAt) {
      saveTopikMockResult(uid, regraded, {
        attemptId: meta.attemptId,
        startedAt: meta.startedAt,
        finishedAt: meta.finishedAt,
        durationMs: meta.durationMs,
      })
        .then((saved) => {
          if (saved && saved.ok) setResultMeta((p) => (p ? { ...p, saved: true, docId: saved.docId || p.docId } : p));
          else if (saved && saved.ok === false) {
            reportUserBlock({ site: "malmun", action: "result_save", code: saved.error || "topik-mock-regrade-save-failed", message: "[topik-mock] regrade save failed" });
          }
        })
        .catch(() => null);
    }
  }, [exam, resultAnswers, resultSelf, resultMeta, uid]);

  /* ── 소리 확인 (따라하기 1단계) ── */
  const speakSample = useCallback(() => {
    const supported = typeof window !== "undefined" && !!window.speechSynthesis && typeof window.SpeechSynthesisUtterance === "function";
    if (!supported) { setSoundState("fail"); return; }
    try {
      window.speechSynthesis.cancel();
      const u = new window.SpeechSynthesisUtterance(SOUND_SAMPLE_KO);
      u.lang = "ko-KR";
      u.rate = 0.95;
      const v = koreanVoice();
      if (v) u.voice = v;
      u.onerror = () => setSoundState("fail");
      window.speechSynthesis.speak(u);
      setSoundState("ok");
    } catch (e) {
      setSoundState("fail");
    }
  }, []);

  const draftAnswered = useMemo(() => {
    if (!draft) return 0;
    return Object.values(draft.answers || {}).filter((v) => (Array.isArray(v) ? v.length > 0 : String(v ?? "").trim() !== "")).length;
  }, [draft]);

  const gradeText = useCallback((g) => {
    const m = /^([1-6])급$/.exec(String(g || ""));
    return m ? t(`p17.topikMock.grade${m[1]}`) : String(g || "");
  }, [t]);

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <SiteHeader />
      <div ref={topRef} className="mx-auto max-w-5xl px-3 py-6 md:px-4 md:py-10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link to="/my-learning" data-testid="topik-back" className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-black text-slate-600 hover:border-indigo-300 hover:text-indigo-700">
            ← {t("p17.topikMock.goMyLearning")}
          </Link>
          <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-black text-indigo-800">🏛️ TOPIK · ₩0</span>
        </div>

        <div className="mt-4 text-center">
          <h1 className="text-2xl font-black tracking-tight text-slate-900 md:text-3xl">🏛️ {t("p17.topikMock.title")}</h1>
          <p className="mx-auto mt-2 max-w-2xl break-keep text-sm font-semibold text-slate-600">{t("p17.topikMock.subtitle")}</p>
        </div>

        {error ? (
          <p data-testid="topik-error" className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700">{error}</p>
        ) : null}

        {/* ═══════════════ 소개 화면 ═══════════════ */}
        {phase === "intro" ? (
          <div data-testid="topik-intro" className="mt-6 space-y-4">
            {/* 1장짜리 따라하기 안내 패널 */}
            <section data-testid="topik-guide-panel" data-open={guideOpen ? "1" : "0"} className="rounded-3xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 via-white to-sky-50 p-4 shadow-md md:p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-black text-slate-900 md:text-lg">👣 {t("p17.topikMock.guideTitle")}</h2>
                <button
                  type="button"
                  data-testid="guide-toggle"
                  onClick={() => setGuideOpen((v) => !v)}
                  className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-black text-slate-600 hover:border-indigo-300 hover:text-indigo-700"
                >
                  {guideOpen ? t("p17.topikMock.guideCollapse") : t("p17.topikMock.guideOpen")}
                </button>
              </div>

              {guideOpen ? (
                <ol className="mt-3 space-y-2.5">
                  {/* ① 소리 확인 */}
                  <li data-testid="guide-step-1" data-done={soundState !== "idle" ? "1" : "0"} className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
                    <div className="flex items-start gap-2.5">
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-black ring-4 ${soundState !== "idle" ? "bg-emerald-500 text-white ring-emerald-100" : "bg-amber-400 text-amber-950 ring-amber-100"}`}>1</span>
                      <div className="min-w-0 flex-1">
                        <p className="break-keep text-[13.5px] font-black text-slate-900">{t("p17.topikMock.guideStep1")}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            data-testid="sound-check-btn"
                            onClick={speakSample}
                            className="min-h-[48px] rounded-2xl bg-sky-600 px-4 text-sm font-black text-white shadow-sm hover:bg-sky-700"
                          >
                            🔊 {t("p17.topikMock.soundCheckBtn")}
                          </button>
                          {soundState !== "idle" ? (
                            <span data-testid="sound-check-status" data-state={soundState} className={`break-keep text-[12px] font-black ${soundState === "ok" ? "text-emerald-700" : "text-amber-700"}`}>
                              {soundState === "ok" ? `✅ ${t("p17.topikMock.soundCheckOk")}` : `⚠️ ${t("p17.topikMock.soundCheckFail")}`}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </li>

                  {/* ② OMR 눌러보기 (체험 1칸) */}
                  <li data-testid="guide-step-2" data-done={omrTryPick >= 0 ? "1" : "0"} className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
                    <div className="flex items-start gap-2.5">
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-black ring-4 ${omrTryPick >= 0 ? "bg-emerald-500 text-white ring-emerald-100" : "bg-indigo-500 text-white ring-indigo-100"}`}>2</span>
                      <div className="min-w-0 flex-1">
                        <p className="break-keep text-[13.5px] font-black text-slate-900">{t("p17.topikMock.guideStep2")}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            data-testid="omr-try-btn"
                            onClick={() => setOmrTryOpen(true)}
                            className="min-h-[48px] rounded-2xl bg-indigo-600 px-4 text-sm font-black text-white shadow-sm hover:bg-indigo-700"
                          >
                            ⭕ {t("p17.topikMock.omrTryBtn")}
                          </button>
                        </div>
                        {omrTryOpen ? (
                          <div data-testid="omr-try-box" className="mt-2 rounded-2xl bg-indigo-50/70 p-3 ring-1 ring-indigo-200">
                            <p data-testid="omr-try-question" className="text-[13.5px] font-black text-slate-900" dir="auto">{OMR_TRY_QUESTION_KO}</p>
                            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                              {OMR_TRY_OPTIONS_KO.map((opt, i) => (
                                <button
                                  key={opt}
                                  type="button"
                                  data-testid="omr-try-option"
                                  data-index={i}
                                  data-selected={omrTryPick === i ? "1" : "0"}
                                  onClick={() => setOmrTryPick(i)}
                                  className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border-2 px-2 text-sm font-black transition ${
                                    omrTryPick === i ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-200 bg-white text-slate-800 hover:border-indigo-400"
                                  }`}
                                >
                                  <span>{["①", "②", "③", "④"][i]}</span>
                                  <span dir="auto">{opt}</span>
                                </button>
                              ))}
                            </div>
                            {omrTryPick >= 0 ? (
                              <p data-testid="omr-try-status" className="mt-2 break-keep text-[12px] font-black text-emerald-700">✅ {t("p17.topikMock.omrTrySuccess")}</p>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </li>

                  {/* ③ 시험 시작하기 */}
                  <li data-testid="guide-step-3" data-done={soundState !== "idle" && omrTryPick >= 0 ? "1" : "0"} className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
                    <div className="flex items-start gap-2.5">
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-black ring-4 ${soundState !== "idle" && omrTryPick >= 0 ? "bg-emerald-500 text-white ring-emerald-100" : "bg-emerald-500 text-white ring-emerald-100"}`}>3</span>
                      <div className="min-w-0 flex-1">
                        <p className="break-keep text-[13.5px] font-black text-slate-900">{t("p17.topikMock.guideStep3")}</p>
                        {soundState !== "idle" && omrTryPick >= 0 ? (
                          <p data-testid="guide-ready" className="mt-1 text-[12px] font-black text-emerald-700">🎉 {t("p17.topikMock.guideReady")}</p>
                        ) : null}
                      </div>
                    </div>
                  </li>
                </ol>
              ) : null}
            </section>

            {/* 시험 고르기 */}
            <section className="rounded-3xl border-2 border-indigo-200 bg-white p-4 shadow-sm md:p-6">
              {/* ① 급수 */}
              <p className="text-xs font-black text-slate-600">{t("p17.topikMock.levelLabel")}</p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {MOCK_MODES && ["topik1", "topik2"].map((id) => {
                  const isSel = level === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      data-testid={`mock-level-${id}`}
                      data-selected={isSel ? "1" : "0"}
                      onClick={() => setLevel(id)}
                      className={`min-h-[68px] rounded-2xl border-2 px-4 py-2.5 text-left transition ${
                        isSel ? "border-indigo-500 bg-indigo-50 text-indigo-950 shadow-md" : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300"
                      }`}
                    >
                      <span className="text-base font-black">{t(id === "topik1" ? "p17.topikMock.level1Title" : "p17.topikMock.level2Title")}</span>
                      <span className="mt-0.5 block break-keep text-[11.5px] font-bold text-slate-500">
                        {t(mode === "half" ? (id === "topik1" ? "p17.topikMock.level1HalfDesc" : "p17.topikMock.level2HalfDesc") : (id === "topik1" ? "p17.topikMock.level1Desc" : "p17.topikMock.level2Desc"))}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* 수준 참고 한 줄 — 공식 인증·기출 사칭 금지, '참고 수준' 명시 */}
              <div data-testid="mock-level-guide" data-level={level} className="mt-2 rounded-xl bg-indigo-50 px-3 py-2 ring-1 ring-indigo-100">
                <p className="break-keep text-[11.5px] font-black text-indigo-800">
                  📏 {t(level === "topik1" ? "p17.topikMock.level1Guide" : "p17.topikMock.level2Guide")}
                </p>
                <p className="mt-0.5 break-keep text-[10.5px] font-bold text-slate-500">{t("p17.topikMock.levelGuideNote")}</p>
              </div>

              {/* ② 모드 */}
              <p className="mt-4 text-xs font-black text-slate-600">{t("p17.topikMock.modeLabel")}</p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {MOCK_MODES.map((m) => {
                  const isSel = mode === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      data-testid={`mock-mode-${m}`}
                      data-selected={isSel ? "1" : "0"}
                      onClick={() => setMode(m)}
                      className={`min-h-[68px] rounded-2xl border-2 px-4 py-2.5 text-left transition ${
                        isSel
                          ? m === "full" ? "border-emerald-500 bg-emerald-50 text-emerald-950 shadow-md" : "border-amber-500 bg-amber-50 text-amber-950 shadow-md"
                          : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300"
                      }`}
                    >
                      <span className="text-base font-black">{t(m === "full" ? "p17.topikMock.fullTitle" : "p17.topikMock.halfTitle")}</span>
                      <span className="mt-0.5 block break-keep text-[11.5px] font-bold text-slate-500">{t(m === "full" ? "p17.topikMock.fullDesc" : "p17.topikMock.halfDesc")}</span>
                    </button>
                  );
                })}
              </div>
              {mode === "half" ? (
                <p data-testid="half-note" className="mt-2 break-keep rounded-xl bg-amber-100 px-3 py-2 text-[11.5px] font-black text-amber-900">
                  ⚡ {t("p17.topikMock.halfNote")}
                </p>
              ) : null}

              {/* 급수 기준 */}
              <div className="mt-4 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200" data-testid="mock-grade-bands">
                <p className="text-[11.5px] font-black text-slate-600">{t("p17.topikMock.gradeBandTitle")}</p>
                <p className="mt-1 break-keep text-[12.5px] font-black text-indigo-800">{t(level === "topik1" ? "p17.topikMock.bandsTopik1" : "p17.topikMock.bandsTopik2")}</p>
              </div>

              <ol className="mt-3 space-y-1 rounded-2xl bg-white p-2 text-[11.5px] font-bold text-slate-600">
                <li>1️⃣ {t("p17.topikMock.rule1")}</li>
                <li>2️⃣ {t("p17.topikMock.rule2")}</li>
                <li>3️⃣ {t("p17.topikMock.rule3")}</li>
              </ol>

              {/* 시작 / 이어 풀기 */}
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                {draft ? (
                  <button
                    type="button"
                    data-testid="topik-resume"
                    onClick={resumeDraft}
                    disabled={busy}
                    className="flex min-h-[60px] flex-1 items-center justify-center rounded-2xl bg-amber-500 px-5 text-base font-black text-white shadow-md transition hover:bg-amber-600 disabled:opacity-50"
                  >
                    ▶ {t("p17.topikMock.resumeBtn")} · {t("p17.topikMock.draftFound", { done: draftAnswered, total: mockTotalQuestions(draft.level, draft.mode) })}
                  </button>
                ) : null}
                <button
                  type="button"
                  data-testid="topik-start"
                  onClick={() => startNew(level, mode)}
                  disabled={busy || loading}
                  className={`flex min-h-[60px] flex-1 items-center justify-center rounded-2xl px-5 text-base font-black shadow-md transition disabled:opacity-50 ${
                    draft ? "border-2 border-indigo-300 bg-white text-indigo-700 hover:bg-indigo-50" : "bg-indigo-600 text-white hover:bg-indigo-700"
                  }`}
                >
                  {busy ? `⏳ ${t("p17.topikMock.preparing")}` : draft ? `🔄 ${t("p17.topikMock.restartBtn")}` : `🏛️ ${t("p17.topikMock.startBtn")}`}
                </button>
              </div>
              {!isAuthenticated ? (
                <p data-testid="guest-note" className="mt-2 break-keep text-center text-[11px] font-bold text-slate-400">{t("p17.topikMock.guestNote")}</p>
              ) : null}
            </section>

            {/* 내 응시 기록 */}
            <section className="rounded-3xl border border-slate-200 bg-white p-4 md:p-5">
              <h2 className="text-base font-black text-slate-800">{t("p17.topikMock.historyTitle")}</h2>
              {(!history || history.length === 0) ? (
                <p data-testid="topik-history-empty" className="mt-2 text-sm font-bold text-slate-400">{t("p17.topikMock.historyEmpty")}</p>
              ) : (
                <ul className="mt-2 space-y-1.5" data-testid="topik-history">
                  {history.slice(0, 8).map((h, i) => (
                    <li key={h.id || i} data-testid="topik-history-row" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs font-bold text-slate-600">
                      <span>{fmtDateTime(h.finishedAt || h.createdAt)} · {String(h.level || "").toUpperCase()} · {h.mode === "half" ? t("p17.topikMock.halfTitle") : t("p17.topikMock.fullTitle")}</span>
                      <span className={`rounded-full px-2 py-0.5 font-black ${h.passed ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>
                        {h.totalScore}/{h.maxScore} · {h.grade ? gradeText(h.grade) : t("p17.topikMock.failGrade")}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        ) : null}

        {/* ═══════════════ 응시 화면 ═══════════════ */}
        {phase === "running" && exam && sec && curQ ? (
          <div
            data-testid="topik-running"
            data-level={exam.level}
            data-mode={exam.mode}
            data-section-index={sectionIndex}
            data-section={sec.id}
            data-current-index={currentIndex}
            data-answered={overall.answered}
            data-total={overall.total}
            className="mt-5"
          >
            {/* 상단 교시 바 — 카운트다운 타이머 */}
            <div className="sticky top-[64px] z-30 -mx-3 mb-3 border-y border-indigo-100 bg-white/95 px-3 py-2 shadow-sm backdrop-blur md:-mx-4 md:px-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="rounded-full bg-indigo-600 px-2.5 py-1 text-[11px] font-black text-white" data-testid="topik-section-label">
                    {t("p17.topikMock.sectionPrefix", { n: sectionIndex + 1 })} · {MOCK_SECTION_EMOJI[sec.id]} {t(MOCK_SECTION_LABEL_KEYS[sec.id])}
                  </span>
                  <span className="truncate text-[11px] font-black text-slate-500">
                    {String(exam.level).toUpperCase()} · {exam.mode === "half" ? t("p17.topikMock.halfTitle") : t("p17.topikMock.fullTitle")}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div data-testid="topik-timer" data-seconds={remainingSec} data-section={sec.id} className={`rounded-xl px-3 py-1 text-base font-black tabular-nums ${remainingSec <= 60 ? "bg-rose-100 text-rose-700" : "bg-slate-900 text-white"}`}>
                    ⏱️ {formatClock(remainingSec)}
                  </div>
                  <button
                    type="button"
                    data-testid="topik-quit"
                    onClick={quitAndSave}
                    className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-black text-slate-500 hover:border-rose-300 hover:text-rose-600"
                  >
                    💾 {t("p17.topikMock.quitSave")}
                  </button>
                </div>
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
                  <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-sky-400 transition-all" style={{ width: `${secCount.total ? Math.round((secCount.answered / secCount.total) * 100) : 0}%` }} />
                </div>
                <span className="text-[11px] font-black text-slate-500" data-testid="topik-progress-text">{secCount.answered}/{secCount.total}</span>
              </div>
            </div>

            {timeUpNotice ? (
              <p data-testid="topik-timeup-notice" className="mb-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm font-black text-amber-800">
                ⏰ {t(timeUpNotice)}
              </p>
            ) : null}

            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_270px]">
              <div className="min-w-0">
                <TopikMockQuestion
                  key={curQ.id}
                  q={curQ}
                  number={currentIndex + 1}
                  total={secQs.length}
                  value={answers[curQ.id]}
                  onChange={handleAnswer}
                  plays={plays[curQ.id] || 0}
                  onPlay={() => setPlays((prev) => ({ ...prev, [curQ.id]: (prev[curQ.id] || 0) + 1 }))}
                />

                {confirmSubmit ? (
                  <div data-testid="topik-submit-confirm" className="mt-4 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-center">
                    <p className="text-sm font-black text-amber-900">{t("p17.topikMock.submitConfirm", { n: overall.unanswered })}</p>
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <button type="button" data-testid="topik-submit-ok" onClick={() => finishExam(answers, self)} disabled={busy} className="min-h-[52px] flex-1 rounded-2xl bg-indigo-600 px-4 text-base font-black text-white hover:bg-indigo-700 disabled:opacity-50">
                        ✅ {t("p17.topikMock.submitConfirmOk")}
                      </button>
                      <button type="button" data-testid="topik-submit-cancel" onClick={() => setConfirmSubmit(false)} className="min-h-[52px] flex-1 rounded-2xl border-2 border-slate-300 bg-white px-4 text-base font-black text-slate-700">
                        ↩ {t("p17.topikMock.submitConfirmCancel")}
                      </button>
                    </div>
                  </div>
                ) : null}

                {/* 이전 / 다음 / 제출 */}
                <div className="mt-4 flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="topik-prev"
                    onClick={handlePrev}
                    disabled={currentIndex === 0}
                    className="min-h-[56px] rounded-2xl border-2 border-slate-200 bg-white px-4 text-sm font-black text-slate-700 disabled:opacity-40"
                  >
                    ← {t("p17.topikMock.prevBtn")}
                  </button>
                  <button
                    type="button"
                    data-testid="topik-next"
                    onClick={handleNext}
                    disabled={busy}
                    className={`min-h-[56px] flex-1 rounded-2xl px-4 text-base font-black text-white shadow-md transition disabled:opacity-50 ${
                      currentIndex === secQs.length - 1 && sectionIndex === exam.sections.length - 1 ? "bg-emerald-600 hover:bg-emerald-700" : "bg-indigo-600 hover:bg-indigo-700"
                    }`}
                  >
                    {currentIndex < secQs.length - 1
                      ? `${t("p17.topikMock.nextBtn")} →`
                      : sectionIndex < exam.sections.length - 1
                        ? `${t("p17.topikMock.nextSectionBtn")} →`
                        : `🏁 ${t("p17.topikMock.submitBtn")}`}
                  </button>
                </div>
                {secCount.unanswered === 0 && currentIndex < secQs.length - 1 ? (
                  <p className="mt-2 text-center text-[11.5px] font-black text-emerald-600">✅ {t("p17.topikMock.allAnswered")}</p>
                ) : null}

                {/* 모바일: OMR 답안지 토글 */}
                <div className="mt-3 lg:hidden">
                  <button
                    type="button"
                    data-testid="topik-omr-toggle"
                    onClick={() => setOmrSheetOpen((v) => !v)}
                    className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-indigo-300 bg-white px-4 text-sm font-black text-indigo-700"
                  >
                    🟦 {omrSheetOpen ? t("p17.topikMock.omrClose") : t("p17.topikMock.omrOpen")} ({secCount.answered}/{secCount.total})
                  </button>
                </div>
              </div>

              {/* 데스크톱: 오른쪽 OMR 답안지 */}
              <aside className="hidden lg:block">
                <div className="sticky top-[150px] space-y-3">
                  <TopikMockOmr
                    exam={exam}
                    sectionIndex={sectionIndex}
                    answers={answers}
                    currentIndex={currentIndex}
                    onJump={(i) => { setCurrentIndex(i); window.scrollTo?.(0, 0); }}
                  />
                  <button
                    type="button"
                    data-testid="topik-submit-side"
                    onClick={askSubmit}
                    disabled={busy}
                    className="flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-emerald-600 px-4 text-sm font-black text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
                  >
                    🏁 {t("p17.topikMock.submitBtn")}
                  </button>
                </div>
              </aside>
            </div>

            {/* 모바일: OMR 답안지 바텀 시트 */}
            {omrSheetOpen ? (
              <div data-testid="topik-omr-sheet" className="fixed inset-x-0 bottom-0 z-40 max-h-[70vh] overflow-y-auto rounded-t-3xl border-t-2 border-indigo-200 bg-white p-3 pb-5 shadow-2xl lg:hidden">
                <TopikMockOmr
                  exam={exam}
                  sectionIndex={sectionIndex}
                  answers={answers}
                  currentIndex={currentIndex}
                  onJump={(i) => { setCurrentIndex(i); setOmrSheetOpen(false); window.scrollTo?.(0, 0); }}
                />
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    data-testid="topik-submit-mobile"
                    onClick={() => { setOmrSheetOpen(false); askSubmit(); }}
                    disabled={busy}
                    className="min-h-[52px] flex-1 rounded-2xl bg-emerald-600 px-4 text-base font-black text-white disabled:opacity-50"
                  >
                    🏁 {t("p17.topikMock.submitBtn")}
                  </button>
                  <button
                    type="button"
                    data-testid="topik-omr-close"
                    onClick={() => setOmrSheetOpen(false)}
                    className="min-h-[52px] rounded-2xl border-2 border-slate-200 bg-white px-4 text-sm font-black text-slate-600"
                  >
                    ✕ {t("p17.topikMock.omrClose")}
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* ═══════════════ 결과 화면 ═══════════════ */}
        {phase === "result" && result ? (
          <div data-testid="topik-result-wrap" className="mt-5">
            {timeUpNotice === "p17.topikMock.timeUpSubmit" ? (
              <p data-testid="topik-timeup-notice" className="mb-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm font-black text-amber-800">⏰ {t(timeUpNotice)}</p>
            ) : null}
            <TopikMockResult
              result={result}
              meta={resultMeta || {}}
              self={resultSelf}
              onSelfChange={handleSelfChange}
              onRetry={() => startNew(exam.level, exam.mode)}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
