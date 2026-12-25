import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { base44 } from "@/api/base44Client";
import { useSpeechPlayer } from "@/hooks/useSpeechPlayer";
import { useMobileGameViewport } from "@/hooks/useMobileGameViewport";
import { MAX_ASKS_PER_QUESTION, DIFFICULTY_LABELS, DIFFICULTY_DESC, INITIAL_CONSONANT_THEMES, INITIAL_CONSONANT_THEME_ALL } from "./pilotConfig";
import {
  ArrowLeft,
  Loader2,
  Send,
  Volume2,
  Check,
  X,
  RefreshCw,
  Sparkles,
  MessageCircleQuestion,
  AlertCircle,
  Timer,
  RotateCcw,
} from "lucide-react";
import GameStageShell from "@/components/games/GameStageShell";
import { useGameTutorial } from "@/hooks/useGameTutorial";

function formatElapsed(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const mm = Math.floor(s / 60).toString().padStart(2, "0");
  const ss = (s % 60).toString().padStart(2, "0");
  return `${mm}:${ss}`;
}

function generateId(prefix) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

// Base44 SDK는 non-2xx 응답에서 throw하며, 상태/본문은 err.response?.status / err.response?.data 에 있다.
// 401/403은 인증, 5xx는 서버, 그 외(응답 없음/Network Error)는 네트워크로 분류한다.
function classifyInvokeError(err) {
  const status = err?.response?.status;
  const body = err?.response?.data;
  const bodyErr = body?.error;
  if (status === 401 || status === 403 || bodyErr === "unauthenticated" || bodyErr === "pilot_disabled") {
    return { kind: "auth", status, body };
  }
  if (status && status >= 500) return { kind: "server", status, body };
  if (!err?.response || err?.message === "Network Error" || err?.name === "TypeError") {
    return { kind: "network", status, body };
  }
  return { kind: "server", status, body };
}

// 배포된 Judge 버전 동기화 확인용 비민감 상수(UI/게임 기능 변화 없음).
// Production frontend가 최신 backend functions version을 호출하는지 콘솔 진단용.
const INITIAL_CONSONANT_EXPECTED_JUDGE_VERSION = "csv-v2-20260814-initials-direct";

