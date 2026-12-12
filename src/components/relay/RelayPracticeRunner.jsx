import React, { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { fetchRelayPracticePlan } from "@/services/relayPracticeService";
import { saveRelayResult } from "@/services/relayResultSaveService";
import { aggregateRelayResults } from "@/lib/relayRunnerContract";
import RelayGameErrorBoundary from "@/components/relay/RelayGameErrorBoundary";
import RelayErrorScreen from "@/components/relay/RelayErrorScreen";
import RelayResultScreen from "@/components/relay/RelayResultScreen";
import TypingGameRunner from "@/components/games/TypingGameRunner";
import FillBlankGameRunner from "@/components/games/FillBlankGameRunner";
import SentenceOrderGameRunner from "@/components/games/SentenceOrderGameRunner";
import TikitakaGameRunner from "@/components/games/TikitakaGameRunner";
import ListeningGameRunner from "@/components/games/ListeningGameRunner";
import DictationGameRunner from "@/components/games/DictationGameRunner";
import VerbTypingGameRunner from "@/components/games/VerbTypingGameRunner";
import WrongSentenceGameRunner from "@/components/games/WrongSentenceGameRunner";
import WordMatchGameRunner from "@/components/games/WordMatchGameRunner";
import WordPuzzleGameRunner from "@/components/games/WordPuzzleGameRunner";

const RUNNERS = {
  typing: TypingGameRunner,
  fill_blank: FillBlankGameRunner,
  sentence_order: SentenceOrderGameRunner,
  tikitaka: TikitakaGameRunner,
  listening: ListeningGameRunner,
  listening_dictation: DictationGameRunner,
  verb_typing: VerbTypingGameRunner,
  wrong_sentence: WrongSentenceGameRunner,
  word_match: WordMatchGameRunner,
  word_puzzle: WordPuzzleGameRunner,
};

const GAME_LABELS = {
  typing: "타이핑",
  fill_blank: "빈칸 채우기",
  sentence_order: "문장 순서",
  tikitaka: "티키타카",
  listening: "듣기",
  listening_dictation: "듣기 받아쓰기",
  verb_typing: "동사 타이핑",
  wrong_sentence: "맞는 문장·틀린 문장 찾기",
  word_match: "단어 매칭",
  word_puzzle: "낱말 퍼즐",
};

const TRANSITION_MS = 700;

function generateId(prefix) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function validateRelayGameResult(result, allocation) {
  if (!result || typeof result !== "object") return false;
  if (result.game_type !== allocation.game_type) return false;
  if (result.question_count !== allocation.question_count) return false;
  if (result.correct_count + result.wrong_count !== result.question_count) return false;
  if (!Array.isArray(result.answers) || result.answers.length !== result.question_count) return false;
  // word_match — pair 부분점수 계약(score 0~50, max_score 50) 전용 검증.
  // 공통 규칙(score === correct_count × 10, max_score === question_count × 10)을 적용하지 않는다.
  if (result.game_type === "word_match") {
    if (result.max_score !== 50) return false;
    const score = Number(result.score);
    return Number.isInteger(score) && score >= 0 && score <= 50;
  }
  if (result.score !== result.correct_count * 10) return false;
  if (result.max_score !== result.question_count * 10) return false;
  return true;
}

export default function RelayPracticeRunner({ selectedGames, difficulty, onExit }) {
  const [phase, setPhase] = useState("loading"); // loading | playing | transitioning | complete | error
  const [plan, setPlan] = useState(null);
  const [gameIndex, setGameIndex] = useState(0);
  const [gameResults, setGameResults] = useState([]);
  const [aggregated, setAggregated] = useState(null);
  const [errorCode, setErrorCode] = useState(null);
  const [shortages, setShortages] = useState(null);
  const [saveState, setSaveState] = useState("idle"); // idle | saving | saved | error
  const [saveError, setSaveError] = useState(null); // { error, message, status, game } | null

  const relaySessionIdRef = useRef(generateId("relay"));
  const planRequestedRef = useRef(false);
  const completedKeysRef = useRef(new Set());
  const transitionTimerRef = useRef(null);
  const relayStartedAtRef = useRef(null);
  const saveRequestedRef = useRef(false);

  const loadPlan = () => {
    planRequestedRef.current = true;
    (async () => {
      const res = await fetchRelayPracticePlan({ selectedGames, difficulty, language: "korean", issuanceId: relaySessionIdRef.current });
      if (!res.ok) {
        setErrorCode(res.error || "relay_plan_load_failed");
        setShortages(res.shortages || null);
        setPhase("error");
        return;
      }
      setPlan(res.plan);
      relayStartedAtRef.current = new Date().toISOString();
      setGameIndex(0);
      setGameResults([]);
      setAggregated(null);
      setPhase("playing");
    })();
  };

  // 계획 호출 — StrictMode 중복 방지 (planRequestedRef 가드)
  useEffect(() => {
    if (planRequestedRef.current) return;
    loadPlan();
  }, []);

  // 전환 타이머 정리
  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) {
        clearTimeout(transitionTimerRef.current);
        transitionTimerRef.current = null;
      }
    };
  }, []);

  const handleRetry = () => {
    planRequestedRef.current = false;
    completedKeysRef.current = new Set();
    if (transitionTimerRef.current) {
      clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }
    relaySessionIdRef.current = generateId("relay");
    setPlan(null);
    setGameResults([]);
    setGameIndex(0);
    setAggregated(null);
    setErrorCode(null);
    setShortages(null);
    setPhase("loading");
    loadPlan();
  };

  // 릴레이 최종 종합 결과를 1회만 저장한다.
  // savedRef 가드 + 서버 client_learning_session_id 중복 검사로 새로고침·중복 클릭 방지.
  const triggerRelaySave = (agg) => {
    if (!agg) return;
    if (saveRequestedRef.current) return;
    saveRequestedRef.current = true;
    setSaveState("saving");
    setSaveError(null);
    saveRelayResult(agg)
      .then((res) => {
        if (res?.ok || res?.duplicate) {
          setSaveState("saved");
          setSaveError(null);
        } else {
          setSaveState("error");
          setSaveError({
            error: res?.error || "relay_save_failed",
            message: typeof res?.message === "string" ? res.message : "",
            status: Number(res?.status) || 0,
            game: res?.game || "",
          });
          saveRequestedRef.current = false; // 실패 응답도 재시도 허용
        }
      })
      .catch((e) => {
        setSaveState("error");
        setSaveError({
          error: e?.error || "relay_save_network_error",
          message: typeof e?.message === "string" ? e.message : "",
          status: Number(e?.status) || 0,
          game: e?.game || "",
        });
        saveRequestedRef.current = false;
      });
  };

  const handleRetrySave = () => {
    if (!aggregated) return;
    saveRequestedRef.current = false;
    setSaveError(null);
    triggerRelaySave(aggregated);
  };

  const handleRelayComplete = (result) => {
    if (!plan) return;
    const allocation = plan.allocations[gameIndex];
    if (!allocation) return;
    const completionKey = `${gameIndex}:${allocation.game_type}`;
    // 완료 중복 방지 — 같은 게임 결과가 두 번 추가되지 않음
    if (completedKeysRef.current.has(completionKey)) return;
    // 결과 검증 실패 시 자동 보정·저장 없이 중단
    if (!validateRelayGameResult(result, allocation)) {
      setErrorCode("relay_game_result_invalid");
      setPhase("error");
      return;
    }
    completedKeysRef.current.add(completionKey);
    const newResults = [...gameResults, result];
    setGameResults(newResults);

    if (gameIndex >= plan.allocations.length - 1) {
      // 마지막 게임 — 종합 결과(정확히 한 번)
      const agg = aggregateRelayResults({
        relaySessionId: relaySessionIdRef.current,
        difficulty,
        selectedGames: plan.selected_games,
        gameResults: newResults,
        startedAt: relayStartedAtRef.current,
        endedAt: new Date().toISOString(),
      });
      setAggregated(agg);
      setPhase("complete");
      // 릴레이 최종 결과 1회 저장 — saveRequestedRef 가드로 중복 저장 차단
      triggerRelaySave(agg);
    } else {
      // 다음 게임으로 전환
      setPhase("transitioning");
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = setTimeout(() => {
        transitionTimerRef.current = null;
        setGameIndex((i) => i + 1);
        setPhase("playing");
      }, TRANSITION_MS);
    }
  };

  // ===== 렌더 =====
  if (phase === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="flex flex-col items-center gap-3 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
          <p className="text-sm font-medium text-slate-600">릴레이 문제를 구성하고 있습니다...</p>
        </div>
      </div>
    );
  }

  if (phase === "error") {
    return <RelayErrorScreen errorCode={errorCode} shortages={shortages} onRetry={handleRetry} onExit={onExit} />;
  }

  if (phase === "complete" && aggregated) {
    return (
      <RelayResultScreen
        aggregated={aggregated}
        saveState={saveState}
        saveError={saveError}
        onRetrySave={handleRetrySave}
        onExit={onExit}
      />
    );
  }

  if (phase === "transitioning" && plan) {
    const prev = plan.allocations[gameIndex];
    const next = plan.allocations[gameIndex + 1];
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="text-center">
          <p className="text-lg font-bold text-emerald-600">{GAME_LABELS[prev?.game_type] || prev?.game_type} 완료</p>
          {next && (
            <p className="mt-2 text-sm font-medium text-slate-600">다음 게임: {GAME_LABELS[next.game_type] || next.game_type}</p>
          )}
          <Loader2 className="mx-auto mt-4 h-6 w-6 animate-spin text-slate-400" />
        </div>
      </div>
    );
  }

  if (phase === "playing" && plan) {
    const allocation = plan.allocations[gameIndex];
    const Runner = allocation ? RUNNERS[allocation.game_type] : null;
    if (!Runner) {
      return <RelayErrorScreen errorCode="relay_runner_unsupported_game" onRetry={handleRetry} onExit={onExit} />;
    }
    const relayContext = {
      relay_session_id: relaySessionIdRef.current,
      game_type: allocation.game_type,
      game_index: gameIndex,
      total_games: plan.allocations.length,
      question_count: allocation.question_count,
      difficulty,
      language: "korean",
    };
    const runnerConfig = {
      level: difficulty,
      timeLimit: 60,
      title: GAME_LABELS[allocation.game_type] || allocation.game_type,
    };
    const runnerKey = `${relaySessionIdRef.current}-${gameIndex}-${allocation.game_type}`;
    return (
      <RelayGameErrorBoundary key={`boundary-${runnerKey}`} onRetry={handleRetry} onExit={onExit}>
        <Runner
          key={runnerKey}
          config={runnerConfig}
          executionMode="relay"
          questionsOverride={allocation.questions}
          relayContext={relayContext}
          onRelayComplete={handleRelayComplete}
        />
      </RelayGameErrorBoundary>
    );
  }

  return <RelayErrorScreen errorCode="relay_runner_unexpected_error" onRetry={handleRetry} onExit={onExit} />;
}