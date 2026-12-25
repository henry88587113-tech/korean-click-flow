import React, { useState, useEffect, useMemo, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { gradeTypingAnswer } from "@/lib/typingAnswerUtils";
import { COMMON_GAME_RULES, POINTS_PER_CORRECT } from "@/lib/gameRulesConfig";
import { createAnswerRecord } from "@/lib/gameEngine";
import {
  Keyboard,
  Clock,
  Trophy,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Home,
  RotateCcw,
  ArrowLeft,
  Loader2,
  Save,
  FileSearch,
  ListChecks,
} from "lucide-react";
import { useGuestTrial } from "@/hooks/useGuestTrial";
import { useGameResultSave } from "@/hooks/useGameResultSave";
import GuestTrialLimitDialog from "@/components/auth/GuestTrialLimitDialog";
import GuestTrialBadge from "@/components/games/GuestTrialBadge";
import GuestAnswerReviewModal from "@/components/games/GuestAnswerReviewModal";
import { RELAY_EXECUTION_MODE, normalizeRelayGameResult } from "@/lib/relayRunnerContract";
import { useMobileGameViewport } from "@/hooks/useMobileGameViewport";
import MeaningPronunciation from "@/components/games/MeaningPronunciation";
import WrongAnswerPractice from "@/components/games/WrongAnswerPractice";
import GameBottomActionBar from "@/components/games/GameBottomActionBar";
import GameStageShell from "@/components/games/GameStageShell";
import { useGameTutorial } from "@/hooks/useGameTutorial";
import { useI18n } from "@/i18n/I18nContext";
import { loadGameSession, saveGameSession, clearGameSession } from "@/lib/gameSession";
import ResultCelebration from "@/components/games/ResultCelebration";

function formatTime(seconds) {
  const m = Math.floor(seconds / 60).toString().padStart(2, "0");
  const s = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

function generateClientId(prefix) {
  const timestamp = Date.now();
  const random = Math.random().toString(36).slice(2, 11);
  return `${prefix}_${timestamp}_${random}`;
}

// 문제 항목을 공통 타이핑 표시 구조로 정규화
function normalizeQuestion(q) {
  if (typeof q === "string") {
    return {
      sentence: q,
      meaning: "",
      pronunciation: "",
      pronunciation_symbol: "",
      question_code: "",
      source_batch_code: "",
    };
  }
  return {
    sentence: q.sentence ?? q.prompt ?? q.verb_prompt ?? "",
    meaning: q.meaning ?? "",
    pronunciation: q.pronunciation ?? "",
    pronunciation_symbol: q.pronunciation_symbol ?? "",
    question_code: q.question_code ?? "",
    source_batch_code: q.source_batch_code ?? "",
  };
}

// 난이도별 테마 (모든 클래스는 리터럴 문자열 — Tailwind purge 대상)
const THEMES = {
  beginner: {
    logoBg: "bg-blue-600",
    primaryBtn: "bg-blue-600 hover:bg-blue-700",
    badge: "bg-blue-100 text-blue-700",
    dot: "bg-blue-500",
    progress: "bg-blue-500",
    outlineBtn: "border-blue-200 text-blue-700 hover:bg-blue-50",
    inputFocus: "focus:border-blue-400 focus:ring-blue-100",
    trophyBg: "bg-amber-100",
    trophyText: "text-amber-600",
  },
  intermediate: {
    logoBg: "bg-amber-500",
    primaryBtn: "bg-amber-500 hover:bg-amber-600",
    badge: "bg-amber-100 text-amber-700",
    dot: "bg-amber-500",
    progress: "bg-amber-500",
    outlineBtn: "border-amber-200 text-amber-700 hover:bg-amber-50",
    inputFocus: "focus:border-amber-400 focus:ring-amber-100",
    trophyBg: "bg-amber-100",
    trophyText: "text-amber-600",
  },
  advanced: {
    logoBg: "bg-emerald-600",
    primaryBtn: "bg-emerald-600 hover:bg-emerald-700",
    badge: "bg-emerald-100 text-emerald-700",
    dot: "bg-emerald-600",
    progress: "bg-emerald-600",
    outlineBtn: "border-emerald-200 text-emerald-700 hover:bg-emerald-50",
    inputFocus: "focus:border-emerald-400 focus:ring-emerald-100",
    trophyBg: "bg-emerald-100",
    trophyText: "text-emerald-600",
  },
};

function GameHeader({ theme, title, onQuit = undefined }) {
  const { t } = useI18n();
  return (
    <header className="game-mobile-header sticky top-0 z-40 border-b border-slate-100 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <Link to="/" className="flex items-center gap-2 font-bold text-slate-800">
          <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${theme.logoBg} text-white`}>
            <Keyboard className="h-5 w-5" />
          </span>
          말문클릭
        </Link>
        <span className="text-sm font-semibold text-slate-600">{title}</span>
        {onQuit && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onQuit}
            className="text-red-500 hover:bg-red-50 hover:text-red-600"
          >
            {t("p2.game.quitGame")}
          </Button>
        )}
      </div>
    </header>
  );
}

export default function TypingGameRunner({ config, executionMode = "single", relayContext = null, questionsOverride = null, onRelayComplete = null }) {
  const isRelay = executionMode === RELAY_EXECUTION_MODE;
  const {
    level,
    title,
    questions: configQuestions,
    timeLimit,
    scorePerQuestion = POINTS_PER_CORRECT,
    questionSource = "static",
    availableQuestionCount = 0,
    gameType = "typing",
    language = "korean",
  } = config;

  // 릴레이 모드: 서버가 미리 구성한 questionsOverride만 사용. 단판에서는 무시.
  const questionsOverrideArray = Array.isArray(questionsOverride) ? questionsOverride : [];
  const relayQuestionCount = relayContext?.question_count ?? 0;
  const relayValid = !isRelay || (questionsOverrideArray.length === relayQuestionCount && relayQuestionCount > 0);
  const relayInvalid = isRelay && !relayValid;
  // 새로고침(F5) 이어하기 — 남겨 둔 판이 있으면 그 문제 목록·진행으로 이어서 시작한다.
  //  (뮤즈 검수 FAIL: 타이핑 Q3/10·100점에서 새로고침하면 시작 화면으로 돌아가 진행이 사라짐)
  const [resumeSession] = useState(() =>
    isRelay ? null : loadGameSession("typing", `${gameType}:${level}`)
  );
  const questions = isRelay
    ? questionsOverrideArray
    : resumeSession?.questions?.length
      ? resumeSession.questions
      : configQuestions;

  const theme = THEMES[level] ?? THEMES.beginner;
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const isSubmittingRef = useRef(false);
  const advanceTimerRef = useRef(null);

  const { isGuest, trialState, canStart, markCompleted } = useGuestTrial();
  const { saveState, saveResult, retrySave, resetSave } = useGameResultSave();
  const [showLimitDialog, setShowLimitDialog] = useState(false);
  const clientSessionIdRef = useRef(null);
  const clientLearningSessionIdRef = useRef(null);
  const hasMarkedCompletionRef = useRef(false);
  const saveStartedRef = useRef(false);
  const gameStartedAtRef = useRef(Number(resumeSession?.startedAtMs) || null);
  const currentQuestionStartedAtRef = useRef(null);
  const [answerRecords, setAnswerRecords] = useState(() =>
    Array.isArray(resumeSession?.answerRecords) ? resumeSession.answerRecords : []
  );
  const currentRecordedIndexRef = useRef(Number(resumeSession?.lastRecordedIndex));
  const userInputRef = useRef("");
  const relayCompletionSentRef = useRef(false);

  const normalizedQuestions = useMemo(
    () => (questions || [])
      .map(normalizeQuestion)
      .filter((question) => question.sentence)
      .slice(0, 10),
    [questions]
  );
  const TOTAL_QUESTIONS = normalizedQuestions.length;
  const backPath = gameType === "verb_typing" ? "/practice?game=verb_typing" : "/games/typing";

  const [gameState, setGameState] = useState(() => (isRelay || resumeSession ? "playing" : "intro"));
  const [currentIndex, setCurrentIndex] = useState(() => Math.max(0, Number(resumeSession?.currentIndex) || 0));
  const [score, setScore] = useState(() => Number(resumeSession?.score) || 0);
  const [correctCount, setCorrectCount] = useState(() => Number(resumeSession?.correctCount) || 0);
  const [wrongCount, setWrongCount] = useState(() => Number(resumeSession?.wrongCount) || 0);
  const [timeLeft, setTimeLeft] = useState(timeLimit);
  const [userInput, setUserInput] = useState("");
  const [feedback, setFeedback] = useState(null);
  // 오답 진단 문구 — 왜 틀렸는지(한글 아님·글자 누락·순서 등)를 화면에 보여 준다.
  const [feedbackDetail, setFeedbackDetail] = useState("");
  const [, setAttemptCount] = useState(0);
  const [inputDisabled, setInputDisabled] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [emptyWarning, setEmptyWarning] = useState(false);
  const [showQuitConfirm, setShowQuitConfirm] = useState(false);
  const [showGuestAnswerModal, setShowGuestAnswerModal] = useState(false);
  const [resultViewMode, setResultViewMode] = useState("wrong");
  const [startTime, setStartTime] = useState(() => Number(resumeSession?.startTime) || null);
  const [totalTime, setTotalTime] = useState(0);
  const [resumeNotice, setResumeNotice] = useState(
    resumeSession ? `이어서 계속합니다 · ${Math.max(1, Number(resumeSession.currentIndex) + 1)}번째 문제부터` : ""
  );

  // 🎮 인터랙티브 튜토리얼 — 첫 문제가 실제로 뜰 때(gameState=playing) 처음 1번 자동 표시
  const tutorial = useGameTutorial("typing", { ready: gameState === "playing" });

  // Timer countdown — setInterval 1개로 관리. retry·null일 때 계속 실행, 최종 정답·오답·시간종료 시 정지
  useEffect(() => {
    if (gameState !== "playing") return;
    if (showQuitConfirm) return;
    if (tutorial.open) return; // 🎮 튜토리얼이 열린 동안 문제 타이머 일시정지

    const isFinalFeedback =
      feedback === "correct" ||
      feedback === "wrong" ||
      feedback === "timeout";

    if (isFinalFeedback) return;

    const intervalId = setInterval(() => {
      setTimeLeft((previous) => {
        if (previous <= 1) {
          return 0;
        }
        return previous - 1;
      });
    }, 1000);

    return () => {
      clearInterval(intervalId);
    };
  }, [gameState, showQuitConfirm, feedback, tutorial.open]);

  // Timeout handler — 문제당 1회
  useEffect(() => {
    if (
      gameState === "playing" &&
      timeLeft === 0 &&
      feedback !== "correct" &&
      feedback !== "wrong" &&
      feedback !== "timeout"
    ) {
      let timeoutNextRecords = answerRecords;
      if (currentRecordedIndexRef.current !== currentIndex) {
        currentRecordedIndexRef.current = currentIndex;
        const timeoutQuestion = normalizedQuestions[currentIndex];
        const timeoutTarget = timeoutQuestion?.sentence ?? "";
        const timeoutAnsweredAt = new Date().toISOString();
        const timeoutTimeSpent = Math.max(
          0,
          Math.round((Date.now() - (currentQuestionStartedAtRef.current || Date.now())) / 1000)
        );
        const timeoutRecord = createAnswerRecord({
          questionIndex: currentIndex,
          prompt: timeoutTarget,
          userAnswer: userInputRef.current,
          correctAnswer: timeoutTarget,
          isCorrect: false,
          points: 0,
          maxPoints: scorePerQuestion,
          timeSpentSeconds: timeoutTimeSpent,
          answeredAt: timeoutAnsweredAt,
          errorType: "timeout",
          errorDetail: t("p2.game.timeUp"),
          explanation: t("p2.game.timeUp"),
          answerStatus: "timeout",
          languageType: language,
          gameType,
          level,
          meaning: timeoutQuestion?.meaning,
          pronunciation: timeoutQuestion?.pronunciation,
          pronunciationSymbol: timeoutQuestion?.pronunciation_symbol,
          questionCode: timeoutQuestion?.question_code,
          sourceBatchCode: timeoutQuestion?.source_batch_code,
        });
        timeoutNextRecords = [...answerRecords, timeoutRecord];
        setAnswerRecords(timeoutNextRecords);
      }
      setWrongCount((c) => c + 1);
      setFeedback("timeout");
      setInputDisabled(true);
      isSubmittingRef.current = false;
      setIsSubmitting(false);
      // AUTO NEXT V1: 시간종료도 800ms 후 기존 goToNextQuestion 자동 호출.
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = setTimeout(() => {
        advanceTimerRef.current = null;
        goToNextQuestion(timeoutNextRecords);
      }, COMMON_GAME_RULES.autoAdvanceDelayMs);
      }
      }, [timeLeft, gameState, feedback, currentIndex]);

  // Auto-focus input
  useEffect(() => {
    if (gameState === "playing" && !inputDisabled && feedback !== "correct" && !showQuitConfirm) {
      inputRef.current?.focus();
    }
  }, [currentIndex, feedback, inputDisabled, gameState, showQuitConfirm]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (advanceTimerRef.current) {
        clearTimeout(advanceTimerRef.current);
      }
    };
  }, []);

  useMobileGameViewport();

  // 로그인 회원 결과 저장 (결과 화면 진입 시 1회만)
  useEffect(() => {
    if (gameState !== "result") return;
    if (isRelay) return; // 릴레이 모드에서는 개별 저장 금지
    if (isGuest) return;
    if (saveStartedRef.current) return;
    if (!clientSessionIdRef.current || !clientLearningSessionIdRef.current) return;
    saveStartedRef.current = true;

    const lastRecord = answerRecords[answerRecords.length - 1];
    saveResult({
      difficulty: level,
      gameType,
      totalQuestions: TOTAL_QUESTIONS,
      answerRecords,
      score,
      correctCount,
      wrongCount,
      startedAt: gameStartedAtRef.current,
      endedAt: lastRecord?.answeredAt || new Date().toISOString(),
      clientSessionId: clientSessionIdRef.current,
      clientLearningSessionId: clientLearningSessionIdRef.current,
    });
  }, [gameState]);

  const handleStart = () => {
    if (isGuest) {
      const check = canStart();
      if (!check.allowed) {
        setShowLimitDialog(true);
        return;
      }
    }
    clientSessionIdRef.current = generateClientId("game");
    clientLearningSessionIdRef.current = generateClientId("learning");
    hasMarkedCompletionRef.current = false;
    saveStartedRef.current = false;
    relayCompletionSentRef.current = false;
    resetSave();
    setAnswerRecords([]);
    currentRecordedIndexRef.current = -1;
    clearGameSession("typing", `${gameType}:${level}`);
    setGameState("playing");
    setCurrentIndex(0);
    setScore(0);
    setCorrectCount(0);
    setWrongCount(0);
    setTimeLeft(timeLimit);
    setUserInput("");
    userInputRef.current = "";
    setFeedback(null);
    setFeedbackDetail("");
    setAttemptCount(0);
    setInputDisabled(false);
    setIsSubmitting(false);
    isSubmittingRef.current = false;
    setStartTime(Date.now());
    setTotalTime(0);
    gameStartedAtRef.current = Date.now();
    currentQuestionStartedAtRef.current = Date.now();
  };

  // 릴레이 완료 — setTimeout 클로저가 이전 렌더의 answerRecords를 캡처할 수 있어
  // 항상 호출 시점에 전달된 최신 records 배열을 우선 사용한다(stale state 방지).
  const finishRelay = (records) => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    if (relayCompletionSentRef.current) return;
    relayCompletionSentRef.current = true;
    const safeRecords = Array.isArray(records) ? records : answerRecords;
    const lastRecord = safeRecords[safeRecords.length - 1];
    const result = normalizeRelayGameResult({
      gameType,
      questions: normalizedQuestions,
      answerRecords: safeRecords,
      startedAt: gameStartedAtRef.current ? new Date(gameStartedAtRef.current).toISOString() : null,
      endedAt: lastRecord?.answeredAt || new Date().toISOString(),
    });
    if (typeof onRelayComplete === "function") onRelayComplete(result);
  };

  const goToNextQuestion = (records) => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    if (currentIndex >= TOTAL_QUESTIONS - 1) {
      if (isRelay) {
        finishRelay(records);
        return;
      }
      setTotalTime(Math.floor((Date.now() - startTime) / 1000));
      setGameState("result");
      if (isGuest && clientSessionIdRef.current && !hasMarkedCompletionRef.current) {
        hasMarkedCompletionRef.current = true;
        markCompleted(clientSessionIdRef.current);
      }
      return;
    }
    setCurrentIndex((i) => i + 1);
    setTimeLeft(timeLimit);
    setFeedback(null);
    setFeedbackDetail("");
    setUserInput("");
    userInputRef.current = "";
    setAttemptCount(0);
    setInputDisabled(false);
    setIsSubmitting(false);
    isSubmittingRef.current = false;
    currentQuestionStartedAtRef.current = Date.now();
  };

  // 진행 상황을 브라우저에 남긴다 — 새로고침(F5)해도 보던 문제·점수에서 이어진다.
  useEffect(() => {
    if (isRelay) return;
    if (gameState !== "playing" || !normalizedQuestions.length) return;
    saveGameSession("typing", `${gameType}:${level}`, {
      questions: normalizedQuestions,
      currentIndex,
      answerRecords,
      score,
      correctCount,
      wrongCount,
      lastRecordedIndex: currentRecordedIndexRef.current,
      startedAtMs: gameStartedAtRef.current,
      startTime,
    });
  }, [isRelay, gameType, level, gameState, normalizedQuestions, currentIndex, answerRecords, score, correctCount, wrongCount, startTime]);

  // 결과 화면에 도착했거나 새 판을 시작했으면 남긴 진행을 지운다.
  useEffect(() => {
    if (isRelay) return;
    if (gameState === "result") clearGameSession("typing", `${gameType}:${level}`);
  }, [isRelay, gameType, level, gameState]);

  // 이어하기 안내는 몇 초만 보여 주고 사라지게 한다.
  useEffect(() => {
    if (!resumeNotice) return undefined;
    const id = setTimeout(() => setResumeNotice(""), 4000);
    return () => clearTimeout(id);
  }, [resumeNotice]);

  const handleSubmit = () => {
    if (isSubmittingRef.current || inputDisabled) return;

    const trimmed = userInput.trim();
    if (trimmed === "") {
      setEmptyWarning(true);
      setTimeout(() => setEmptyWarning(false), 2000);
      return;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    const currentQuestion = normalizedQuestions[currentIndex];
    const target = currentQuestion.sentence;
    const result = gradeTypingAnswer(userInput, target);
    const answeredAt = new Date().toISOString();
    const timeSpentSeconds = Math.max(
      0,
      Math.round((Date.now() - (currentQuestionStartedAtRef.current || Date.now())) / 1000)
    );

    if (result.isCorrect) {
      // 정답: 기록, 점수, 800ms 후 자동 이동
      // 최신 records 배열을 명시적으로 만들어 setTimeout 클로저로 전달(stale state 방지).
      let nextRecords = answerRecords;
      if (currentRecordedIndexRef.current !== currentIndex) {
        currentRecordedIndexRef.current = currentIndex;
        const newRecord = createAnswerRecord({
          questionIndex: currentIndex,
          prompt: target,
          userAnswer: userInput,
          correctAnswer: target,
          isCorrect: true,
          points: scorePerQuestion,
          maxPoints: scorePerQuestion,
          timeSpentSeconds,
          answeredAt,
          normalizedUserAnswer: result.normalizedUserAnswer,
          normalizedCorrectAnswer: result.normalizedCorrectAnswer,
          errorType: "none",
          errorDetail: result.errorDetail,
          explanation: result.errorDetail,
          answerStatus: "answered",
          languageType: language,
          gameType,
          level,
          meaning: currentQuestion.meaning,
          pronunciation: currentQuestion.pronunciation,
          pronunciationSymbol: currentQuestion.pronunciation_symbol,
          questionCode: currentQuestion.question_code,
          sourceBatchCode: currentQuestion.source_batch_code,
        });
        nextRecords = [...answerRecords, newRecord];
        setAnswerRecords(nextRecords);
      }
      setFeedback("correct");
      setCorrectCount((c) => c + 1);
      setScore((s) => s + scorePerQuestion);
      setInputDisabled(true);
      // 판정 잠금 유지 — 같은 문제 중복 채점 방지 (goToNextQuestion에서 해제)
      setIsSubmitting(false);
      advanceTimerRef.current = setTimeout(() => {
        goToNextQuestion(nextRecords);
      }, COMMON_GAME_RULES.autoAdvanceDelayMs);
      return;
    }

    // 오답 처리 — 문제당 1회 판정, 재입력 금지, 1.2초 후 자동 이동
    // 최신 records 배열을 명시적으로 만들어 setTimeout 클로저로 전달(stale state 방지).
    let nextRecords = answerRecords;
    if (currentRecordedIndexRef.current !== currentIndex) {
      currentRecordedIndexRef.current = currentIndex;
      const newRecord = createAnswerRecord({
        questionIndex: currentIndex,
        prompt: target,
        userAnswer: userInput,
        correctAnswer: target,
        isCorrect: false,
        points: 0,
        maxPoints: scorePerQuestion,
        timeSpentSeconds,
        answeredAt,
        normalizedUserAnswer: result.normalizedUserAnswer,
        normalizedCorrectAnswer: result.normalizedCorrectAnswer,
        errorType: result.errorType,
        errorDetail: result.errorDetail,
        explanation: result.errorDetail,
        answerStatus: "answered",
        languageType: language,
        gameType,
        level,
        meaning: currentQuestion.meaning,
        pronunciation: currentQuestion.pronunciation,
        pronunciationSymbol: currentQuestion.pronunciation_symbol,
        questionCode: currentQuestion.question_code,
        sourceBatchCode: currentQuestion.source_batch_code,
      });
      nextRecords = [...answerRecords, newRecord];
      setAnswerRecords(nextRecords);
    }
    setFeedback("wrong");
    setFeedbackDetail(result.errorDetail || "");
    setWrongCount((c) => c + 1);
    setInputDisabled(true);
    // 판정 잠금 유지 — 같은 문제 중복 채점 방지 (goToNextQuestion에서 해제)
    setIsSubmitting(false);
    // AUTO NEXT V1: 오답도 800ms 후 자동 이동(정답·오답 동일 800ms).
    advanceTimerRef.current = setTimeout(() => {
      goToNextQuestion(nextRecords);
    }, COMMON_GAME_RULES.feedbackDelayMs);
    };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleRestart = () => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    hasMarkedCompletionRef.current = false;
    saveStartedRef.current = false;
    relayCompletionSentRef.current = false;
    clientSessionIdRef.current = null;
    clientLearningSessionIdRef.current = null;
    gameStartedAtRef.current = null;
    currentQuestionStartedAtRef.current = null;
    resetSave();
    setAnswerRecords([]);
    currentRecordedIndexRef.current = -1;
    clearGameSession("typing", `${gameType}:${level}`);
    setGameState("intro");
    setCurrentIndex(0);
    setScore(0);
    setCorrectCount(0);
    setWrongCount(0);
    setTimeLeft(timeLimit);
    setUserInput("");
    userInputRef.current = "";
    setFeedback(null);
    setFeedbackDetail("");
    setAttemptCount(0);
    setInputDisabled(false);
    setIsSubmitting(false);
    isSubmittingRef.current = false;
    setShowQuitConfirm(false);
    setResultViewMode("wrong");
    setStartTime(null);
    setTotalTime(0);
  };

  const handleViewAnswers = () => {
    if (isGuest) {
      setShowGuestAnswerModal(true);
      return;
    }
    if (saveState !== "saved") return;
    const sid = clientSessionIdRef.current;
    if (!sid) return;
    navigate(`/my-learning?view=answers&client_session_id=${encodeURIComponent(sid)}`);
  };

  const accuracy = TOTAL_QUESTIONS > 0 ? Math.round((correctCount / TOTAL_QUESTIONS) * 100) : 0;
  const wrongAnswerRecords = useMemo(() => answerRecords.filter((record) => !record.isCorrect), [answerRecords]);
  const visibleAnswerRecords = resultViewMode === "wrong" ? wrongAnswerRecords : [...answerRecords].sort((a, b) => a.questionIndex - b.questionIndex);

  const { t } = useI18n();
  const retryPolicyText = t("p2.game.retryPolicy");

  // 릴레이 문제 구성 오류 — 실행하지 않고 명확한 오류 반환
  if (relayInvalid) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white px-4">
        <div className="max-w-md rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-red-500" />
          <h2 className="mt-3 text-lg font-bold text-slate-800">{t("p2.game.relayErrorTitle")}</h2>
          <p className="mt-2 text-sm text-slate-600">{t("p2.game.relayErrorDesc")}</p>
        </div>
      </div>
    );
  }

  // -- INTRO SCREEN --
  if (gameState === "intro") {
    return (
      <div className="min-h-screen bg-white">
        <GameHeader theme={theme} title={title} />
        <div className="mx-auto max-w-2xl px-4 py-12 md:py-16">
          <div className="text-center">
            <h1 className="text-3xl font-bold text-slate-800 md:text-4xl">{title}</h1>
            <p className="mt-4 text-base text-slate-600 md:text-lg">
              {t("p2.game.typeInstruction")}
            </p>
          </div>

          <div className="mt-8 rounded-2xl border-2 border-slate-100 bg-slate-50 p-6">
            <h2 className="text-sm font-bold text-slate-700">{t("p2.game.gameInfo")}</h2>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li className="flex items-center gap-2">
                <span className={`h-1.5 w-1.5 rounded-full ${theme.dot}`} /> {t("p2.game.questionCount", { count: TOTAL_QUESTIONS })}
              </li>
              <li className="flex items-center gap-2">
                <span className={`h-1.5 w-1.5 rounded-full ${theme.dot}`} /> {t("p2.game.perQuestionTime", { count: timeLimit })}
              </li>
              <li className="flex items-center gap-2">
                <span className={`h-1.5 w-1.5 rounded-full ${theme.dot}`} /> {retryPolicyText}
              </li>
              <li className="flex items-center gap-2">
                <span className={`h-1.5 w-1.5 rounded-full ${theme.dot}`} /> {t("p2.game.exactMatch")}
              </li>
            </ul>
          </div>

          {questionSource === "question-bank" && (
            <p className="mt-5 text-center text-xs font-medium text-emerald-600">
              {t("p2.game.questionBankInfo", { count: availableQuestionCount.toLocaleString() })}
            </p>
          )}

          {questionSource === "fallback" && (
            <p className="mt-5 text-center text-xs font-medium text-amber-600">
              {t("p2.game.fallbackInfo")}
            </p>
          )}

          {isGuest && (
            <div className="mt-6 text-center">
              <GuestTrialBadge
                completedPlayCount={trialState.completedPlayCount}
                remainingPlayCount={trialState.remainingPlayCount}
              />
            </div>
          )}

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <Button onClick={handleStart} className={`rounded-xl px-8 py-3 text-base ${theme.primaryBtn}`}>
              {t("p2.game.startBtn")}
            </Button>
            <Link to={backPath}>
              <Button variant="outline" className={`w-full rounded-xl px-8 py-3 text-base sm:w-auto ${theme.outlineBtn}`}>
                <ArrowLeft className="mr-2 h-5 w-5" />
                {t("p2.game.backToLevel")}
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // -- RESULT SCREEN --
  if (gameState === "result") {
    return (
      <div className="min-h-screen bg-white">
        <GameHeader theme={theme} title={title} />
        <div className="mx-auto max-w-2xl px-4 py-12 md:py-16">
          <div className="text-center">
            <div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl ${theme.trophyBg}`}>
              <Trophy className={`h-8 w-8 ${theme.trophyText}`} />
            </div>
            <h1 className="mt-5 text-2xl font-bold text-slate-800 md:text-3xl">{title} {t("p2.game.resultSuffix")}</h1>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3">
            <div className="rounded-2xl border-2 border-slate-100 bg-white p-4 text-center shadow-sm">
              <p className="text-xs font-medium text-slate-500">{t("p2.result.totalQuestions")}</p>
              <p className="mt-1 text-2xl font-bold text-slate-800">{TOTAL_QUESTIONS}</p>
            </div>
            <div className="rounded-2xl border-2 border-emerald-100 bg-emerald-50 p-4 text-center shadow-sm">
              <p className="text-xs font-medium text-emerald-600">{t("p2.result.correctCount")}</p>
              <p className="mt-1 text-2xl font-bold text-emerald-700">{correctCount}</p>
            </div>
            <div className="rounded-2xl border-2 border-red-100 bg-red-50 p-4 text-center shadow-sm">
              <p className="text-xs font-medium text-red-600">{t("p2.result.wrongCount")}</p>
              <p className="mt-1 text-2xl font-bold text-red-700">{wrongCount}</p>
            </div>
            <div className="rounded-2xl border-2 border-blue-100 bg-blue-50 p-4 text-center shadow-sm">
              <p className="text-xs font-medium text-blue-600">{t("p2.result.accuracy")}</p>
              <p className="mt-1 text-2xl font-bold text-blue-700">{accuracy}%</p>
            </div>
            <div className="rounded-2xl border-2 border-amber-100 bg-amber-50 p-4 text-center shadow-sm">
              <p className="text-xs font-medium text-amber-600">{t("p2.result.finalScore")}</p>
              <p className="mt-1 text-2xl font-bold text-amber-700">{score}</p>
            </div>
            <div className="rounded-2xl border-2 border-slate-100 bg-white p-4 text-center shadow-sm">
              <p className="text-xs font-medium text-slate-500">{t("p2.result.totalTime")}</p>
              <p className="mt-1 text-2xl font-bold text-slate-800">{formatTime(totalTime)}</p>
            </div>
          </div>

          <div className="mt-4 flex justify-center">
            <ResultCelebration gameKey="typing" accuracy={accuracy} score={score} />
          </div>

          {/* 저장 상태 */}
          <div className="mt-6">
            {isGuest ? (
              <p className="rounded-xl bg-slate-50 px-4 py-3 text-center text-sm text-slate-500">
                {t("p2.game.guestNotSaved")}
              </p>
            ) : saveState === "saving" ? (
              <div className="flex items-center justify-center gap-2 rounded-xl bg-blue-50 px-4 py-3 text-center text-sm font-medium text-blue-700">
                <Loader2 className="h-4 w-4 animate-spin" />
                {t("p2.result.savingRecords")}
              </div>
            ) : saveState === "saved" ? (
              <div className="flex items-center justify-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-center text-sm font-medium text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                {t("p2.result.savedRecords")}
              </div>
            ) : saveState === "error" ? (
              <div className="rounded-xl border-2 border-red-100 bg-red-50 px-4 py-3 text-center">
                <div className="flex items-center justify-center gap-2 text-sm font-medium text-red-600">
                  <AlertCircle className="h-4 w-4" />
                  {t("p2.result.saveFailRecords")}
                </div>
                <Button
                  onClick={() => {
                    const lastRecord = answerRecords[answerRecords.length - 1];
                    retrySave({
                      difficulty: level,
                      gameType,
                      totalQuestions: TOTAL_QUESTIONS,
                      answerRecords,
                      score,
                      correctCount,
                      wrongCount,
                      startedAt: gameStartedAtRef.current,
                      endedAt: lastRecord?.answeredAt || new Date().toISOString(),
                      clientSessionId: clientSessionIdRef.current,
                      clientLearningSessionId: clientLearningSessionIdRef.current,
                    });
                  }}
                  variant="outline"
                  className="mt-3 h-11 rounded-xl border-red-200 px-6 text-red-600 hover:bg-red-50"
                >
                  <Save className="mr-2 h-4 w-4" />
                  {t("p2.result.retrySave")}
                </Button>
              </div>
            ) : null}
          </div>

          <div className="mt-6 flex justify-center gap-2">
            <Button
              type="button"
              onClick={() => setResultViewMode("wrong")}
              variant={resultViewMode === "wrong" ? "default" : "outline"}
              className="h-11 rounded-xl px-4 text-sm"
            >
              <FileSearch className="mr-2 h-4 w-4" />
              {t("p2.result.viewWrongOnly")}
            </Button>
            <Button
              type="button"
              onClick={() => setResultViewMode("all")}
              variant={resultViewMode === "all" ? "default" : "outline"}
              className="h-11 rounded-xl px-4 text-sm"
            >
              <ListChecks className="mr-2 h-4 w-4" />
              {t("p2.result.viewAllAnswers")}
            </Button>
          </div>

          <div className="mt-5 space-y-3">
            {resultViewMode === "wrong" && wrongAnswerRecords.length === 0 ? (
              <div className="rounded-2xl border-2 border-emerald-100 bg-emerald-50 p-6 text-center text-sm font-bold text-emerald-700">
                {t("p2.result.noWrong")}
              </div>
            ) : (
              visibleAnswerRecords.map((record) => (
                <div key={`typing-review-${record.questionIndex}`} className={`rounded-xl border-2 p-4 ${record.isCorrect ? "border-emerald-100 bg-emerald-50" : "border-red-100 bg-red-50"}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-700">{t("p2.result.questionNumber", { n: record.questionIndex + 1 })}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${record.isCorrect ? "bg-emerald-200 text-emerald-700" : "bg-red-200 text-red-700"}`}>
                      {record.isCorrect ? t("game.correct") : t("game.wrong")}
                    </span>
                  </div>
                  <p className="mt-2 break-keep text-sm font-semibold text-slate-800" dir="auto">{record.prompt}</p>
                  <p className="mt-2 text-sm text-slate-600" dir="auto">{t("p2.result.myChoice")}: <b>{record.userAnswer || t("p2.result.noSelection")}</b></p>
                  <p className="mt-1 text-sm text-emerald-700" dir="auto">{t("p2.result.correctAnswer")}: <b>{record.correctAnswer}</b></p>
                </div>
              ))
            )}
          </div>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-center">
            <WrongAnswerPractice records={answerRecords} />
            <Button onClick={handleRestart} className={`rounded-xl px-8 py-3 text-base ${theme.primaryBtn}`}>
              <RotateCcw className="mr-2 h-5 w-5" />
              {t("game.retry")}
            </Button>
            {isGuest ? (
              <Button
                onClick={handleViewAnswers}
                variant="outline"
                className="h-11 w-full rounded-xl px-8 py-3 text-base sm:w-auto"
              >
                <FileSearch className="mr-2 h-5 w-5" />
                {t("p2.result.viewWrong")}
              </Button>
            ) : saveState === "saving" ? (
              <Button
                disabled
                variant="outline"
                className="h-11 w-full rounded-xl px-8 py-3 text-base text-slate-400 sm:w-auto"
              >
                <FileSearch className="mr-2 h-5 w-5" />
                {t("p2.result.saveAfterDone")}
              </Button>
            ) : saveState === "saved" ? (
              <Button
                onClick={handleViewAnswers}
                variant="outline"
                className={`h-11 w-full rounded-xl px-8 py-3 text-base sm:w-auto ${theme.outlineBtn}`}
              >
                <FileSearch className="mr-2 h-5 w-5" />
                {t("p2.result.viewWrong")}
              </Button>
            ) : (
              <Button
                disabled
                variant="outline"
                className="h-11 w-full rounded-xl px-8 py-3 text-base text-slate-400 sm:w-auto"
              >
                <FileSearch className="mr-2 h-5 w-5" />
                {t("p2.result.viewWrong")}
              </Button>
            )}
            <Link to="/games">
              <Button variant="ghost" className="w-full rounded-xl px-8 py-3 text-base text-slate-600 hover:bg-slate-100 sm:w-auto">
                <Home className="mr-2 h-5 w-5" />
                {t("p2.result.backToGameList")}
              </Button>
            </Link>
          </div>

          <GuestAnswerReviewModal
            open={showGuestAnswerModal}
            onClose={() => setShowGuestAnswerModal(false)}
            answerRecords={answerRecords}
          />
        </div>
      </div>
    );
  }

  // -- PLAYING SCREEN --
  const currentQuestion = normalizedQuestions[currentIndex];
  const target = currentQuestion.sentence;
  const timeColor = timeLeft <= 10 ? "text-red-500" : "text-slate-700";
  const displayedTime = formatTime(Number(timeLeft));

  return (
    <GameStageShell
      className="game-viewport-shell"
      variant="frame"
      gameCode={gameType}
      gameName={title}
      levelLabel={t(`game.${level}`)}
      backTo="/games/typing"
      tutorial={tutorial}
    >
      <div className="game-mobile-content game-viewport-inner mx-auto max-w-2xl px-4 py-6 md:py-10">
        {/* Game info bar */}
        <div className="game-mobile-meta game-compact-header flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <span className={`rounded-full px-3 py-1 text-xs font-bold ${theme.badge}`}>{title.replace(" 타이핑 게임", "")}</span>
            <span className="text-sm font-semibold text-slate-700">
              {t("game.question")} {currentIndex + 1} / {TOTAL_QUESTIONS}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-700">
              <Trophy className="h-4 w-4 text-amber-500" />
              {score}{t("p2.game.scoreUnit")}
            </div>
            <div className="flex items-center gap-1.5 text-sm font-semibold text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
              {t("game.correct")} {correctCount}
            </div>
            <div className="flex items-center gap-1.5 text-sm font-semibold text-red-500">
              <XCircle className="h-4 w-4" />
              {t("game.wrong")} {wrongCount}
            </div>
            <div className={`flex items-center gap-1.5 text-sm font-bold ${timeColor}`}>
              <Clock className="h-4 w-4" />
              <span aria-live="off">{displayedTime}</span>
            </div>
          </div>
        </div>

        {isGuest && (
          <p className="mt-2 text-center text-xs text-slate-400">
            {t("p2.game.guestTrialNotice", { remaining: trialState.remainingPlayCount, completed: trialState.completedPlayCount })}
          </p>
        )}

        {resumeNotice && (
          <p data-testid="typing-resume-notice" className="mt-2 rounded-lg bg-blue-50 px-3 py-2 text-center text-xs font-semibold text-blue-700">
            ♻️ {resumeNotice}
          </p>
        )}

        {/* Progress bar */}
        <div className="game-mobile-secondary game-progress mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className={`h-full rounded-full transition-all duration-300 ${theme.progress}`}
            style={{ width: `${((currentIndex + 1) / TOTAL_QUESTIONS) * 100}%` }}
          />
        </div>

        {/* Problem area */}
        <div className="game-mobile-problem game-problem-frame game-text-problem mt-6 rounded-2xl border-2 border-slate-200 bg-slate-50 p-6 md:p-8">
          <p className="text-sm font-medium text-slate-500">{t("p2.game.typeInstruction")}</p>
          <p className="mt-4 break-keep text-2xl font-bold leading-relaxed text-slate-800 md:text-3xl" data-tutorial="typing-prompt">
            {target}
          </p>
          <MeaningPronunciation
            meaning={currentQuestion.meaning}
            pronunciation={currentQuestion.pronunciation}
            pronunciationSymbol={currentQuestion.pronunciation_symbol}
            language={language}
            speakText={target}
            speakLanguage={language === "english" ? "en-US" : "ko-KR"}
            hintText={currentQuestion.meaning || currentQuestion.pronunciation || ""}
          />
        </div>

        {/* Input area */}
        <div className="game-mobile-input game-input-dock mt-6">
          <input
            ref={inputRef}
            data-tutorial="typing-input"
            type="text"
            value={userInput}
            onChange={(e) => {
              setUserInput(e.target.value);
              userInputRef.current = e.target.value;
            }}
            onKeyDown={handleKeyDown}
            disabled={inputDisabled}
            placeholder={t("p2.game.inputPrompt")}
            className={`w-full rounded-xl border-2 border-slate-200 bg-white px-4 py-4 text-lg text-slate-800 shadow-sm focus:outline-none focus:ring-2 disabled:bg-slate-50 disabled:text-slate-400 ${theme.inputFocus}`}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="done"
          />

          {/* 입력 규칙 안내 — 채점 규칙(띄어쓰기·문장부호 무시, 글자 일치)을 그대로 알려 준다. */}
          <p className="mt-2 text-xs font-medium text-slate-500" data-testid="typing-rule-note">
            {t("p2.game.typingRuleNote")}
          </p>

          {/* Empty warning */}
          {emptyWarning && (
            <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-amber-600">
              <AlertCircle className="h-4 w-4" />
              {t("p2.game.emptyInputWarn")}
            </p>
          )}

          {/* Feedback area */}
          {feedback === "correct" && (
            <div className="mt-4 rounded-xl border-2 border-emerald-200 bg-emerald-50 p-4">
              <p className="flex items-center gap-2 font-bold text-emerald-700">
                <CheckCircle2 className="h-5 w-5" />
                {t("p2.game.correctFeedback")}
              </p>
            </div>
          )}

          {feedback === "wrong" && (
            <div className="mt-4 rounded-xl border-2 border-red-200 bg-red-50 p-4">
              <p className="flex items-center gap-2 font-bold text-red-600">
                <XCircle className="h-5 w-5" />
                {t("p2.game.wrongFeedback")}
              </p>
              <p className="mt-2 text-sm text-slate-500">{t("p2.game.answerLabel")}</p>
              <p className="mt-1 text-lg font-bold text-slate-800">{target}</p>
              {feedbackDetail ? (
                <p className="mt-2 text-sm font-medium text-amber-700" data-testid="typing-error-detail">💡 {feedbackDetail}</p>
              ) : null}
            </div>
          )}

          {feedback === "timeout" && (
            <div className="mt-4 rounded-xl border-2 border-red-200 bg-red-50 p-4">
              <p className="flex items-center gap-2 font-bold text-red-600">
                <Clock className="h-5 w-5" />
                {t("p2.game.timeoutFeedback")}
              </p>
              <p className="mt-2 text-sm text-slate-500">{t("p2.game.answerLabel")}</p>
              <p className="mt-1 text-lg font-bold text-slate-800">{target}</p>
            </div>
          )}

          {/* Action buttons */}
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Button
              onClick={handleSubmit}
              data-tutorial="typing-submit"
              disabled={isSubmitting || inputDisabled}
              className={`w-full rounded-xl py-3 text-base disabled:opacity-50 sm:w-auto sm:px-8 ${theme.primaryBtn}`}
            >
              {t("game.submit")}
            </Button>
            {(feedback === "wrong" || feedback === "timeout") && (
              <Button
                onClick={() => goToNextQuestion()}
                className={`w-full rounded-xl py-3 text-base sm:w-auto sm:px-8 ${theme.primaryBtn}`}
              >
                {t("p2.game.nextQuestion")}
              </Button>
            )}
          </div>
        </div>
        {!isRelay && <GameBottomActionBar quitTo="/games/typing" listTo="/games" />}
      </div>

      <GuestTrialLimitDialog
        open={showLimitDialog}
        onClose={() => setShowLimitDialog(false)}
      />

    </GameStageShell>
  );
}