export default function InitialConsonantAIGameRunner() {
  const { speak } = useSpeechPlayer();
  const { keyboardOpen } = useMobileGameViewport();

  // phase: select | loading | playing | result | error
  const [phase, setPhase] = useState("select");
  // 🎮 인터랙티브 튜토리얼 — 게임이 시작(playing)됐을 때 처음 1번 자동 표시 · [?] 다시보기
  const tutorial = useGameTutorial("initial_consonant_ai", { ready: phase === "playing" });
  const [difficulty, setDifficulty] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [questions, setQuestions] = useState([]);
  const [qIndex, setQIndex] = useState(0);
  const [qaLog, setQaLog] = useState([]);
  const [askInput, setAskInput] = useState("");
  const [answerInput, setAnswerInput] = useState("");
  const [asking, setAsking] = useState(false);
  const [judging, setJudging] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [solvedCount, setSolvedCount] = useState(0);
  const [lastReplyAt, setLastReplyAt] = useState(null);
  const [selectedDiff, setSelectedDiff] = useState(null);
  const [selectedTheme, setSelectedTheme] = useState(INITIAL_CONSONANT_THEME_ALL);
  const [errorKind, setErrorKind] = useState(null);
  const [elapsed, setElapsed] = useState(0);

  // ---- 결과/복습 기능용 state (초성 AI 결과 화면 전용) ----
  // answerRecords: 첫 게임 문제별 결과. question_code 기준으로 문제당 1개만 유지(중복 방지).
  //   { questionCode, initials, difficulty, userAnswer, isCorrect, skipped, hadWrongAttempt }
  const [answerRecords, setAnswerRecords] = useState([]);
  // retryRecords: 재도전 세션 내 임시 기록. { questionCode, isCorrect, skipped }
  const [retryRecords, setRetryRecords] = useState([]);
  // retryMode: true 면 현재 playing 은 오답 재도전(기존 playing UI 재사용).
  const [retryMode, setRetryMode] = useState(false);
  // retryResolvedCodes: 재도전에서 맞혀 복습 대상에서 제외된 question_code 목록.
  const [retryResolvedCodes, setRetryResolvedCodes] = useState([]);
  // view: result 화면의 "wrong" | "all" 토글.
  const [view, setView] = useState("wrong");
  // originalResult: 첫 게임 종료 시점 스냅샷(맞힌 수/시간/평균응답/전체 수). 재도전에도 변하지 않음.
  const [originalResult, setOriginalResult] = useState(null);

  const askTimingsRef = useRef([]);
  const answerInputRef = useRef(null);
  const gameplayFocusRef = useRef(null);
  // originalQuestionsRef: 첫 게임 출제 문제 객체 원본 보존(재도전 문제 재사용용).
  const originalQuestionsRef = useRef([]);
  // refs for snapshot in goNext (stale closure 회피 — 타이머/점수 변동과 무관하게 안전 스냅샷)
  const solvedCountRef = useRef(0);
  const elapsedRef = useRef(0);
  const avgAskMsRef = useRef(0);
  const retryRecordsRef = useRef([]);

  const totalQuestions = questions.length;
  const currentQuestion = questions[qIndex] ?? null;
  const asksUsed = qaLog.filter((x) => x.qa).length;

  // keep refs synced (모든 Hooks는 early return 이전 최상위에서 항상 동일 순서로 실행)
  useEffect(() => { solvedCountRef.current = solvedCount; }, [solvedCount]);
  useEffect(() => { elapsedRef.current = elapsed; }, [elapsed]);

  const avgAskMs = useMemo(() => {
    const arr = askTimingsRef.current;
    if (!arr.length) return 0;
    return Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
  }, [lastReplyAt]);
  useEffect(() => { avgAskMsRef.current = avgAskMs; }, [avgAskMs]);
  useEffect(() => { retryRecordsRef.current = retryRecords; }, [retryRecords]);

  const loadQuestions = useCallback(async (diff, theme = INITIAL_CONSONANT_THEME_ALL) => {
    setPhase("loading");
    setErrorMsg("");
    setErrorKind(null);
    setDifficulty(diff);

    // ---- 인증 PRECHECK: 모바일에서 토큰/세션 누락을 "네트워크 오류"로 오표시하지 않기 위해 ----
    try {
      const me = await base44.auth.me();
      if (!me || !me.id) {
        setErrorKind("auth");
        setErrorMsg("로그인 세션이 만료되었어요. 다시 로그인한 후 게임을 시작해 주세요.");
        setPhase("error");
        return;
      }
    } catch {
      setErrorKind("auth");
      setErrorMsg("로그인이 필요하거나 세션이 만료되었습니다. 다시 로그인해 주세요.");
      setPhase("error");
      return;
    }

    try {
      const res = await base44.functions.invoke("initialConsonantAIStart", {
        difficulty: diff,
        theme: theme && theme !== INITIAL_CONSONANT_THEME_ALL ? theme : "",
      });
      const data = res?.data ?? res;
      if (data?.ok && Array.isArray(data.questions) && data.questions.length > 0) {
        setQuestions(data.questions);
        originalQuestionsRef.current = data.questions;
        setQIndex(0);
        setQaLog([]);
        setSolvedCount(0);
        setFeedback(null);
        setAskInput("");
        setAnswerInput("");
        askTimingsRef.current = [];
        setElapsed(0);
        // 결과/복습 상태 초기화
        setAnswerRecords([]);
        setRetryRecords([]);
        retryRecordsRef.current = [];
        setRetryMode(false);
        setRetryResolvedCodes([]);
        setView("wrong");
        setOriginalResult(null);
        setPhase("playing");
      } else if (data?.error === "unauthenticated" || data?.error === "pilot_disabled") {
        setErrorKind("auth");
        setErrorMsg("로그인이 필요하거나 세션이 만료되었습니다. 다시 로그인해 주세요.");
        setPhase("error");
      } else {
        setErrorKind("server");
        setErrorMsg("게임 서버에서 문제를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
        setPhase("error");
      }
    } catch (err) {
      const c = classifyInvokeError(err);
      // 개발자 추적용 로그. 사용자에게 내부 정보는 노출하지 않는다.
      // eslint-disable-next-line no-console
      console.error("[initialConsonantAIStart] invoke failed", { kind: c.kind, status: c.status, body: c.body });
      setErrorKind(c.kind);
      if (c.kind === "auth") {
        setErrorMsg("로그인이 필요하거나 세션이 만료되었습니다. 다시 로그인해 주세요.");
      } else if (c.kind === "server") {
        setErrorMsg("게임 서버에서 문제를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
      } else {
        setErrorMsg("네트워크 연결을 확인한 후 다시 시도해 주세요.");
      }
      setPhase("error");
    }
  }, []);

  // ---- 문제별 record upsert (question_code 기준 1개 유지) ----
  const upsertAnswerRecord = useCallback((question, patch) => {
    if (!question) return;
    setAnswerRecords((prev) => {
      const idx = prev.findIndex((r) => r.questionCode === question.question_code);
      const base = idx >= 0
        ? prev[idx]
        : {
            questionCode: question.question_code,
            initials: question.initial_consonants || "",
            difficulty: question.difficulty,
            userAnswer: "",
            isCorrect: false,
            skipped: false,
            hadWrongAttempt: false,
          };
      const updated = { ...base, ...patch };
      // hadWrongAttempt 는 한 번 true 면 계속 true (오답 후 정답도 복습 대상 유지)
      updated.hadWrongAttempt = patch.hadWrongAttempt ? true : !!base.hadWrongAttempt;
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = updated;
        return copy;
      }
      return [...prev, updated];
    });
  }, []);

  const upsertRetryRecord = useCallback((question, patch) => {
    if (!question) return;
    setRetryRecords((prev) => {
      const idx = prev.findIndex((r) => r.questionCode === question.question_code);
      const base = idx >= 0 ? prev[idx] : { questionCode: question.question_code, isCorrect: false, skipped: false };
      const updated = { ...base, ...patch };
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = updated;
        return copy;
      }
      return [...prev, updated];
    });
  }, []);

  const handleAsk = useCallback(async () => {
    if (asking || !currentQuestion || !askInput.trim()) return;
    if (asksUsed >= MAX_ASKS_PER_QUESTION) return;
    setAsking(true);
    const q = askInput.trim();
    setAskInput("");
    const t0 = Date.now();
    try {
      const res = await base44.functions.invoke("initialConsonantAIAsk", {
        question_code: currentQuestion.question_code,
        question: q,
        ask_number: asksUsed,
      });
      const data = res?.data ?? res;
      const reply = data?.ok ? String(data.reply || "") : "답변을 가져오지 못했어요.";
      const countable = data?.ok && data.countable !== false;
      const elapsed = Date.now() - t0;
      askTimingsRef.current.push(elapsed);
      setQaLog((prev) => [...prev, { id: generateId("qa"), qa: countable, q, a: reply, t: elapsed }]);
      setLastReplyAt(Date.now());
      speak(reply, "ko-KR");
    } catch {
      setQaLog((prev) => [...prev, { id: generateId("qa"), qa: false, q, a: "네트워크 오류.", t: 0 }]);
    } finally {
      setAsking(false);
    }
  }, [askInput, asking, asksUsed, currentQuestion, speak]);

  const handleJudge = useCallback(async () => {
    if (judging || !currentQuestion || !answerInput.trim()) return;
    setJudging(true);
    const ans = answerInput.trim();
    try {
      const res = await base44.functions.invoke("initialConsonantAIJudge", {
        question_code: currentQuestion.question_code,
        answer: ans,
      });
      const data = res?.data ?? res;
      // [진단 전용] 배포된 Judge 버전 확인 — 기능/UI 영향 없음.
      // eslint-disable-next-line no-console
      console.info("[initialConsonantAI] judge_version=", data?.judge_version, "expected=", INITIAL_CONSONANT_EXPECTED_JUDGE_VERSION);
      if (data?.ok && data.is_correct) {
        setFeedback({ type: "correct" });
        // 재도전 중에는 최초 점수(solvedCount)를 올리지 않는다(복습은 학습용).
        if (!retryMode) setSolvedCount((c) => c + 1);
        if (retryMode) {
          upsertRetryRecord(currentQuestion, { isCorrect: true, skipped: false });
        } else {
          upsertAnswerRecord(currentQuestion, { userAnswer: ans, isCorrect: true, skipped: false });
        }
        setAnswerInput("");
      } else if (data && data.ok === false && data.error === "judge_error") {
        setFeedback({ type: "error" });
      } else {
        setFeedback({ type: "wrong" });
        if (retryMode) {
          upsertRetryRecord(currentQuestion, { isCorrect: false, skipped: false });
        } else {
          upsertAnswerRecord(currentQuestion, { userAnswer: ans, isCorrect: false, skipped: false, hadWrongAttempt: true });
        }
      }
    } catch {
      setFeedback({ type: "error" });
    } finally {
      setJudging(false);
    }
  }, [answerInput, currentQuestion, judging, retryMode, upsertAnswerRecord, upsertRetryRecord]);

  const goNext = useCallback(() => {
    if (qIndex + 1 >= totalQuestions) {
      if (retryMode) {
        // 재도전 종료 → retryRecords 중 정답을 복습 완료로 반영
        const resolved = (retryRecordsRef.current || [])
          .filter((r) => r.isCorrect && !r.skipped)
          .map((r) => r.questionCode);
        if (resolved.length) {
          setRetryResolvedCodes((prev) => Array.from(new Set([...prev, ...resolved])));
        }
        // 원본 출제 문제로 복구(결과 화면 표시용)
        setQuestions(originalQuestionsRef.current || []);
        setRetryMode(false);
        setRetryRecords([]);
        retryRecordsRef.current = [];
        setQaLog([]);
        setFeedback(null);
        setAskInput("");
        setAnswerInput("");
        setPhase("result");
        return;
      }
      // 첫 게임 종료 → 원본 결과 스냅샷(재도전에도 불변)
      if (!originalResult) {
        setOriginalResult({
          total: (originalQuestionsRef.current || []).length,
          solved: solvedCountRef.current,
          elapsed: elapsedRef.current,
          avgMs: avgAskMsRef.current,
        });
      }
      setPhase("result");
      return;
    }
    setQIndex((i) => i + 1);
    setQaLog([]);
    setFeedback(null);
    setAskInput("");
    setAnswerInput("");
    setLastReplyAt(null);
  }, [qIndex, totalQuestions, retryMode, originalResult]);

  // 건너뛰기: 해당 문제를 오답(건너뜀)으로 기록 후 진행
  const handleSkip = useCallback(() => {
    if (feedback?.type === "correct") return;
    if (!currentQuestion) return;
    if (retryMode) {
      upsertRetryRecord(currentQuestion, { isCorrect: false, skipped: true });
    } else {
      // 오답 시도 후 건너뛰기면 마지막 입력 답을 유지해 결과 카드에 표시.
      // 순수 건너뛰기(시도 없음)면 userAnswer 가 빈 문자열 → "건너뜀" 표시.
      upsertAnswerRecord(currentQuestion, { isCorrect: false, skipped: true, hadWrongAttempt: true });
    }
    goNext();
  }, [feedback, retryMode, currentQuestion, upsertRetryRecord, upsertAnswerRecord, goNext]);

  // 틀린 문제만 다시 풀기: 원본 출제 문제 중 오답/복습 대상만 재사용(서버 재조회 없음)
  const startRetry = useCallback(() => {
    const wrongCodes = new Set(
      (answerRecords || [])
        .filter((r) => (!r.isCorrect || r.hadWrongAttempt) && !retryResolvedCodes.includes(r.questionCode))
        .map((r) => r.questionCode)
    );
    if (wrongCodes.size === 0) return;
    const retryQs = (originalQuestionsRef.current || []).filter((q) => wrongCodes.has(q.question_code));
    if (!retryQs.length) return;
    setRetryRecords([]);
    retryRecordsRef.current = [];
    setQuestions(retryQs);
    setQIndex(0);
    setQaLog([]);
    setFeedback(null);
    setAskInput("");
    setAnswerInput("");
    setLastReplyAt(null);
    setRetryMode(true);
    setPhase("playing");
  }, [answerRecords, retryResolvedCodes]);

  // 난이도 변경: 현재 게임을 완전히 종료하고 기존 난이도 선택 화면(phase="select")으로 되돌린다.
  // 같은 route 내에서 phase/state만 초기화(새 페이지/confirm 없음). 이전 게임 기록은 새 게임에 남지 않는다.
  const handleBackToSelect = useCallback(() => {
    setPhase("select");
    setDifficulty(null);
    setErrorMsg("");
    setErrorKind(null);
    setQuestions([]);
    originalQuestionsRef.current = [];
    setQIndex(0);
    setQaLog([]);
    setAskInput("");
    setAnswerInput("");
    setAsking(false);
    setJudging(false);
    setFeedback(null);
    setSolvedCount(0);
    setLastReplyAt(null);
    setSelectedDiff(null);
    setSelectedTheme(INITIAL_CONSONANT_THEME_ALL);
    setElapsed(0);
    askTimingsRef.current = [];
    setAnswerRecords([]);
    setRetryRecords([]);
    retryRecordsRef.current = [];
    setRetryMode(false);
    setRetryResolvedCodes([]);
    setView("wrong");
    setOriginalResult(null);
  }, []);

  // ---- 정답 성공 시 자동 다음 문제 (약 200ms 피드백 후) ----
  useEffect(() => {
    if (feedback?.type !== "correct") return;
    const t = setTimeout(() => {
      goNext();
    }, 200);
    return () => clearTimeout(t);
  }, [feedback, goNext]);

  // ---- 다음 문제 진입 시 정답 입력창 자동 focus (모바일 키보드 유지) ----
  // input 단독 scrollIntoView 금지. 초성+정답을 함께 담은 focus container의
  // scrollTop을 0으로 유지해 초성이 위로 밀려나지 않게 한다.
  useEffect(() => {
    if (phase !== "playing") return;
    const raf = requestAnimationFrame(() => {
      const el = answerInputRef.current;
      if (!el) return;
      try {
        el.focus({ preventScroll: true });
      } catch {
        try { el.focus(); } catch { /* noop */ }
      }
      const container = gameplayFocusRef.current;
      if (container) container.scrollTop = 0;
    });
    return () => cancelAnimationFrame(raf);
  }, [qIndex, phase]);

  // ---- 게임 경과시간 타이머: phase=playing 일 때만 1초 단위 증가 ----
  // 🎮 튜토리얼이 열린 동안에는 멈춘다.
  useEffect(() => {
    if (phase !== "playing") return;
    if (tutorial.open) return;
    const id = setInterval(() => {
      setElapsed((e) => e + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [phase, tutorial.open]);

  // ---------- 난이도 선택 화면 (기존 말문클릭 게임 시작 UI 정렬) ----------
  if (phase === "select") {
    return (
      <div className="min-h-screen overflow-x-hidden bg-slate-50">
        <div className="mx-auto max-w-3xl px-4 py-8 md:py-12">
          <Link to="/games" className="inline-flex items-center text-sm text-slate-500 hover:text-slate-700">
            <ArrowLeft className="mr-1 h-4 w-4" /> 게임 목록으로
          </Link>
          <div className="mt-4 flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-800 md:text-3xl">초성 AI 스무고개</h1>
            <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500">파일럿</span>
          </div>

          {/* 이용 가능 안내 (PILOT 정적 표시 · 권한/결제 로직 미연결) */}
          <div className="mt-4 flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-100 px-4 py-3 text-slate-700">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/70">
              <Sparkles className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">무료회원</p>
              <p className="mt-0.5 break-keep text-xs leading-relaxed opacity-90">이용 가능</p>
            </div>
          </div>

          {/* 1. 난이도 선택 */}
          <section className="mt-8">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">1</span>
              <h2 className="text-lg font-bold text-slate-800 md:text-xl">난이도 선택</h2>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {DIFFICULTY_LABELS && Object.entries(DIFFICULTY_LABELS).map(([key, label]) => {
                const selected = selectedDiff === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedDiff(key)}
                    aria-pressed={selected}
                    className={`flex flex-col rounded-2xl border-2 p-4 text-left transition ${
                      selected
                        ? "border-blue-500 bg-blue-50 ring-2 ring-blue-200"
                        : "border-slate-200 bg-white hover:border-blue-300 hover:shadow-md"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-800 md:text-base">{label}</h3>
                      {selected && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-blue-700 shadow-sm">
                          <Check className="h-3.5 w-3.5" /> 선택됨
                        </span>
                      )}
                    </div>
                    <p className="mt-2 break-keep text-sm text-slate-600">{DIFFICULTY_DESC[key]}</p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. 주제 선택(선택) — 구버전 초성 단어 DB 테마 11종 */}
          <section className="mt-8">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">2</span>
              <h2 className="text-lg font-bold text-slate-800 md:text-xl">주제 선택 <span className="text-sm font-medium text-slate-400">(선택)</span></h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">고르지 않으면 모든 주제에서 10문제가 출제됩니다.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {[{ value: INITIAL_CONSONANT_THEME_ALL, label: "전체 주제" }, ...INITIAL_CONSONANT_THEMES.map((t) => ({ value: t, label: t }))].map((opt) => {
                const active = selectedTheme === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSelectedTheme(opt.value)}
                    aria-pressed={active}
                    className={`rounded-full border-2 px-3 py-1.5 text-sm font-semibold transition ${
                      active
                        ? "border-violet-500 bg-violet-50 text-violet-700"
                        : "border-slate-200 bg-white text-slate-600 hover:border-violet-300"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          <Button
            onClick={() => selectedDiff && loadQuestions(selectedDiff, selectedTheme)}
            disabled={!selectedDiff}
            className="mt-6 w-full rounded-xl bg-blue-600 py-3 text-base font-bold hover:bg-blue-700"
          >
            게임 시작
          </Button>

          <p className="mt-6 text-center text-[11px] text-slate-400">파일럿 · 공식 학습기록 미저장 · 정답 미노출</p>
        </div>
      </div>
    );
  }

  if (phase === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="text-center">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-violet-600" />
          <p className="mt-3 text-sm font-medium text-slate-600">초성 AI 게임 파일럿을 준비 중…</p>
        </div>
      </div>
    );
  }

  if (phase === "error") {
    const isAuthError = errorKind === "auth";
    const handleReLogin = () => {
      // 기존 로그인 페이지(/login)는 same-origin returnTo 파라미터를 처리한다.
      const nextUrl = window.location.pathname + window.location.search;
      window.location.href = `/login?returnTo=${encodeURIComponent(nextUrl)}`;
    };
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <AlertCircle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-4 text-lg font-bold text-slate-700">{errorMsg}</h1>
          <div className="mt-6 flex justify-center gap-2">
            {isAuthError ? (
              <Button className="rounded-xl" onClick={handleReLogin}>
                다시 로그인
              </Button>
            ) : (
              <Button variant="outline" className="rounded-xl" onClick={() => selectedDiff && loadQuestions(selectedDiff, selectedTheme)}>
                <RefreshCw className="mr-1 h-4 w-4" /> 다시 시도
              </Button>
            )}
            <Button variant="outline" className="rounded-xl" onClick={() => { setErrorKind(null); setPhase("select"); }}>
              난이도 선택
            </Button>
            <Link to="/">
              <Button variant="ghost" className="rounded-xl">
                <ArrowLeft className="mr-1 h-4 w-4" /> 홈
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "result") {
    // 원본 첫 게임 기록 기준으로 오답/전체 리스트 계산 (재도전 결과는 retryResolvedCodes 에 반영)
    const allRecords = answerRecords;
    const wrongRecords = allRecords.filter(
      (r) => (!r.isCorrect || r.hadWrongAttempt) && !retryResolvedCodes.includes(r.questionCode)
    );
    const shownRecords = view === "all" ? allRecords : wrongRecords;
    const finalTotal = originalResult?.total ?? allRecords.length;
    const finalSolved = originalResult?.solved ?? solvedCount;
    const finalElapsed = originalResult?.elapsed ?? elapsed;
    const finalAvgMs = originalResult?.avgMs ?? avgAskMs;
    const originalIndexOf = (code) => allRecords.findIndex((x) => x.questionCode === code);

    return (
      <div className="min-h-screen bg-slate-50 px-4 py-8">
        <div className="mx-auto w-full max-w-md">
          <div className="rounded-2xl border-2 border-slate-200 bg-white p-6 text-center shadow-sm">
            <Sparkles className="mx-auto h-10 w-10 text-violet-500" />
            <h1 className="mt-3 text-xl font-bold text-slate-800">초성 AI 파일럿 완료</h1>
            <p className="mt-1 text-sm text-slate-500">{DIFFICULTY_LABELS[difficulty] || ""} · 공식 학습기록은 저장되지 않습니다.</p>
            <div className="mt-3 inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-500">
              <Timer className="h-3 w-3" /> 최종 시간 {formatElapsed(finalElapsed)}
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-emerald-50 p-4">
                <p className="text-xs text-emerald-600">맞힌 문제</p>
                <p className="text-3xl font-bold text-emerald-700">{finalSolved}/{finalTotal}</p>
              </div>
              <div className="rounded-xl bg-violet-50 p-4">
                <p className="text-xs text-violet-600">AI 평균 응답</p>
                <p className="text-3xl font-bold text-violet-700">{finalAvgMs ? `${(finalAvgMs / 1000).toFixed(1)}s` : "-"}</p>
              </div>
            </div>
          </div>

          {/* 토글: 오답만 보기 / 모든 문제 보기 (기존 말문클릭 결과 화면 톤) */}
          <div className="mt-5 flex gap-2">
            <button
              type="button"
              onClick={() => setView("wrong")}
              className={`flex-1 rounded-xl px-4 py-3 text-sm font-bold transition ${view === "wrong" ? "bg-blue-600 text-white" : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}
            >
              오답만 보기
            </button>
            <button
              type="button"
              onClick={() => setView("all")}
              className={`flex-1 rounded-xl px-4 py-3 text-sm font-bold transition ${view === "all" ? "bg-blue-600 text-white" : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}
            >
              모든 문제 보기
            </button>
          </div>

          {/* 문제 리스트 — 대표 정답 단어는 노출하지 않고 초성/내 답/결과 배지만 표시 */}
          <div className="mt-4 space-y-3">
            {shownRecords.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500">
                {view === "wrong" ? "틀린 문제가 없습니다." : "출제된 문제가 없습니다."}
              </div>
            ) : shownRecords.map((r) => {
              const origIdx = originalIndexOf(r.questionCode);
              const badgeCorrect = r.isCorrect && !r.skipped;
              const isResolved = retryResolvedCodes.includes(r.questionCode);
              return (
                <div key={r.questionCode} className={`rounded-2xl border-2 p-4 ${badgeCorrect ? "border-emerald-100 bg-white" : "border-red-100 bg-white"}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-400">문제 {origIdx >= 0 ? origIdx + 1 : "-"}</span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${badgeCorrect ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
                      {badgeCorrect ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}{badgeCorrect ? "정답" : "오답"}
                    </span>
                    {isResolved && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
                        <Check className="h-3.5 w-3.5" /> 복습 완료
                      </span>
                    )}
                  </div>
                  <div className="mt-3 space-y-2 text-sm">
                    <div className="rounded-xl bg-violet-50 px-4 py-3">
                      <p className="text-xs text-slate-500">초성</p>
                      <p className="mt-1 break-keep font-extrabold tracking-[0.25em] text-violet-700">{r.initials}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 px-4 py-3">
                      <p className="text-xs text-slate-500">내 답</p>
                      <p className="mt-1 break-keep font-semibold text-slate-800" dir="auto">{r.skipped && !r.userAnswer ? "건너뜀" : (r.userAnswer || "없음")}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 flex flex-col gap-2">
            {wrongRecords.length > 0 && (
              <Button
                onClick={startRetry}
                className="w-full rounded-xl bg-amber-500 py-3 text-base font-bold text-white hover:bg-amber-600"
              >
                <RotateCcw className="mr-1 h-4 w-4" /> 틀린 문제만 다시 풀기 ({wrongRecords.length})
              </Button>
            )}
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1 rounded-xl" onClick={() => { setRetryResolvedCodes([]); setRetryMode(false); setPhase("select"); }}>
                <RefreshCw className="mr-1 h-4 w-4" /> 난이도 다시 선택
              </Button>
              <Link to="/" className="flex-1">
                <Button variant="ghost" className="w-full rounded-xl">
                  <ArrowLeft className="mr-1 h-4 w-4" /> 홈
                </Button>
              </Link>
            </div>
          </div>
          <p className="mt-4 text-center text-[11px] text-slate-400">파일럿 · 공식 학습기록 미저장 · 정답 미노출</p>
        </div>
      </div>
    );
  }

  // ---------- playing ----------
  const progressPct = totalQuestions > 0 ? Math.min(100, (qIndex / totalQuestions) * 100) : 0;

  return (
    <GameStageShell
      variant="frame"
      gameCode="initial_consonant_ai"
      gameName="초성 AI 스무고개"
      backTo="/games"
      tutorial={tutorial}
    >
    <div className="icai-shell bg-slate-50 px-4 py-5">
      <div className="icai-inner mx-auto w-full max-w-md">
        <div className="icai-header flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleBackToSelect}
            className="inline-flex shrink-0 items-center text-sm text-slate-500 hover:text-slate-700"
          >
            <ArrowLeft className="mr-1 h-4 w-4" /> 난이도 변경
          </button>
          <div className="flex items-center gap-2 text-xs sm:text-sm">
            <span className="rounded-full bg-violet-100 px-2.5 py-0.5 font-bold text-violet-700">{DIFFICULTY_LABELS[difficulty] || ""}</span>
            {currentQuestion?.theme ? (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-600">{currentQuestion.theme}</span>
            ) : null}
            <span className="font-medium text-slate-600">{qIndex + 1}/{totalQuestions}</span>
            <span className="font-bold text-emerald-600">{solvedCount}점</span>
            <span className="inline-flex items-center gap-0.5 font-medium text-slate-500">
              <Timer className="h-3 w-3" />{formatElapsed(elapsed)}
            </span>
          </div>
        </div>

        <div className="icai-progress mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
          <div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: `${progressPct}%` }} />
        </div>

        {/* 초성 + 정답입력을 한 컨테이너로 묶어 키보드 오픈 시에도 동시 가시 */}
        <div ref={gameplayFocusRef} className="icai-focus mt-4 flex flex-col gap-4">
          {/* 초성 문제 카드 — 항상 최상단 */}
          <div className="icai-question order-2 rounded-2xl border-2 border-slate-200 bg-white p-6 text-center shadow-sm">
            <p className="icai-question-label text-xs font-medium text-slate-400">초성 퀴즈</p>
            <p className="icai-question-desc mt-1 text-sm text-slate-500">초성을 보고 단어를 맞혀보세요. AI에게 네/아니오 질문으로 실마리를 얻을 수 있어요.</p>
            <div className="icai-initials-wrap mt-4 flex items-center justify-center gap-3">
              <span className="icai-initials rounded-2xl bg-violet-50 px-6 py-3 text-5xl font-extrabold tracking-[0.25em] text-violet-700" data-tutorial="ic-consonant">
                {currentQuestion?.initial_consonants || ""}
              </span>
            </div>
          </div>

          {/* 정답 입력 — normal: AI질문 아래(order-4), keyboard: 초성 바로 아래(order-3) */}
          <div className={`icai-answer ${keyboardOpen ? "order-3" : "order-4"} rounded-2xl border-2 border-slate-200 bg-white p-4 shadow-sm`} data-tutorial="ic-answer">
            <p className="text-sm font-bold text-slate-700">정답 입력</p>
            <div className="mt-2 flex gap-2">
              <Input
                ref={answerInputRef}
                value={answerInput}
                onChange={(e) => { setAnswerInput(e.target.value); if (feedback) setFeedback(null); }}
                onKeyDown={(e) => { if (e.key === "Enter") handleJudge(); }}
                placeholder="단어를 입력하세요"
                disabled={judging}
                maxLength={40}
                className="rounded-xl"
              />
              <Button
                onClick={handleJudge}
                onPointerDown={(e) => e.preventDefault()}
                disabled={judging || !answerInput.trim()}
                className="rounded-xl px-4"
              >
                {judging ? <Loader2 className="h-4 w-4 animate-spin" /> : "제출"}
              </Button>
            </div>
            {feedback && (
              <div className={`mt-3 flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold ${feedback.type === "correct" ? "bg-emerald-100 text-emerald-700" : feedback.type === "error" ? "bg-amber-100 text-amber-700" : "bg-red-100 text-red-700"}`}>
                {feedback.type === "correct" ? <Check className="h-4 w-4" /> : feedback.type === "error" ? <AlertCircle className="h-4 w-4" /> : <X className="h-4 w-4" />}
                <span>{feedback.type === "correct" ? "정답입니다!" : feedback.type === "error" ? "서버 오류가 발생했어요. 잠시 후 다시 시도해 주세요." : "오답입니다. 다시 시도하거나 AI에게 더 물어보세요."}</span>
              </div>
            )}
          </div>

          {/* AI 질문 — normal: 정답 위(order-3), keyboard: 정답 아래(order-4) */}
          <div className={`icai-ask ${keyboardOpen ? "order-4" : "order-3"} rounded-2xl border border-slate-200 bg-white p-4 shadow-sm`} data-tutorial="ic-ask">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-sm font-bold text-slate-700">
                <MessageCircleQuestion className="h-4 w-4 text-violet-600" /> AI에게 질문
              </div>
              <span className="text-xs text-slate-400">{asksUsed}/{MAX_ASKS_PER_QUESTION}</span>
            </div>
            <div className="mt-2 flex gap-2">
              <Input
                value={askInput}
                onChange={(e) => setAskInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") handleAsk(); }}
                placeholder="예: 사람이 쓰는 물건인가요?"
                disabled={asking || asksUsed >= MAX_ASKS_PER_QUESTION}
                maxLength={200}
                className="rounded-xl"
              />
              <Button onClick={handleAsk} disabled={asking || !askInput.trim() || asksUsed >= MAX_ASKS_PER_QUESTION} className="rounded-xl px-3">
                {asking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </Button>
            </div>

            {qaLog.length > 0 && (
              <div className="icai-ask-log mt-3 max-h-48 space-y-2 overflow-y-auto pr-1">
                {qaLog.map((x) => (
                  <div key={x.id} className="rounded-xl bg-slate-50 p-2.5 text-sm">
                    <p className="font-medium text-slate-700">Q. {x.q}</p>
                    <div className="mt-1 flex items-start gap-1.5">
                      <Volume2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-500" />
                      <p className="text-slate-600">A. {x.a}</p>
                    </div>
                    {x.t > 0 && <p className="mt-0.5 text-right text-[10px] text-slate-300">{(x.t / 1000).toFixed(1)}s</p>}
                  </div>
                ))}
              </div>
            )}

          </div>

          <div className="icai-skip order-5 flex gap-2">
            {feedback?.type !== "correct" && (
              <Button variant="outline" onClick={handleSkip} className="flex-1 rounded-xl">건너뛰기</Button>
            )}
          </div>
        </div>
        <p className="icai-footer mt-3 text-center text-[11px] text-slate-400">파일럿 · 공식 학습기록 미저장 · 정답 미노출</p>
      </div>
    </div>
    </GameStageShell>
  );
}