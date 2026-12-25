import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { base44 } from "@/api/base44Client";
import { useMobileGameViewport } from "@/hooks/useMobileGameViewport";
import {
  SENTENCE_CHAIN_AI_ENABLED,
  SENTENCE_CHAIN_DIFFICULTIES,
  SENTENCE_CHAIN_DIFFICULTY_LABELS,
  SENTENCE_CHAIN_DIFFICULTY_DESC,
  SENTENCE_CHAIN_TURNS_PER_SCENARIO,
  SENTENCE_CHAIN_TURN_TIME_MS,
  SENTENCE_CHAIN_POINTS_PER_CORRECT_TURN,
  MAX_STUDENT_INPUT_LEN,
  SENTENCE_CHAIN_MAX_ASKS_PER_SCENARIO,
  SENTENCE_CHAIN_MAX_QUESTION_LEN,
} from "./sentenceChainAIConfig";
import SentenceChainAIResultScreen from "./SentenceChainAIResultScreen";
import NextQuestionButton from "@/components/games/NextQuestionButton";
import {
  ArrowLeft,
  Loader2,
  Send,
  AlertCircle,
  RefreshCw,
  Bot,
  User,
  Check,
  Clock,
  ChevronRight,
  MessageCircleQuestion,
} from "lucide-react";
import GameStageShell from "@/components/games/GameStageShell";
import { useGameTutorial } from "@/hooks/useGameTutorial";

const GAME_TURNS = SENTENCE_CHAIN_TURNS_PER_SCENARIO; // 3

function genId(p) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${p}-${crypto.randomUUID()}`;
  }
  return `${p}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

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

function buildAccumulated(dialogue) {
  return dialogue.map((d) => d.text).join(" ").trim();
}

// [V5] fallback 사전 저작 AI 조각. 서버가 학생 답에 맞는 preauthored route를 선택하면 그 값을 우선 사용.
function getNextFixed(scenario, turnIndex, isAdvanced) {
  if (!scenario) return "";
  if (isAdvanced) {
    if (turnIndex === 0) return scenario.connector_sequence?.[0] || "";
    if (turnIndex === 1) return scenario.connector_sequence?.[1] || "";
    return scenario.ai_final || "";
  }
  if (turnIndex === 0) return scenario.ai_after_student_1 || "";
  if (turnIndex === 1) return scenario.ai_after_student_2 || "";
  return scenario.ai_final || "";
}

