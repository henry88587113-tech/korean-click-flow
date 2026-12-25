import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import WordMatchExitModal from "@/components/games/WordMatchExitModal";
import { useGameAccessGate } from "@/hooks/useGameAccessGate";
import { useGameResultSave } from "@/hooks/useGameResultSave";
import { useMobileGameViewport } from "@/hooks/useMobileGameViewport";
import {
  fetchWordMatchQuestions,
  judgeWordMatchPair,
  fetchWordMatchAnswerKeys,
  WORD_MATCH_TOTAL_QUESTIONS,
  WORD_MATCH_ROUND_SECONDS,
} from "@/services/wordMatchService";
import WordMatchResultScreen from "@/components/games/WordMatchResultScreen";
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, Timer, XCircle } from "lucide-react";
import GameStageShell from "@/components/games/GameStageShell";
import { useGameTutorial } from "@/hooks/useGameTutorial";
import { GAME_DISPLAY_LABELS } from "@/lib/wrongAnswerNotebook";
import { getLevelLabel } from "@/lib/levelLabels";

const CLEAR_FEEDBACK_MS = 400;
const TIMEOUT_FEEDBACK_MS = 1400;

function makeId() {
  try {
    return `wm_${crypto.randomUUID()}`;
  } catch {
    return `wm_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  }
}

/**
 * 단어 매칭(word_match) 게임 러너.
 * - 1게임 = 10문제, 각 문제는 5쌍(영어↔한국어) 카드 매칭.
 * - 점수는 pair 단위 부분점수: 정답 pair 1개 = 1점, 문제당 최대 5점, 게임 최대 50점(총 50쌍).
 * - 시간 종료라도 이미 맞힌 pair는 점수로 인정한다. 5/5 완전 정답만 isCorrect(카드 색상용).
 * - 실시간 pair 판정은 judgeWordMatchPair Backend Function(서버 권위)만 사용한다.
 * - 제한 시간: beginner 40초 / intermediate_advanced 50초. 시간 종료 시 남은 쌍은 미매칭 처리.
 * - 릴레이 모드: questionsOverride(계획의 public DTO)로 실행하고 완료 시 onRelayComplete 호출.
 * - 단판 모드: 접근 게이트 → 출제 → 플레이 → 결과 화면(오답노트 포함).
 */
export default function WordMatchGameRunner({
  difficulty = "beginner",
  executionMode = "single",
  questionsOverride = null,
  onRelayComplete,
}) {
  const isRelay = executionMode === "relay";
  const navigate = useNavigate();
  const gate = useGameAccessGate("word_match");
  const { isAuthenticated, saveState, saveResult } = useGameResultSave();
  useMobileGameViewport();

  // 이탈 확인 모달 — null | "back"(뒤로가기) | "quit"(게임 끝내기)
  const [exitModal, setExitModal] = useState(null);

  const [phase, setPhase] = useState(isRelay ? "loading" : "gate"); // gate | loading | blocked | error | playing | result
  const [errorDetail, setErrorDetail] = useState("");
  const [questions, setQuestions] = useState([]);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedLeftId, setSelectedLeftId] = useState(null);
  const [matchedLeftIds, setMatchedLeftIds] = useState([]);
  const [matchedPairs, setMatchedPairs] = useState([]);
  const [mistakes, setMistakes] = useState(0);
  const [wrongFlash, setWrongFlash] = useState(null); // { leftId, rightId } | null
  const [judging, setJudging] = useState(false);
  const [pendingRightId, setPendingRightId] = useState(null); // 서버 판정 대기 중인 두 번째 카드 — 즉시 선택 반응용
  const [feedback, setFeedback] = useState(null); // { type: "clear" | "timeout", matchedCount } | null
  const [timeLeft, setTimeLeft] = useState(0);
  const [answersByKey, setAnswersByKey] = useState({});
  const [answerKeysLoading, setAnswerKeysLoading] = useState(false);

  const recordsRef = useRef([]);
  const matchedPairsRef = useRef([]);
  const wrongPairsRef = useRef([]); // 이번 라운드에서 잘못 연결한 시도 [leftText, rightText]
  const mistakesRef = useRef(0);
  const roundStartRef = useRef(0);
  const startedAtRef = useRef(null);
  const savedRef = useRef(false);
  const timerRef = useRef(null);
  const advanceTimerRef = useRef(null);
  const wrongFlashTimerRef = useRef(null);
  const sessionIdRef = useRef(makeId());
  const lastSavePayloadRef = useRef(null);
  const answerKeysPromiseRef = useRef(null); // 문제 완료 시 시작한 정답 key prefetch — UI 전환을 막지 않는다

  const current = phase === "playing" ? questions[questionIndex] : null;
  // 🎮 인터랙티브 튜토리얼 — 첫 라운드가 뜰 때(playing && current) 처음 1번 자동 표시 · [?] 다시보기
  const tutorial = useGameTutorial("word_match", { ready: phase === "playing" && Boolean(current) });
  const roundSeconds = WORD_MATCH_ROUND_SECONDS[difficulty] || 50;

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // ===== 라운드 종료 기록 =====
  const buildRecord = useCallback(
    ({ answerStatus, isCorrect, matchedCount }) => {
      const q = questions[questionIndex];
      const timeSpentSeconds = Math.max(0, (Date.now() - roundStartRef.current) / 1000);
      // 결과 화면·오답노트용 읽을 수 있는 연결 요약 (id는 재판정용 pairs에만 저장)
      const leftTextById = {};
      const rightTextById = {};
      (q?.left_items || []).forEach((item) => (leftTextById[item.id] = item.text));
      (q?.right_items || []).forEach((item) => (rightTextById[item.id] = item.text));
      const pairsText = matchedPairsRef.current.map(([l, r]) => [leftTextById[l] || l, rightTextById[r] || r]);
      const wrongPairsText = wrongPairsRef.current.map(([l, r]) => [leftTextById[l] || l, rightTextById[r] || r]);
      return {
        questionIndex,
        prompt: q?.category || "단어 매칭",
        userAnswer: JSON.stringify({
          pairs: matchedPairsRef.current.map(([l, r]) => [l, r]),
          mistakes: mistakesRef.current,
          pairs_text: pairsText,
          wrong_pairs_text: wrongPairsText,
        }),
        pairsText,
        wrongPairsText,
        userMatchedCount: matchedCount,
        correctAnswer: "",
        isCorrect,
        answerStatus,
        errorType: isCorrect ? "none" : answerStatus === "timeout" ? "timeout" : "wrong_choice",
        explanation: isCorrect
          ? mistakesRef.current > 0
            ? `5/5 매칭 완료 · 매칭 실수 ${mistakesRef.current}회`
            : "5/5 매칭 완료"
          : answerStatus === "timeout"
          ? `시간 종료 · ${matchedCount}/5 매칭 완료`
          : `${matchedCount}/5 매칭 완료`,
        // pair 단위 부분점수 — 맞힌 pair 수(0~5). 최종 점수는 서버가 secret pair_map으로 재판정한다.
        points: matchedCount,
        maxPoints: 5,
        timeSpentSeconds,
        answeredAt: new Date().toISOString(),
        questionCode: q?.question_code || "",
        sourceBatchCode: q?.source_batch_code || "",
        category: q?.category || "",
        mistakes: mistakesRef.current,
      };
    },
    [questions, questionIndex]
  );

  const finishGame = useCallback(
    (finalRecords) => {
      // word_match 최종 결과는 pair 기준: 총 50쌍 중 맞힌 pair 합계가 실제 점수(0~50).
      const totalPairPoints = finalRecords.reduce((sum, r) => sum + (Number(r.points) || 0), 0);
      const totalPairs = finalRecords.length * 5;
      const correctCount = finalRecords.filter((r) => r.isCorrect).length;
      const wrongCount = finalRecords.length - correctCount;
      if (isRelay) {
        // 릴레이 — 실제 pair 점수(0~50)를 전달하고, 합산 시 ×2 환산은 릴레이 집계가 담당한다.
        // 정답 요약은 종료 후 answer key로 채운다. 답안 key는 라운드 완료 시점에 prefetch되어
        // 대기가 이미 해소된 상태이며, prefetch가 없으면 기존처럼 직접 호출해 fallback한다.
        (async () => {
          const answers = answerKeysPromiseRef.current
            ? await answerKeysPromiseRef.current
            : await fetchWordMatchAnswerKeys(
                finalRecords.map((r) => r.questionCode).filter(Boolean)
              )
                .then((keysRes) => keysRes.answers || {})
                .catch(() => ({}));
          const relayAnswers = finalRecords.map((r, i) => ({
            question_code: r.questionCode,
            question_index: i + 1,
            user_answer: r.userAnswer,
            correct_answer: answers[r.questionCode]
              ? answers[r.questionCode].pairs.map((p) => `${p.english} ↔ ${p.korean}`).join(" / ")
              : "",
            is_correct: r.isCorrect,
            points_earned: r.points,
            response_time_ms: Math.round((r.timeSpentSeconds || 0) * 1000),
            explanation: r.explanation,
            public_question_snapshot: {
              question_code: r.questionCode,
              category: r.category,
            },
          }));
          onRelayComplete?.({
            game_type: "word_match",
            question_count: finalRecords.length,
            correct_count: correctCount,
            wrong_count: wrongCount,
            score: totalPairPoints,
            max_score: totalPairs,
            duration_ms: Math.max(
              0,
              new Date().getTime() - new Date(startedAtRef.current || new Date()).getTime()
            ),
            answers: relayAnswers,
          });
        })();
        return;
      }
      lastSavePayloadRef.current = {
        gameType: "word_match",
        difficulty,
        language: "korean",
        totalQuestions: WORD_MATCH_TOTAL_QUESTIONS,
        // pair 기준 전송값 — 최종 값은 서버가 secret pair_map으로 재판정해 확정한다.
        score: totalPairPoints,
        correctCount: totalPairPoints,
        wrongCount: totalPairs - totalPairPoints,
        startedAt: startedAtRef.current,
        endedAt: new Date().toISOString(),
        clientSessionId: sessionIdRef.current,
        clientLearningSessionId: sessionIdRef.current,
        answerRecords: finalRecords,
      };
      if (!savedRef.current && isAuthenticated) {
        savedRef.current = true;
        saveResult(lastSavePayloadRef.current);
      }
      // 결과 화면용 정답 key 로드 (게임 종료 후에만) — prefetch가 있으면 재조회 없이 재사용
      setAnswerKeysLoading(true);
      const answersPromise = answerKeysPromiseRef.current
        ? Promise.resolve(answerKeysPromiseRef.current)
        : fetchWordMatchAnswerKeys(finalRecords.map((r) => r.questionCode).filter(Boolean))
            .then((res) => (res.ok ? res.answers : {}))
            .catch(() => ({}));
      answersPromise
        .then((answers) => setAnswersByKey(answers))
        .finally(() => setAnswerKeysLoading(false));
      setPhase("result");
    },
    [difficulty, isRelay, isAuthenticated, onRelayComplete, saveResult]
  );

  const advance = useCallback(
    (record) => {
      const nextRecords = [...recordsRef.current, record];
      recordsRef.current = nextRecords;
      if (questionIndex < WORD_MATCH_TOTAL_QUESTIONS - 1) {
        setQuestionIndex((v) => v + 1);
        return;
      }
      finishGame(nextRecords);
    },
    [questionIndex, finishGame]
  );

  // ===== 라운드 타이머 =====
  const startRoundTimer = useCallback(() => {
    stopTimer();
    setTimeLeft(roundSeconds);
    timerRef.current = setInterval(() => {
      // 🎮 튜토리얼이 열린 동안 라운드 타이머 일시정지(남은 시간 그대로 유지)
      if (tutorial.isOpenRef.current) return;
      setTimeLeft((v) => {
        if (v <= 1) {
          stopTimer();
          return 0;
        }
        return v - 1;
      });
    }, 1000);
  }, [roundSeconds, stopTimer, tutorial.isOpenRef]);

  // 시간 종료 — 미매칭 상태로 라운드 기록
  useEffect(() => {
    if (phase !== "playing" || feedback || timeLeft !== 0) return;
    if (timerRef.current) return; // 타이머가 아직 살아있으면 무시(초기 렌더 방지)
    const record = buildRecord({
      answerStatus: "timeout",
      isCorrect: false,
      matchedCount: matchedPairsRef.current.length,
    });
    setFeedback({ type: "timeout", matchedCount: matchedPairsRef.current.length });
    advanceTimerRef.current = setTimeout(() => {
      setFeedback(null);
      advance(record);
    }, TIMEOUT_FEEDBACK_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft]);

  // ===== 문제 진입 — 상태 초기화 + 타이머 시작 =====
  useEffect(() => {
    if (phase !== "playing" || !current) return;
    setSelectedLeftId(null);
    setMatchedLeftIds([]);
    setMatchedPairs([]);
    matchedPairsRef.current = [];
    wrongPairsRef.current = [];
    setMistakes(0);
    mistakesRef.current = 0;
    setWrongFlash(null);
    setJudging(false);
    setPendingRightId(null);
    setFeedback(null);
    roundStartRef.current = Date.now();
    startRoundTimer();
    return () => {
      stopTimer();
      if (advanceTimerRef.current) {
        clearTimeout(advanceTimerRef.current);
        advanceTimerRef.current = null;
      }
      if (wrongFlashTimerRef.current) {
        clearTimeout(wrongFlashTimerRef.current);
        wrongFlashTimerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, questionIndex]);

  // 타이머 정리(언마운트)
  useEffect(() => {
    return () => stopTimer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ===== 이탈 보호(단판 전용) =====
  // 진행 중에는 히스토리 가드 엔트리를 쌓아 브라우저 Back/새로고침 시 확인 모달을 띄운다.
  // 프로젝트 기존 beforeunload 패턴을 그대로 사용하고, SPA 뒤로가기는 popstate로 처리한다.
  useEffect(() => {
    if (isRelay || phase !== "playing") return undefined;
    const handlePopState = () => setExitModal("back");
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("popstate", handlePopState);
    window.addEventListener("beforeunload", handleBeforeUnload);
    window.history.pushState({ word_match_guard: true }, "");
    return () => {
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [isRelay, phase]);

  // 중간 종료 — 아무 기록도 저장하지 않고 지정 경로로 이동한다.
  // 저장은 finishGame(10문제 정상 완료)에서만 일어나므로 여기서는 별도 저장 로직이 없다.
  const exitGame = useCallback(
    (path) => {
      setExitModal(null);
      stopTimer();
      if (advanceTimerRef.current) {
        clearTimeout(advanceTimerRef.current);
        advanceTimerRef.current = null;
      }
      navigate(path);
    },
    [navigate, stopTimer]
  );

  const cancelExitBack = () => {
    setExitModal(null);
    // 브라우저 Back으로 한 칸 내려간 히스토리 위에 가드를 다시 쌓아 다음 Back에도 경고가 뜨도록 한다.
    window.history.pushState({ word_match_guard: true }, "");
  };

  // ===== 시작 / 재시작 =====
  const loadQuestions = useCallback(async () => {
    setPhase("loading");
    setErrorDetail("");
    try {
      const res = await fetchWordMatchQuestions(difficulty);
      if (!res.ok || !Array.isArray(res.questions) || res.questions.length < WORD_MATCH_TOTAL_QUESTIONS) {
        setErrorDetail(res.error || "insufficient");
        setPhase("error");
        return;
      }
      setQuestions(res.questions);
      setQuestionIndex(0);
      recordsRef.current = [];
      savedRef.current = false;
      sessionIdRef.current = makeId();
      startedAtRef.current = new Date().toISOString();
      answerKeysPromiseRef.current = null;
      setPhase("playing");
    } catch {
      setErrorDetail("fetch_network_error");
      setPhase("error");
    }
  }, [difficulty]);

  const startWithRelayQuestions = useCallback(() => {
    if (!Array.isArray(questionsOverride) || questionsOverride.length !== WORD_MATCH_TOTAL_QUESTIONS) {
      setPhase("error");
      setErrorDetail("relay_questions_invalid");
      return;
    }
    setQuestions(questionsOverride);
    setQuestionIndex(0);
    recordsRef.current = [];
    startedAtRef.current = new Date().toISOString();
    answerKeysPromiseRef.current = null;
    setPhase("playing");
  }, [questionsOverride]);

  // 접근 게이트 — 게스트는 회원 전용 안내, 미완성 프로필 회원은 프로필 완성 안내.
  useEffect(() => {
    if (isRelay) {
      startWithRelayQuestions();
      return;
    }
    if (gate.profileLoading) return;
    let cancelled = false;
    gate.requestStart(() => {
      if (!cancelled) {
        gate.clearBlock();
        loadQuestions();
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRelay, gate.profileLoading]);

  // 게이트 차단 시 안내 화면 전환
  useEffect(() => {
    if (!isRelay && gate.blockReason && phase !== "blocked" && phase !== "result") {
      setPhase("blocked");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gate.blockReason]);

  // ===== 카드 선택·판정 =====
  // PC: 클릭 또는 카드 드래그 / 모바일: 탭 또는 카드 드래그 모두 지원.
  // 드래그는 pointerdown(왼쪽 카드) → pointerup(오른쪽 카드 위) 흐름으로 처리한다.
  const dragActiveRef = useRef(false);
  const suppressClickUntilRef = useRef(0);
  const rightClickRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const handleLeftClick = (leftId) => {
    if (Date.now() < suppressClickUntilRef.current) return;
    if (judging || feedback || timeLeft === 0) return;
    if (matchedLeftIds.includes(leftId)) return;
    setSelectedLeftId(leftId);
  };

  const handleLeftPointerDown = (leftId) => {
    handleLeftClick(leftId);
    if (!judging && !feedback && timeLeft > 0 && !matchedLeftIds.includes(leftId)) {
      dragActiveRef.current = true;
      setDragging(true);
    }
  };

  useEffect(() => {
    if (!dragging) return;
    const clearDrag = () => {
      dragActiveRef.current = false;
      setDragging(false);
    };
    const onPointerUp = (e) => {
      clearDrag();
      suppressClickUntilRef.current = Date.now() + 450;
      if (!selectedLeftId) return;
      const target = document.elementFromPoint(e.clientX, e.clientY);
      const card = target && typeof target.closest === "function" ? target.closest("[data-wm-right-id]") : null;
      const rightId = card ? card.getAttribute("data-wm-right-id") : null;
      if (rightId && rightClickRef.current) rightClickRef.current(rightId);
    };
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", clearDrag);
    return () => {
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", clearDrag);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragging, selectedLeftId]);

  const handleRightClick = async (rightId) => {
    if (judging || feedback || timeLeft === 0) return;
    const leftId = selectedLeftId;
    if (!leftId) return;
    if (matchedPairs.some(([l, r]) => r === rightId || l === leftId)) return;

    // 두 번째 카드 — 서버 판정 결과와 무관하게 즉시 선택 상태를 표시한다.
    // 판정 자체는 여전히 서버 권위이며, 이 상태는 시각 반응용일 뿐이다.
    setPendingRightId(rightId);
    setJudging(true);
    const res = await judgeWordMatchPair({
      questionCode: current.question_code,
      leftId,
      rightId,
      difficulty,
    });
    setJudging(false);
    setPendingRightId(null);

    if (!res.ok) {
      // 판정 함수 오류 — 실수로 Count하지 않고 다시 시도하게 한다.
      setSelectedLeftId(null);
      setFeedback({ type: "judge_error", matchedCount: matchedPairsRef.current.length });
      advanceTimerRef.current = setTimeout(() => setFeedback(null), 1200);
      return;
    }

    if (res.isCorrect) {
      const nextPairs = [...matchedPairsRef.current, [leftId, rightId]];
      matchedPairsRef.current = nextPairs;
      setMatchedPairs(nextPairs);
      setMatchedLeftIds((prev) => [...prev, leftId]);
      setSelectedLeftId(null);
      if (nextPairs.length === (current.pair_count || 5)) {
        stopTimer();
        // 정답 key prefetch — CLEAR_FEEDBACK 대기와 병렬로 실행해 이후 UI 전환 지연을 제거한다.
        // 실패해도 저장·판정에는 영향이 없고, finishGame에서 기존 직접 호출로 fallback한다.
        if (!answerKeysPromiseRef.current) {
          answerKeysPromiseRef.current = fetchWordMatchAnswerKeys(
            questions.map((q) => q.question_code).filter(Boolean)
          )
            .then((res) => (res.ok ? res.answers : {}))
            .catch(() => ({}));
        }
        const record = buildRecord({
          answerStatus: "answered",
          isCorrect: true,
          matchedCount: nextPairs.length,
        });
        setFeedback({ type: "clear", matchedCount: nextPairs.length });
        advanceTimerRef.current = setTimeout(() => {
          setFeedback(null);
          advance(record);
        }, CLEAR_FEEDBACK_MS);
      }
    } else {
      mistakesRef.current += 1;
      setMistakes(mistakesRef.current);
      // 잘못 연결한 시도를 오답노트 표시용으로 기록한다(텍스트 기준).
      const wrongLeftText = (current.left_items || []).find((i) => i.id === leftId)?.text || leftId;
      const wrongRightText = (current.right_items || []).find((i) => i.id === rightId)?.text || rightId;
      wrongPairsRef.current = [...wrongPairsRef.current, [wrongLeftText, wrongRightText]];
      setSelectedLeftId(null);
      setWrongFlash({ leftId, rightId });
      if (wrongFlashTimerRef.current) clearTimeout(wrongFlashTimerRef.current);
      wrongFlashTimerRef.current = setTimeout(() => setWrongFlash(null), 450);
    }
  };
  // 드래그 pointerup 핸들러에서 최신 판정 함수를 사용하도록 참조를 갱신한다.
  rightClickRef.current = handleRightClick;

  // ===== 단판 렌더 =====
  if (!isRelay && (phase === "gate" || phase === "loading")) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
      </div>
    );
  }

  if (!isRelay && phase === "blocked") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white px-4">
        <div className="max-w-md rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-amber-500" />
          <h2 className="mt-3 text-lg font-bold text-slate-800">지금은 게임을 시작할 수 없어요</h2>
          <p className="mt-2 text-sm text-slate-600">
            {gate.blockReason === "GUEST_LIMIT" || gate.blockReason === "GUEST_NOT_ALLOWED"
              ? "단어 매칭은 회원 전용 게임이에요. 로그인하고 도전해 보세요!"
              : gate.blockReason === "PROFILE_INCOMPLETE"
              ? "학습 기록 저장을 위해 프로필을 먼저 완성해 주세요."
              : "게임 접근 조건을 확인하는 중이에요. 잠시 후 다시 시도해 주세요."}
          </p>
          <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
            <Link to="/login">
              <Button className="w-full bg-blue-600 hover:bg-blue-700 sm:w-auto">로그인</Button>
            </Link>
            <Link to="/games">
              <Button variant="outline" className="w-full sm:w-auto">게임 목록</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white px-4">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-slate-400" />
          <h2 className="mt-3 text-lg font-bold text-slate-800">문제를 불러올 수 없어요</h2>
          <p className="mt-2 text-sm text-slate-600">
            {errorDetail === "insufficient"
              ? "지금 준비된 문제가 부족해요. 관리자가 문제를 추가하면 바로 도전할 수 있어요."
              : "일시적인 오류가 발생했어요. 잠시 후 다시 시도해 주세요."}
          </p>
          <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
            <Button className="bg-blue-600 hover:bg-blue-700" onClick={isRelay ? () => window.location.reload() : loadQuestions}>
              다시 시도
            </Button>
            <Link to="/games">
              <Button variant="outline">게임 목록</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!isRelay && phase === "result") {
    return (
      <WordMatchResultScreen
        records={recordsRef.current}
        answerKeys={answersByKey}
        answerKeysLoading={answerKeysLoading}
        saveState={saveState}
        onRetrySave={() => lastSavePayloadRef.current && saveResult(lastSavePayloadRef.current)}
        difficulty={difficulty}
        onReplay={loadQuestions}
      />
    );
  }

  // ===== 플레이 화면 =====
  if (phase === "playing" && current) {
    const isClear = feedback?.type === "clear";
    const isTimeout = feedback?.type === "timeout";
    const isJudgeError = feedback?.type === "judge_error";
    const timeRatio = Math.max(0, Math.min(1, timeLeft / roundSeconds));
    return (
      <GameStageShell
        variant="frame"
        gameCode="word_match"
        gameName={GAME_DISPLAY_LABELS.word_match}
        levelLabel={getLevelLabel(difficulty)}
        backTo="/games/word-match"
        tutorial={tutorial}
      >
      <div className="game-viewport-shell flex min-h-screen flex-col bg-white">
        <div className="game-viewport-inner mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-5">
          {/* 헤더 — 좌: 뒤로(단판) / 중: 진행·카테고리 / 우: 남은 시간 + 게임 끝내기(단판) */}
          <div className="game-compact-header flex items-center justify-between gap-2">
            {!isRelay ? (
              <button
                type="button"
                onClick={() => setExitModal("back")}
                aria-label="뒤로가기"
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-full px-2.5 text-sm font-bold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline">뒤로</span>
              </button>
            ) : (
              <span className="w-2 shrink-0" aria-hidden="true" />
            )}
            <div className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 text-sm font-bold text-slate-800">
                문제 {questionIndex + 1}/10
              </span>
              <span className="hidden min-w-0 truncate rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 sm:inline">
                {current.category || "단어 매칭"}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1 text-sm font-bold text-slate-600 sm:gap-2">
              <Timer className={`h-4 w-4 ${timeLeft <= 10 ? "text-red-500" : "text-blue-600"}`} />
              <span className={timeLeft <= 10 ? "text-red-600" : "text-slate-700"}>{timeLeft}초</span>
              {!isRelay && (
                <button
                  type="button"
                  onClick={() => setExitModal("quit")}
                  aria-label="게임 끝내기"
                  className="ml-1 inline-flex min-h-[44px] items-center rounded-full px-2.5 text-sm font-bold text-slate-500 transition-colors hover:bg-slate-100 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                >
                  <span className="hidden sm:inline">게임 끝내기</span>
                  <span className="sm:hidden">종료</span>
                </button>
              )}
            </div>
          </div>

          {/* 진행 표시 */}
          <div className="game-progress mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-blue-500 transition-all duration-1000 ease-linear"
              style={{ width: `${timeRatio * 100}%` }}
            />
          </div>

          {/* 문제 프레임 */}
          <div className="game-problem-frame mt-4 flex flex-1 flex-col rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
            <p className="game-instruction text-xs font-medium text-slate-500">
              영어 카드를 선택한 뒤 뜻이 맞는 한국어 카드를 연결하세요. ({matchedPairs.length}/5)
            </p>

            <div className="mt-4 grid flex-1 grid-cols-2 gap-3 md:gap-5">
              {/* 영어 카드 */}
              <div className="flex flex-col gap-2 md:gap-3" data-tutorial="wm-left">
                {current.left_items.map((item) => {
                  const matched = matchedLeftIds.includes(item.id);
                  const selected = selectedLeftId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleLeftClick(item.id)}
                      onPointerDown={() => handleLeftPointerDown(item.id)}
                      disabled={matched || judging || !!feedback}
                      className={
                        "select-none rounded-xl border px-3 py-3 text-left text-sm font-semibold transition-colors md:px-4 md:py-4 md:text-base " +
                        (matched
                          ? "border-emerald-200 bg-emerald-50 text-emerald-600"
                          : selected
                          ? "border-blue-500 bg-blue-500 text-white shadow-[0_0_10px_rgba(59,130,246,0.35)]"
                          : wrongFlash?.leftId === item.id
                          ? "border-red-300 bg-red-50 text-red-600"
                          : "border-slate-200 bg-white text-slate-800 hover:border-blue-300 hover:bg-blue-50/50")
                      }
                    >
                      {item.text}
                      {matched && <CheckCircle2 className="ml-2 inline h-4 w-4" />}
                      {wrongFlash?.leftId === item.id && <XCircle className="ml-2 inline h-4 w-4" />}
                    </button>
                  );
                })}
              </div>

              {/* 한국어 카드 */}
              <div className="flex flex-col gap-2 md:gap-3" data-tutorial="wm-right">
                {current.right_items.map((item) => {
                  const matched = matchedPairs.some(([, r]) => r === item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-wm-right-id={item.id}
                      onClick={() => handleRightClick(item.id)}
                      disabled={matched || judging || !!feedback}
                      className={
                        "select-none rounded-xl border px-3 py-3 text-left text-sm font-semibold transition-colors md:px-4 md:py-4 md:text-base " +
                        (matched
                          ? "border-emerald-200 bg-emerald-50 text-emerald-600"
                          : pendingRightId === item.id
                          ? "border-blue-500 bg-blue-100 text-blue-700 animate-pulse"
                          : wrongFlash?.rightId === item.id
                          ? "border-red-300 bg-red-50 text-red-600"
                          : "border-slate-200 bg-white text-slate-800 hover:border-blue-300 hover:bg-blue-50/50")
                      }
                    >
                      {item.text}
                      {matched && <CheckCircle2 className="ml-2 inline h-4 w-4" />}
                      {wrongFlash?.rightId === item.id && <XCircle className="ml-2 inline h-4 w-4" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 피드백 */}
            <div className="game-feedback mt-4 min-h-[44px]">
              {judging && <p className="text-center text-sm font-medium text-slate-400">판정 중...</p>}
              {isClear && (
                <p className="flex items-center justify-center gap-2 text-center text-sm font-bold text-emerald-600">
                  <CheckCircle2 className="h-5 w-5" /> 5/5 매칭 완료! +5점
                </p>
              )}
              {isTimeout && (
                <p className="flex items-center justify-center gap-2 text-center text-sm font-bold text-red-600">
                  <AlertCircle className="h-5 w-5" /> 시간 종료 · {feedback.matchedCount}/5 매칭 · +{feedback.matchedCount}점
                </p>
              )}
              {isJudgeError && (
                <p className="text-center text-sm font-medium text-amber-600">
                  일시적 판정 오류 — 같은 카드를 다시 선택해 주세요.
                </p>
              )}
              {!feedback && !judging && (
                <p className="text-center text-xs font-medium text-slate-400">
                  실수 {mistakes}회
                </p>
              )}
            </div>
          </div>
        </div>

        {/* 이탈 확인 모달 — 뒤로가기 / 게임 끝내기 */}
        {!isRelay && (
          <>
            <WordMatchExitModal
              open={exitModal === "back"}
              title="게임을 나가시겠어요?"
              description="현재 진행 중인 게임 기록은 저장되지 않습니다."
              cancelLabel="계속하기"
              confirmLabel="나가기"
              onCancel={cancelExitBack}
              onConfirm={() => exitGame("/games/word-match")}
            />
            <WordMatchExitModal
              open={exitModal === "quit"}
              title="게임을 끝낼까요?"
              description="아직 게임이 완료되지 않았습니다. 중간에 종료하면 이번 점수는 저장되지 않습니다."
              cancelLabel="계속 게임하기"
              confirmLabel="게임학습으로 이동"
              onCancel={() => setExitModal(null)}
              onConfirm={() => exitGame("/games")}
            />
          </>
        )}
      </div>
      </GameStageShell>
    );
  }

  // 릴레이에서 위 상태에 해당하지 않으면(로딩 등) 기본 로딩
  return (
    <div className="flex min-h-screen items-center justify-center bg-white">
      <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
    </div>
  );
}