export default function SentenceChainAIGameRunner() {
  useMobileGameViewport();

  const [phase, setPhase] = useState("select");
  // 🎮 인터랙티브 튜토리얼 — 게임이 시작(playing)됐을 때 처음 1번 자동 표시 · [?] 다시보기
  const tutorial = useGameTutorial("sentence_chain_ai", { ready: phase === "playing" });
  const [difficulty, setDifficulty] = useState(null);
  const [selectedDiff, setSelectedDiff] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [errorKind, setErrorKind] = useState(null);

  const [scenarios, setScenarios] = useState([]);
  const [sIndex, setSIndex] = useState(0);

  const [dialogue, setDialogue] = useState([]);
  const [studentTurnCount, setStudentTurnCount] = useState(0);
  const [input, setInput] = useState("");
  const [judging, setJudging] = useState(false); // 단일 judge 호출 중(타이핑 인디케이터)
  const [score, setScore] = useState(0);
  const [timerRemaining, setTimerRemaining] = useState(SENTENCE_CHAIN_TURN_TIME_MS);

  const [wrongNotes, setWrongNotes] = useState([]);
  const [scenarioResults, setScenarioResults] = useState([]);
  const [turnTimings, setTurnTimings] = useState([]);
  const [gameSessionId, setGameSessionId] = useState("");
  const [userId, setUserId] = useState("");

  const [endNotice, setEndNotice] = useState(null);

  // ---- AI 질문(힌트) 기능 state (문장 연결 AI 전용, 초성 AI와 독립) ----
  const [askOpen, setAskOpen] = useState(false);
  const [askInput, setAskInput] = useState("");
  const [askLog, setAskLog] = useState([]);
  const [asking, setAsking] = useState(false);
  const [askCount, setAskCount] = useState(0);

  const dialogueEndRef = useRef(null);
  const inputRef = useRef(null);
  const turnStartedAtRef = useRef(0);
  const turnDeadlineRef = useRef(0);
  const turnResolvedRef = useRef(false);
  const submitLockedRef = useRef(false);
  const timerIntervalRef = useRef(null);
  const endNoticeTimeoutRef = useRef(null);
  const advancingRef = useRef(false);
  const handleTimeoutRef = useRef(null);

  const scenario = scenarios[sIndex] ?? null;
  const isAdvanced = scenario?.kind === "connector";
  const currentConnector =
    isAdvanced && studentTurnCount >= 1 && scenario?.connector_sequence
      ? scenario.connector_sequence[studentTurnCount - 1]
      : null;
  const currentRelation =
    isAdvanced && studentTurnCount >= 1 && scenario?.connector_relations
      ? scenario.connector_relations[studentTurnCount - 1]
      : null;

  // ---------- 시나리오 로드 ----------
  const loadScenarios = useCallback(async (diff) => {
    if (!SENTENCE_CHAIN_AI_ENABLED) {
      setErrorKind("server");
      setErrorMsg("문장 연결 AI 파일럿이 비활성화되어 있습니다.");
      setPhase("error");
      return;
    }
    setPhase("loading");
    setErrorMsg("");
    setErrorKind(null);
    setDifficulty(diff);

    let uid = "";
    try {
      const me = await base44.auth.me();
      if (!me || !me.id) {
        setErrorKind("auth");
        setErrorMsg("로그인 세션이 만료되었어요. 다시 로그인한 후 게임을 시작해 주세요.");
        setPhase("error");
        return;
      }
      uid = me.id;
      setUserId(uid);
    } catch {
      setErrorKind("auth");
      setErrorMsg("로그인이 필요하거나 세션이 만료되었습니다. 다시 로그인해 주세요.");
      setPhase("error");
      return;
    }

    try {
      const res = await base44.functions.invoke("getSentenceChainScenarios", { difficulty: diff });
      const data = res?.data ?? res;
      if (data?.ok && Array.isArray(data.scenarios) && data.scenarios.length > 0) {
        const pool = data.scenarios.slice(0, 10);
        setScenarios(pool);
        setSIndex(0);
        setScenarioResults([]);
        setWrongNotes([]);
        setTurnTimings([]);
        setScore(0);
        setGameSessionId(genId("scg"));
        startScenario(pool[0]);
        setPhase("playing");
      } else if (data?.error === "unauthenticated" || data?.error === "pilot_disabled") {
        setErrorKind("auth");
        setErrorMsg("로그인이 필요하거나 세션이 만료되었습니다. 다시 로그인해 주세요.");
        setPhase("error");
      } else {
        setErrorKind("server");
        setErrorMsg("문장 연결 시나리오를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
        setPhase("error");
      }
    } catch (err) {
      const c = classifyInvokeError(err);
      // eslint-disable-next-line no-console
      console.error("[getSentenceChainScenarios] failed", { kind: c.kind, status: c.status });
      setErrorKind(c.kind);
      setErrorMsg(
        c.kind === "auth"
          ? "로그인이 필요하거나 세션이 만료되었습니다. 다시 로그인해 주세요."
          : c.kind === "network"
          ? "네트워크 연결을 확인한 후 다시 시도해 주세요."
          : "문장 연결 시나리오를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요."
      );
      setPhase("error");
    }
  }, []);

  // ---------- 시나리오 시작 ----------
  const startScenario = useCallback((sc) => {
    if (!sc) return;
    setDialogue([{ id: genId("ai"), speaker: "ai", text: sc.start }]);
    setStudentTurnCount(0);
    setInput("");
    setJudging(false);
    setEndNotice(null);
    // AI 질문 상태 초기화(시나리오 단위)
    setAskOpen(false);
    setAskInput("");
    setAskLog([]);
    setAsking(false);
    setAskCount(0);
    turnResolvedRef.current = false;
    submitLockedRef.current = false;
  }, []);

  // ---------- 종료 후 다음 시나리오 이동 ----------
  const advanceAfterNotice = useCallback(
    (sc, earnedScore, reason, turnsSnapshot = dialogue) => {
      setScenarioResults((prev) => [
        ...prev,
        {
          scenario_id: sc.scenario_id,
          topic: sc.topic,
          kind: sc.kind,
          end_reason: reason,
          earned_score: earnedScore,
          max_score: GAME_TURNS,
          turns: turnsSnapshot.map((d) => ({ speaker: d.speaker, text: d.text, connector: d.connector, correct: d.correct })),
        },
      ]);
      // 학습형 게임: 자동 이동 없음. endNotice 표시 후 학생이 "다음 문제" 버튼을 직접 눌러 이동.
      // 20초 턴 타이머는 이미 정지(turnResolved). 다음 시나리오 진입 시 새로 초기화된다.
      advancingRef.current = false;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dialogue]
  );

  const handleNextScenario = () => {
    if (advancingRef.current) return;
    advancingRef.current = true;
    if (endNoticeTimeoutRef.current) clearTimeout(endNoticeTimeoutRef.current);
    setEndNotice(null);
    if (sIndex + 1 < scenarios.length) {
      const next = scenarios[sIndex + 1];
      setSIndex(sIndex + 1);
      startScenario(next);
      advancingRef.current = false;
    } else {
      setPhase("result");
    }
  };

  // ---------- TIMEOUT 처리(런타임 AI 없음, sample_answers 사용) ----------
  const handleTimeout = useCallback(() => {
    if (advancingRef.current) return;
    advancingRef.current = true;
    const sc = scenarios[sIndex];
    if (!sc) return;
    const acc = buildAccumulated(dialogue);
    const turnIndex = studentTurnCount; // 0-based
    const latestAIPrompt = [...dialogue].reverse().find((d) => d.speaker === "ai")?.text || sc.start || "";
    const correctionExample = Array.isArray(sc.sample_answers) ? (sc.sample_answers[turnIndex] || "") : "";
    setTurnTimings((prev) => [...prev, { elapsed_ms: SENTENCE_CHAIN_TURN_TIME_MS, verdict: "TIMEOUT" }]);
    setWrongNotes((prev) => [
      ...prev,
      {
        owner_user_id: userId,
        game_session_id: gameSessionId,
        difficulty: sc.level,
        scenario_id: sc.scenario_id,
        topic: sc.topic,
        question_number: sIndex + 1,
        record_type: "wrong_note",
        student_turn_index: turnIndex + 1,
        failure_type: "TIMEOUT",
        accumulated_context: acc,
        ai_prompt_fragment: latestAIPrompt,
        connector: currentConnector || "",
        student_answer: "",
        elapsed_ms: SENTENCE_CHAIN_TURN_TIME_MS,
        error_type: "TIMEOUT",
        wrong_part: "",
        correction_example: correctionExample,
        reason: "20초 안에 문장을 입력하지 못했습니다.",
        partial_completed_sentence: acc,
        earned_score: studentTurnCount,
        created_at: new Date().toISOString(),
      },
    ]);
    setEndNotice({ type: "timeout", text: "⏰ 시간 초과" });
    advanceAfterNotice(sc, studentTurnCount, "timeout");
  }, [scenarios, sIndex, dialogue, studentTurnCount, currentConnector, userId, gameSessionId, advanceAfterNotice]);

  // handleTimeout ref 동기화(interval이 항상 최신 클로저 호출)
  useEffect(() => {
    handleTimeoutRef.current = handleTimeout;
  }, [handleTimeout]);

  // ---------- 턴 타이머 ----------
  const turnActive = phase === "playing" && !judging && !!scenario && studentTurnCount < GAME_TURNS && !endNotice;

  useEffect(() => {
    if (!turnActive) {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
      return;
    }
    turnStartedAtRef.current = Date.now();
    turnDeadlineRef.current = turnStartedAtRef.current + SENTENCE_CHAIN_TURN_TIME_MS;
    turnResolvedRef.current = false;
    submitLockedRef.current = false;
    setTimerRemaining(SENTENCE_CHAIN_TURN_TIME_MS);

    timerIntervalRef.current = setInterval(() => {
      if (turnResolvedRef.current) return;
      // 🎮 튜토리얼이 열린 동안 턴 타이머 정지 — 마감 시각을 100ms씩 미뤄 남은 시간 그대로 유지
      if (tutorial.isOpenRef.current) {
        turnDeadlineRef.current += 100;
        return;
      }
      const remaining = turnDeadlineRef.current - Date.now();
      if (remaining <= 0) {
        setTimerRemaining(0);
        if (!turnResolvedRef.current) {
          turnResolvedRef.current = true;
          submitLockedRef.current = true;
          if (handleTimeoutRef.current) handleTimeoutRef.current();
        }
        return;
      }
      setTimerRemaining(remaining);
    }, 100);

    return () => {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turnActive, sIndex, studentTurnCount]);

  // ---------- 제출(단일 judge 호출) ----------
  const handleSubmit = useCallback(async () => {
    if (turnResolvedRef.current || submitLockedRef.current) return;
    const trimmed = input.trim();
    if (!trimmed) return;

    const submittedAt = Date.now();
    turnResolvedRef.current = true;
    submitLockedRef.current = true;

    // TIMER RACE: submitted_at <= deadline → SUBMIT, > deadline → TIMEOUT
    if (submittedAt > turnDeadlineRef.current) {
      handleTimeout();
      return;
    }

    const elapsed_ms = submittedAt - turnStartedAtRef.current;
    const sc = scenarios[sIndex];
    const acc = buildAccumulated(dialogue);
    const turnIndex = studentTurnCount; // 0-based
    const isFinalTurn = turnIndex + 1 >= GAME_TURNS;
    const nextFixed = getNextFixed(sc, turnIndex, isAdvanced);
    const isConnectorBubble = isAdvanced && turnIndex < 2;

    setJudging(true); // 타이머 정지 + judge 중 표시
    try {
      const res = await base44.functions.invoke("judgeSentenceChainAnswer", {
        scenario_id: sc.scenario_id,
        difficulty: sc.level,
        accumulated: acc,
        student_answer: trimmed,
        next_fixed_fragment: nextFixed,
        current_connector: currentConnector || null,
        current_relation: currentRelation || null,
        student_turn_index: turnIndex + 1,
      });
      const data = res?.data ?? res;
      if (!data?.ok) {
        setJudging(false);
        turnResolvedRef.current = false;
        submitLockedRef.current = false;
        setInput(trimmed);
        return;
      }

      const verdict = String(data.verdict || "RETRY_NO_PENALTY");

      if (verdict === "CORRECT") {
        const newCount = studentTurnCount + 1;
        const earnedScore = newCount;
        const routedNext = String(data.next_fragment || nextFixed || "").trim();
        if (!routedNext) {
          // Student was not wrong. Safe continuation is unavailable, so keep same turn.
          setJudging(false);
          turnResolvedRef.current = false;
          submitLockedRef.current = false;
          setInput(trimmed);
          return;
        }
        setScore((s) => s + SENTENCE_CHAIN_POINTS_PER_CORRECT_TURN);
        setTurnTimings((prev) => [...prev, {
          elapsed_ms,
          verdict: "CORRECT",
          judge_source: data.judge_source || "",
          continuation_source: data.continuation_source || "",
        }]);
        const studentTurn = { id: genId("stu"), speaker: "student", text: trimmed, correct: true };
        // 사전 저작 AI 조각 즉시 표시(런타임 생성 0)
        const aiBubble = { id: genId("ai"), speaker: "ai", text: routedNext, connector: isConnectorBubble };
        const newDialogue = [...dialogue, studentTurn, aiBubble];
        setDialogue(newDialogue);
        setStudentTurnCount(newCount);
        setInput("");
        setJudging(false);

        if (isFinalTurn) {
          // 3/3 완성 → completed_sentence 저장
          const completedSentence = newDialogue.map((d) => d.text).join(" ").trim();
          setWrongNotes((prev) => [
            ...prev,
            {
              owner_user_id: userId,
              game_session_id: gameSessionId,
              difficulty: sc.level,
              scenario_id: sc.scenario_id,
              topic: sc.topic,
              question_number: sIndex + 1,
              record_type: "completed",
              student_turn_index: null,
              failure_type: null,
              accumulated_context: "",
              ai_prompt_fragment: "",
              connector: "",
              student_answer: "",
              elapsed_ms: 0,
              error_type: "",
              wrong_part: "",
              correction_example: "",
              reason: "",
              partial_completed_sentence: "",
              completed_sentence: completedSentence,
              earned_score: earnedScore,
              created_at: new Date().toISOString(),
            },
          ]);
          setEndNotice({ type: "completed", text: `✓ 문장 완성 +${earnedScore}점` });
          advanceAfterNotice(sc, earnedScore, "completed", newDialogue);
        }
        // 중간 턴 CORRECT → aiThinking=false → turnActive true → 다음 턴 타이머 자동 시작
      } else if (verdict === "WRONG") {
        setTurnTimings((prev) => [...prev, { elapsed_ms, verdict: "WRONG", judge_source: data.judge_source || "" }]);
        const latestAIPrompt = [...dialogue].reverse().find((d) => d.speaker === "ai")?.text || sc.start || "";
        setWrongNotes((prev) => [
          ...prev,
          {
            owner_user_id: userId,
            game_session_id: gameSessionId,
            difficulty: sc.level,
            scenario_id: sc.scenario_id,
            topic: sc.topic,
            question_number: sIndex + 1,
            record_type: "wrong_note",
            student_turn_index: turnIndex + 1,
            failure_type: "WRONG",
            accumulated_context: acc,
            ai_prompt_fragment: latestAIPrompt,
            connector: currentConnector || "",
            student_answer: trimmed,
            elapsed_ms,
            error_type: String(data.error_type || "UNNATURAL"),
            wrong_part: String(data.wrong_part || ""),
            correction_example: String(data.correction_example || ""),
            reason: String(data.reason || ""),
            partial_completed_sentence: acc,
            earned_score: studentTurnCount,
            created_at: new Date().toISOString(),
          },
        ]);
        setJudging(false);
        setEndNotice({ type: "wrong", text: "❌ 틀렸습니다" });
        advanceAfterNotice(sc, studentTurnCount, "wrong");
      } else {
        // RETRY_NO_PENALTY — 같은 턴 유지, 점수 차감 없음, 타이머 재시작
        setJudging(false);
        turnResolvedRef.current = false;
        submitLockedRef.current = false;
        setInput(trimmed);
      }
    } catch (err) {
      setJudging(false);
      turnResolvedRef.current = false;
      submitLockedRef.current = false;
      setInput(trimmed);
      // eslint-disable-next-line no-console
      console.error("[judgeSentenceChainAnswer] failed", err);
    }
  }, [input, scenarios, sIndex, dialogue, studentTurnCount, isAdvanced, currentConnector, currentRelation, userId, gameSessionId, advanceAfterNotice, handleTimeout]);

  const handleSkipScenario = useCallback(() => {
    if (turnResolvedRef.current || judging) return;
    const sc = scenarios[sIndex];
    if (!sc) return;
    turnResolvedRef.current = true;
    submitLockedRef.current = true;
    setEndNotice({ type: "wrong", text: "건너뛰기" });
    advanceAfterNotice(sc, studentTurnCount, "wrong");
  }, [scenarios, sIndex, studentTurnCount, judging, advanceAfterNotice]);

  // ---------- AI 질문(힌트) 제출 ----------
  const handleAsk = useCallback(async () => {
    if (asking || endNotice || !scenario) return;
    const q = askInput.trim();
    if (!q) return;
    if (askCount >= SENTENCE_CHAIN_MAX_ASKS_PER_SCENARIO) return;
    setAsking(true);
    const sentQ = q;
    setAskInput("");
    try {
      const res = await base44.functions.invoke("sentenceChainAIAsk", {
        scenario_id: scenario.scenario_id,
        difficulty: scenario.level,
        accumulated: buildAccumulated(dialogue),
        student_turn_index: studentTurnCount + 1,
        current_connector: currentConnector || null,
        current_relation: currentRelation || null,
        question: sentQ,
        ask_number: askCount,
      });
      const data = res?.data ?? res;
      const reply = data?.ok ? String(data.reply || "") : "답변을 가져오지 못했어요.";
      const countable = data?.ok && data.countable !== false;
      setAskLog((prev) => [...prev, { id: genId("qa"), q: sentQ, a: reply, countable }]);
      if (countable) setAskCount((c) => c + 1);
    } catch {
      setAskLog((prev) => [...prev, { id: genId("qa"), q: sentQ, a: "네트워크 오류.", countable: false }]);
    } finally {
      setAsking(false);
    }
  }, [asking, endNotice, scenario, askInput, askCount, dialogue, studentTurnCount, currentConnector, currentRelation]);

  const handleRetry = useCallback(() => {
    if (endNoticeTimeoutRef.current) clearTimeout(endNoticeTimeoutRef.current);
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    setPhase("select");
    setScenarios([]);
    setSIndex(0);
    setDialogue([]);
    setScenarioResults([]);
    setWrongNotes([]);
    setTurnTimings([]);
    setScore(0);
    setSelectedDiff(null);
    setEndNotice(null);
    advancingRef.current = false;
    turnResolvedRef.current = false;
    submitLockedRef.current = false;
  }, []);

  // 대화 자동 스크롤
  useEffect(() => {
    if (phase !== "playing") return;
    const el = dialogueEndRef.current;
    if (el) el.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [dialogue, judging, phase]);

  // 입력창 자동 포커스
  useEffect(() => {
    if (!turnActive || endNotice) return;
    const raf = requestAnimationFrame(() => {
      try { inputRef.current?.focus({ preventScroll: true }); } catch { /* noop */ }
    });
    return () => cancelAnimationFrame(raf);
  }, [turnActive, endNotice, studentTurnCount]);

  // cleanup
  useEffect(() => {
    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      if (endNoticeTimeoutRef.current) clearTimeout(endNoticeTimeoutRef.current);
    };
  }, []);

  // ---------- 난이도 선택 화면 ----------
  if (phase === "select") {
    return (
      <div className="min-h-screen overflow-x-hidden bg-slate-50">
        <div className="mx-auto max-w-3xl px-4 py-8 md:py-12">
          <Link to="/games" className="inline-flex items-center text-sm text-slate-500 hover:text-slate-700">
            <ArrowLeft className="mr-1 h-4 w-4" /> 게임 목록으로
          </Link>
          <div className="mt-4 flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-800 md:text-3xl">문장 연결 AI</h1>
            <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500">10x3 게임</span>
          </div>
          <p className="mt-2 break-keep text-sm text-slate-600">
            10문제 × 문제당 3턴, 턴마다 20초! AI와 짧은 한국어 조각을 번갈아 이어 하나의 자연스러운 문장을 완성하세요. 정답 1턴 = 1점, 만점 30점.
          </p>

          <section className="mt-8">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-violet-600 text-sm font-bold text-white">1</span>
              <h2 className="text-lg font-bold text-slate-800 md:text-xl">난이도 선택</h2>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {SENTENCE_CHAIN_DIFFICULTIES.map((key) => {
                const selected = selectedDiff === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedDiff(key)}
                    aria-pressed={selected}
                    className={`flex flex-col rounded-2xl border-2 p-4 text-left transition ${
                      selected
                        ? "border-violet-500 bg-violet-50 ring-2 ring-violet-200"
                        : "border-slate-200 bg-white hover:border-violet-300 hover:shadow-md"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-800 md:text-base">{SENTENCE_CHAIN_DIFFICULTY_LABELS[key]}</h3>
                      {selected && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-violet-700 shadow-sm">
                          <Check className="h-3.5 w-3.5" /> 선택됨
                        </span>
                      )}
                    </div>
                    <p className="mt-2 break-keep text-sm text-slate-600">{SENTENCE_CHAIN_DIFFICULTY_DESC[key]}</p>
                  </button>
                );
              })}
            </div>
            <Button
              onClick={() => selectedDiff && loadScenarios(selectedDiff)}
              disabled={!selectedDiff}
              className="mt-5 w-full rounded-xl bg-violet-600 py-3 text-base font-bold hover:bg-violet-700"
            >
              게임 시작
            </Button>
          </section>
          <p className="mt-6 text-center text-[11px] text-slate-400">10문제 · 문제당 3턴 · 턴당 20초 · 만점 30점 · 중급 10 + 고급 10</p>
        </div>
      </div>
    );
  }

  if (phase === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="text-center">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-violet-600" />
          <p className="mt-3 text-sm font-medium text-slate-600">문장 연결 AI 게임을 준비 중…</p>
        </div>
      </div>
    );
  }

  if (phase === "error") {
    const isAuthError = errorKind === "auth";
    const handleReLogin = () => {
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
              <Button className="rounded-xl" onClick={handleReLogin}>다시 로그인</Button>
            ) : (
              <Button variant="outline" className="rounded-xl" onClick={() => selectedDiff && loadScenarios(selectedDiff)}>
                <RefreshCw className="mr-1 h-4 w-4" /> 다시 시도
              </Button>
            )}
            <Button variant="outline" className="rounded-xl" onClick={() => { setErrorKind(null); setPhase("select"); }}>난이도 선택</Button>
            <Link to="/"><Button variant="ghost" className="rounded-xl"><ArrowLeft className="mr-1 h-4 w-4" /> 홈</Button></Link>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "result") {
    const completedSentences = wrongNotes.filter((n) => n.record_type === "completed");
    return (
      <SentenceChainAIResultScreen
        difficulty={difficulty}
        scenarioResults={scenarioResults}
        wrongNotes={wrongNotes}
        completedSentences={completedSentences}
        score={score}
        turnTimings={turnTimings}
        onRetry={handleRetry}
        backTo="/games"
      />
    );
  }

  // ---------- playing ----------
  const progressPct = scenarios.length > 0 ? Math.min(100, ((sIndex + (endNotice ? 1 : 0)) / scenarios.length) * 100) : 0;
  const timerSec = (timerRemaining / 1000).toFixed(1);
  const timerLow = timerRemaining <= 3000;
  const timerCritical = timerRemaining <= 1000;

  return (
    <GameStageShell
      variant="frame"
      gameCode="sentence_chain_ai"
      gameName="문장 연결 AI"
      backTo="/games"
      tutorial={tutorial}
    >
    <div className="scai-shell bg-slate-50 px-4 py-5">
      <div className="scai-inner mx-auto w-full max-w-md">
        <div className="scai-header flex items-center justify-between gap-2">
          <Link to="/games" className="inline-flex shrink-0 items-center text-sm text-slate-500 hover:text-slate-700">
            <ArrowLeft className="mr-1 h-4 w-4" /> 나가기
          </Link>
          <div className="flex items-center gap-2 text-xs sm:text-sm">
            <span className="rounded-full bg-violet-100 px-2.5 py-0.5 font-bold text-violet-700">
              {SENTENCE_CHAIN_DIFFICULTY_LABELS[difficulty] || ""}
            </span>
            <span className="font-medium text-slate-600">{sIndex + 1}/{scenarios.length}</span>
            <span className="font-bold text-emerald-600">{score}점</span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-bold tabular-nums transition-colors ${
                timerCritical
                  ? "bg-red-100 text-red-700 animate-pulse"
                  : timerLow
                  ? "bg-amber-100 text-amber-700"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              {timerSec}s
            </span>
          </div>
        </div>

        <div className="scai-progress mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
          <div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: `${progressPct}%` }} />
        </div>

        {scenario && (
          <div className="mt-2 flex items-center justify-center gap-1.5">
            {Array.from({ length: GAME_TURNS }).map((_, i) => (
              <span
                key={i}
                className={`h-1.5 w-8 rounded-full ${
                  i < studentTurnCount ? "bg-emerald-500" : i === studentTurnCount && !endNotice ? "bg-violet-500" : "bg-slate-200"
                }`}
              />
            ))}
          </div>
        )}

        <div className="scai-dialogue mt-3 flex-1 space-y-2 overflow-y-auto pr-1" style={{ maxHeight: "44dvh" }} data-tutorial="sc-dialogue">
          {dialogue.map((d) => (
            <div key={d.id} className={`flex ${d.speaker === "student" ? "justify-end" : "justify-start"}`}>
              {d.speaker === "ai" && !d.connector && (
                <div className="flex max-w-[85%] items-start gap-1.5">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-100">
                    <Bot className="h-3.5 w-3.5 text-violet-600" />
                  </span>
                  <div className="rounded-2xl rounded-tl-sm bg-violet-50 px-3 py-2 text-sm text-slate-800" dir="auto">{d.text}</div>
                </div>
              )}
              {d.speaker === "ai" && d.connector && (
                <div className="flex max-w-[85%] items-start gap-1.5">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-100">
                    <Bot className="h-3.5 w-3.5 text-violet-600" />
                  </span>
                  <span className="inline-flex items-center rounded-xl border-2 border-violet-400 bg-white px-3 py-1.5 text-base font-bold text-violet-700 shadow-sm" dir="auto">
                    [ {d.text} ]
                  </span>
                </div>
              )}
              {d.speaker === "student" && (
                <div className="flex max-w-[85%] items-start gap-1.5">
                  <div className="rounded-2xl rounded-tr-sm bg-emerald-100 px-3 py-2 text-sm font-semibold text-emerald-900" dir="auto">
                    {d.text}
                    {d.correct && <Check className="ml-1 inline h-3.5 w-3.5 text-emerald-600" />}
                  </div>
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100">
                    <User className="h-3.5 w-3.5 text-emerald-700" />
                  </span>
                </div>
              )}
            </div>
          ))}
          {judging && (
            <div className="flex items-start gap-1.5">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-100">
                <Bot className="h-3.5 w-3.5 text-violet-600" />
              </span>
              <div className="rounded-2xl rounded-tl-sm bg-violet-50 px-3 py-2">
                <span className="flex gap-1">
                  <span className="h-2 w-2 animate-bounce rounded-full bg-violet-400" style={{ animationDelay: "0ms" }} />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-violet-400" style={{ animationDelay: "150ms" }} />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-violet-400" style={{ animationDelay: "300ms" }} />
                </span>
              </div>
            </div>
          )}
          <div ref={dialogueEndRef} />
        </div>

        {endNotice && (
          <div
            className={`scai-feedback mt-2 rounded-2xl border p-3 text-center text-sm font-bold ${
              endNotice.type === "completed"
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : endNotice.type === "timeout"
                ? "border-amber-200 bg-amber-50 text-amber-700"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {endNotice.text}
          </div>
        )}
        {endNotice && (
          <NextQuestionButton
            isLast={sIndex + 1 >= scenarios.length}
            onClick={handleNextScenario}
          />
        )}

        {/* AI 질문(힌트) 패널 — 기존 UI 레이아웃 유지, 접힘 상태로 최소 추가 */}
        <div className="scai-ask mt-2">
          <button
            type="button"
            onClick={() => setAskOpen((v) => !v)}
            disabled={!!endNotice || judging}
            className="flex w-full items-center justify-between rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-bold text-violet-700 transition hover:bg-violet-100 disabled:opacity-50"
          >
            <span className="inline-flex items-center gap-1.5">
              <MessageCircleQuestion className="h-4 w-4" /> AI에게 질문
            </span>
            <span className="text-[11px] font-medium text-violet-500">{askCount}/{SENTENCE_CHAIN_MAX_ASKS_PER_SCENARIO}</span>
          </button>
          {askOpen && (
            <div className="mt-2 rounded-xl border border-slate-200 bg-white p-3">
              <div className="flex gap-2">
                <Input
                  value={askInput}
                  onChange={(e) => setAskInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      if (e.isComposing || e.nativeEvent?.isComposing) return;
                      e.preventDefault();
                      handleAsk();
                    }
                  }}
                  placeholder="예: 어떤 상황에서 쓰는 문장이에요?"
                  disabled={asking || !!endNotice || askCount >= SENTENCE_CHAIN_MAX_ASKS_PER_SCENARIO}
                  maxLength={SENTENCE_CHAIN_MAX_QUESTION_LEN}
                  autoComplete="off"
                  enterKeyHint="send"
                  dir="auto"
                  className="rounded-xl"
                />
                <Button
                  onClick={handleAsk}
                  onPointerDown={(e) => e.preventDefault()}
                  disabled={asking || !!endNotice || !askInput.trim() || askCount >= SENTENCE_CHAIN_MAX_ASKS_PER_SCENARIO}
                  className="rounded-xl px-3"
                >
                  {asking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </Button>
              </div>
              {askLog.length > 0 && (
                <div className="mt-3 max-h-40 space-y-2 overflow-y-auto pr-1">
                  {askLog.map((x) => (
                    <div key={x.id} className="rounded-xl bg-slate-50 p-2.5 text-sm">
                      <p className="font-medium text-slate-700">Q. {x.q}</p>
                      <div className="mt-1 flex items-start gap-1.5">
                        <Bot className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-500" />
                        <p className="text-slate-600" dir="auto">A. {x.a}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {askCount >= SENTENCE_CHAIN_MAX_ASKS_PER_SCENARIO && (
                <p className="mt-2 text-[11px] text-amber-600">이 문제에서는 더 이상 질문할 수 없어요.</p>
              )}
            </div>
          )}
        </div>

        <div className="scai-input mt-2" data-tutorial="sc-input">
          <div className="flex gap-2">
            <Input
              ref={inputRef}
              value={input}
              onChange={(e) => { setInput(e.target.value); }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  if (e.isComposing || e.nativeEvent?.isComposing) return;
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder={isAdvanced && currentConnector ? `'${currentConnector}'에 맞게 이어 적기` : "자연스럽게 이어 적기 (Enter)"}
              disabled={judging || !!endNotice}
              maxLength={MAX_STUDENT_INPUT_LEN}
              autoComplete="off"
              enterKeyHint="send"
              dir="auto"
              className="rounded-xl"
            />
            <Button
              onClick={handleSubmit}
              onPointerDown={(e) => e.preventDefault()}
              disabled={judging || !!endNotice || !input.trim()}
              className="rounded-xl px-4"
            >
              {judging ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </div>
          <div className="mt-2 flex gap-2">
            <Button variant="outline" size="sm" onClick={handleSkipScenario} disabled={judging || !!endNotice} className="flex-1 rounded-xl text-xs">
              이 문제 건너뛰기 <ChevronRight className="ml-1 h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        <p className="mt-2 text-center text-[11px] text-slate-400">10문제 · 문제당 3턴 · 턴당 20초 · 만점 30점</p>
      </div>
    </div>
    </GameStageShell>
  );
}