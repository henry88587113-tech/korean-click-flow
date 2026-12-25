import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import GameBottomActionBar from "@/components/games/GameBottomActionBar";
import { ArrowLeft, Check, X, AlertCircle, Volume2, RotateCcw, Headphones } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useJudgmentLock } from "@/hooks/useJudgmentLock";
import { useGameResultSave } from "@/hooks/useGameResultSave";
import { useSpeechPlayer } from "@/hooks/useSpeechPlayer";
import { createAnswerRecord, getAdvanceDelayMs, isLastQuestion } from "@/lib/gameEngine";
import { POINTS_PER_CORRECT } from "@/lib/gameRulesConfig";
import { normalizeDictationQuestion, DICTATION_MAX_PLAYS } from "@/lib/dictationUtils";
import DictationResultScreen from "@/components/games/DictationResultScreen";
import MeaningPronunciation from "@/components/games/MeaningPronunciation";
import { useI18n } from "@/i18n/I18nContext";
import { RELAY_EXECUTION_MODE, normalizeRelayGameResult } from "@/lib/relayRunnerContract";
import { useMobileGameViewport } from "@/hooks/useMobileGameViewport";
import PreviousQuestionReview from "@/components/games/PreviousQuestionReview";
import NextQuestionButton from "@/components/games/NextQuestionButton";
import GameStageShell from "@/components/games/GameStageShell";
import { useGameTutorial, usePauseShift } from "@/hooks/useGameTutorial";

function generateId(prefix) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function formatClock(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

export default function DictationGameRunner({ config, executionMode = "single", relayContext = null, questionsOverride = null, onRelayComplete = null }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const isRelay = executionMode === RELAY_EXECUTION_MODE;
  const configQuestions = config?.questions ?? [];
  const level = config?.level ?? "beginner";
  const language = config?.language ?? "korean";
  const backTo = config?.backTo || "/games/listening-dictation";
  // 릴레이 모드: 서버가 미리 구성한 questionsOverride만 사용. 단판에서는 무시.
  const questionsOverrideArray = Array.isArray(questionsOverride) ? questionsOverride : [];
  const relayQuestionCount = relayContext?.question_count ?? 0;
  const relayValid = !isRelay || (questionsOverrideArray.length === relayQuestionCount && relayQuestionCount > 0);
  const relayInvalid = isRelay && !relayValid;
  const rawQuestions = isRelay ? questionsOverrideArray : configQuestions;

  const questions = useMemo(
    () => rawQuestions.map(normalizeDictationQuestion).filter(Boolean),
    [rawQuestions]
  );
  const totalQuestions = questions.length;

  const { isLocked, tryAcquireLock, releaseLock } = useJudgmentLock();
  const { isAuthenticated, saveState, saveResult } = useGameResultSave();
  // 받아쓰기 전용 음성 안정화 옵션 (다른 게임 Runner는 옵션 미전달 → 기존 동작 유지).
  // - Korean voice 우선 선택(voices 지연 로딩 대응)
  // - onstart 후 12초 내 onend/onerror 미발생 시 stuck 판정 → 브라우저 TTS 1회 재시도
  // - 재시도까지 stuck되면 error로 정리(영구 "재생 중..." 금지)
  const { state, speaking, loading, speak, cancel } = useSpeechPlayer({
    preferLanguageVoice: true,
    speakingWatchdogMs: 12000,
    retryBrowserOnceOnStall: true,
  });

  // 단판은 “게임 시작” 버튼(ready)에서 시작. 릴레이는 기존대로 즉시 playing.
  const [phase, setPhase] = useState(isRelay ? "playing" : "ready");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [input, setInput] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [feedbackCorrectAnswer, setFeedbackCorrectAnswer] = useState("");
  const [submittedAnswer, setSubmittedAnswer] = useState("");
  const [judgeError, setJudgeError] = useState(null);
  const [judging, setJudging] = useState(false);
  const [answerRecords, setAnswerRecords] = useState([]);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  // 🎮 인터랙티브 튜토리얼 — 게임이 시작(playing)됐을 때 처음 1번 자동 표시 · [?] 다시보기
  const tutorial = useGameTutorial("listening_dictation", { ready: phase === "playing" });
  const [finalElapsedSeconds, setFinalElapsedSeconds] = useState(0);
  const [playCount, setPlayCount] = useState(0);
  const [showPrevReview, setShowPrevReview] = useState(false);

  const startedAtRef = useRef(Date.now());
  const questionStartedAtRef = useRef(Date.now());
  const clientSessionIdRef = useRef(generateId("gs"));
  const clientLearningSessionIdRef = useRef(generateId("ls"));
  const advanceTimerRef = useRef(null);
  const advancingRef = useRef(false);
  const savedRef = useRef(false);
  const relayCompletionSentRef = useRef(false);
  const inputRef = useRef(null);
  // 문제별 자동 재생 완료 추적 — 같은 문제가 재렌더링으로 중복 자동 재생되지 않게 차단.
  const autoPlayedIndexRef = useRef(-1);
  // 자동 재생 settling delay timeout — ref로 관리하여 다음 문제/언마운트/재도전/종료/이전문제보기/수동듣기에서 cleanup.
  const autoPlayTimerRef = useRef(null);

  const currentQuestion = questions[currentIndex] ?? null;

  // stale question 방지용 최신 값 ref — timeout 실행 시점에 예약 당시 값과 비교.
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const currentQuestionCodeRef = useRef(currentQuestion?.question_code ?? null);
  currentQuestionCodeRef.current = currentQuestion?.question_code ?? null;

  const clearAutoPlayTimer = () => {
    if (autoPlayTimerRef.current) {
      clearTimeout(autoPlayTimerRef.current);
      autoPlayTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (phase !== "playing" || !currentQuestion) return;
    if (advanceTimerRef.current) { clearTimeout(advanceTimerRef.current); advanceTimerRef.current = null; }
    setFeedback(null);
    setInput("");
    setFeedbackCorrectAnswer("");
    setSubmittedAnswer("");
    setJudgeError(null);
    setJudging(false);
    advancingRef.current = false;
    // 문제 전환 시 playCount 초기화·이전 음성 정리는 자동 재생 effect에서 담당.
    questionStartedAtRef.current = Date.now();
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [currentIndex, phase, currentQuestion]);

  // 문제 진입 시 받아쓰기 음성 자동 1회 재생(단판·릴레이 동일).
  // 자동 재생도 문제당 최대 2회 횟수에 포함 → playCount=1, 이후 수동 1회 추가 가능.
  // autoPlayedIndexRef 로 문제별 중복 자동 재생 방지. 브라우저 자동재생 실패해도 진행은 막지 않음.
  // 새 문제 전환 시: 이전 음성 cancel → 새 화면 렌더 → settling delay(300ms) → 새 prompt 재생.
  // delay 목적: React render 완료·이전 Audio 정리·새 currentQuestion 확정 후 안정적으로 처음부터 재생.
  // timeout은 ref로 관리되며 cleanup 은 다음 문제/언마운트/재도전/종료/이전문제보기/수동듣기에서 수행.
  // stale 방지: 예약 당시 question_code와 실행 시점 최신 question_code가 일치할 때만 재생.
  useEffect(() => {
    if (phase !== "playing") return;
    if (!currentQuestion) return;
    if (tutorial.open) return; // 🎮 튜토리얼을 다 본 뒤에 자동 재생
    if (autoPlayedIndexRef.current === currentIndex) return;
    autoPlayedIndexRef.current = currentIndex;
    setPlayCount(1);
    requestAnimationFrame(() => inputRef.current?.focus());
    const scheduledCode = currentQuestion.question_code;
    autoPlayTimerRef.current = window.setTimeout(() => {
      autoPlayTimerRef.current = null;
      // stale 가드: 예약 후 문제/phase가 바뀌었으면 재생하지 않는다.
      if (phaseRef.current !== "playing") return;
      if (currentQuestionCodeRef.current !== scheduledCode) return;
      const nowQ = questions[currentIndex] ?? null;
      if (!nowQ || nowQ.question_code !== scheduledCode) return;
      speak(nowQ.prompt);
    }, 300);
    return () => {
      // 문제 전환·언마운트 시 예약 timeout 취소 + 잔여 음성 정리
      clearAutoPlayTimer();
      cancel();
    };
  }, [phase, currentIndex, currentQuestion, speak, cancel, tutorial.open]);

  // 음성 재생 종료 후에도 입력칸 포커스 유지(듣는 중에도 바로 입력 가능) — 단판 전용.
  useEffect(() => {
    if (isRelay) return;
    if (phase !== "playing" || !currentQuestion) return;
    if (speaking || loading) return;
    if (feedback || judging) return;
    inputRef.current?.focus();
  }, [isRelay, speaking, phase, currentQuestion, feedback, judging]);

  // 🎮 튜토리얼이 열린 동안 경과시간 타이머 일시정지
  usePauseShift(tutorial.open, startedAtRef);
  useEffect(() => {
    if (phase !== "playing") return;
    if (tutorial.open) return;
    const tick = () =>
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [phase, tutorial.open]);

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
      clearAutoPlayTimer();
      cancel();
    };
  }, [cancel]);

  useMobileGameViewport();

  const averageResponseSeconds = useMemo(() => {
    if (answerRecords.length === 0) return 0;
    const total = answerRecords.reduce(
      (sum, r) => sum + (Number(r.responseTimeSeconds) || Number(r.timeSpentSeconds) || 0),
      0
    );
    return Math.round((total / answerRecords.length) * 10) / 10;
  }, [answerRecords]);

  const finishGame = (records, finalScore, finalCorrect, finalWrong) => {
    clearAutoPlayTimer();
    if (isRelay) {
      cancel();
      if (advanceTimerRef.current) { clearTimeout(advanceTimerRef.current); advanceTimerRef.current = null; }
      if (relayCompletionSentRef.current) return;
      relayCompletionSentRef.current = true;
      const lastRecord = records[records.length - 1];
      const result = normalizeRelayGameResult({
        gameType: "listening_dictation",
        questions,
        answerRecords: records,
        startedAt: new Date(startedAtRef.current).toISOString(),
        endedAt: lastRecord?.answeredAt || new Date().toISOString(),
      });
      if (typeof onRelayComplete === "function") onRelayComplete(result);
      return;
    }
    cancel();
    const endedAt = new Date().toISOString();
    const startedAt = new Date(startedAtRef.current).toISOString();
    const finalElapsed = Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000));
    setFinalElapsedSeconds(finalElapsed);
    const gameData = {
      gameType: "listening_dictation",
      difficulty: level,
      totalQuestions,
      score: finalScore,
      correctCount: finalCorrect,
      wrongCount: finalWrong,
      startedAt,
      endedAt,
      clientSessionId: clientSessionIdRef.current,
      clientLearningSessionId: clientLearningSessionIdRef.current,
      answerRecords: records,
    };
    if (isAuthenticated && !savedRef.current) {
      savedRef.current = true;
      saveResult(gameData);
    }
    setPhase("result");
  };

  // 게임 시작(단판) — 사용자 제스처에서 시작. 브라우저 음성 자동 재생 제한을 피해
  // 첫 문제 음성을 1회 재생하고 입력칸을 활성화·포커스한다.
  const handleStart = () => {
    if (!questions[0]) return;
    autoPlayedIndexRef.current = 0;
    setPlayCount(1);
    setPhase("playing");
    speak(questions[0].prompt);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  // 음성 재생 — 문제당 최대 2회, 재생 중 연속 클릭 방지. 수동 재생 후 입력칸 포커스 유지.
  const handlePlay = () => {
    // 수동 듣기 시 예약된 자동 재생을 취소(중복·겹침 방지). 기존 횟수 정책은 유지.
    clearAutoPlayTimer();
    if (phase !== "playing" || feedback || judging || !currentQuestion) return;
    if (playCount >= DICTATION_MAX_PLAYS) return;
    if (speaking || loading) return;
    setPlayCount((n) => n + 1);
    speak(currentQuestion.prompt);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  // 답 제출 — 서버 판정 함수(judgeDictationAnswer) 호출.
  // 클라이언트가 정답을 직접 비교하지 않는다 (정답 노출 방지).
  // 잠금으로 더블클릭·Enter 중복 판정 차단. 서버 판정은 멱등이므로 재전송해도 점수 중복 없음.
  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (phase !== "playing" || feedback || judging) return;
    if (isLocked.current) return;
    const answer = input.trim();
    if (!answer) return; // 빈 입력 제출 불가
    if (!tryAcquireLock()) return;
    // 판정 시작 시 음성 재생 중단
    cancel();

    const q = currentQuestion;
    const answeredAtMs = Date.now();
    const responseTimeMs = Math.max(0, answeredAtMs - questionStartedAtRef.current);
    const responseTimeSeconds = responseTimeMs / 1000;
    const timeSpentSeconds = Math.max(0, Math.round(responseTimeMs / 1000));

    setJudgeError(null);
    setJudging(true);

    let judgment;
    try {
      const res = await base44.functions.invoke("judgeDictationAnswer", {
        question_code: q.question_code,
        revision: q.revision,
        user_answer: answer,
        attempt_id: clientLearningSessionIdRef.current,
        difficulty: level,
        game_type: "listening_dictation",
      });
      const data = res?.data ?? res;
      if (!data || data.ok === false || typeof data.is_correct !== "boolean") {
        releaseLock();
        setJudging(false);
        setJudgeError(t("p2.run.judgeFailSubmit"));
        return;
      }
      judgment = data;
    } catch {
      releaseLock();
      setJudging(false);
      setJudgeError(t("p2.run.judgeFailSubmit"));
      return;
    }

    const isCorrect = !!judgment.is_correct;
    const points = Number(judgment.score) || 0;
    const correctAnswer = String(judgment.correct_answer || "");
    const feedbackText = String(judgment.feedback || "");
    const errorType = String(judgment.error_type || (isCorrect ? "none" : "typo"));

    const record = {
      ...createAnswerRecord({
        questionIndex: currentIndex,
        prompt: q.prompt,
        userAnswer: answer,
        correctAnswer,
        isCorrect,
        points,
        maxPoints: POINTS_PER_CORRECT,
        timeSpentSeconds,
        answeredAt: new Date(answeredAtMs).toISOString(),
        answerStatus: "answered",
        errorType,
        errorDetail: feedbackText,
        explanation: feedbackText,
        languageType: "korean",
        gameType: "listening_dictation",
        level,
        meaning: q.meaning,
        questionCode: q.question_code,
        sourceBatchCode: q.source_batch_code,
      }),
      revision: q.revision,
      responseTimeMs,
      responseTimeSeconds,
      // 받아쓰기 음성 재생용 원본 문장을 전용 필드로 명시 보존.
      // 이전 문제 보기에서 실제 들었던 문제가 "문제" 영역·TTS에 그대로 쓰이도록 보장한다.
      dictationPrompt: q.prompt,
    };

    const newRecords = [...answerRecords, record];
    const newScore = score + points;
    const newCorrect = correctCount + (isCorrect ? 1 : 0);
    const newWrong = wrongCount + (isCorrect ? 0 : 1);
    setAnswerRecords(newRecords);
    setScore(newScore);
    setCorrectCount(newCorrect);
    setWrongCount(newWrong);
    setSubmittedAnswer(answer);
    setFeedbackCorrectAnswer(correctAnswer);
    setFeedback(isCorrect ? "correct" : "wrong");
    setJudging(false);
  };

  const handleNextQuestion = () => {
    if (advanceTimerRef.current) { clearTimeout(advanceTimerRef.current); advanceTimerRef.current = null; }
    clearAutoPlayTimer();
    if (advancingRef.current) return;
    advancingRef.current = true;
    cancel();
    if (isLastQuestion(currentIndex, totalQuestions)) {
      finishGame(answerRecords, score, correctCount, wrongCount);
    } else {
      setCurrentIndex((idx) => idx + 1);
      releaseLock();
      advancingRef.current = false;
    }
  };

  // AUTO NEXT V2: 정답·오답 판정 후 1.2초 동안 결과를 표시한 뒤 다음 문제로 자동 이동.
  // "다음 문제" 버튼은 유지 — 버튼 클릭 시 타이머를 정리해 수동·자동 이동 중복을 차단한다.
  // 마지막 문제에서는 handleNextQuestion이 기존 결과 화면으로 이동한다.
  // 판정 실패(judgeError) 시에는 자동 이동하지 않는다.
  useEffect(() => {
    if (phase !== "playing") return;
    if (feedback !== "correct" && feedback !== "wrong") return;
    if (judgeError) return;
    const delay = getAdvanceDelayMs(feedback);
    if (!delay) return;
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    advanceTimerRef.current = setTimeout(() => {
      advanceTimerRef.current = null;
      handleNextQuestion();
    }, delay);
    return () => {
      if (advanceTimerRef.current) { clearTimeout(advanceTimerRef.current); advanceTimerRef.current = null; }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, feedback, judgeError]);

  const handleRetry = () => {
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    clearAutoPlayTimer();
    cancel();
    releaseLock();
    savedRef.current = false;
    relayCompletionSentRef.current = false;
    startedAtRef.current = Date.now();
    questionStartedAtRef.current = Date.now();
    clientSessionIdRef.current = generateId("gs");
    clientLearningSessionIdRef.current = generateId("ls");
    setPhase("playing");
    setCurrentIndex(0);
    setAnswerRecords([]);
    setScore(0);
    setCorrectCount(0);
    setWrongCount(0);
    setFeedback(null);
    setInput("");
    setFeedbackCorrectAnswer("");
    setSubmittedAnswer("");
    setJudgeError(null);
    setJudging(false);
    advancingRef.current = false;
    if (isRelay) {
      setPlayCount(0);
      autoPlayedIndexRef.current = -1;
    } else {
      // 단판 재도전: 첫 문제 음성을 사용자 제스처(재도전 클릭)에서 1회 자동 재생.
      autoPlayedIndexRef.current = 0;
      setPlayCount(1);
      speak(questions[0]?.prompt);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  };

  if (relayInvalid) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="max-w-md rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-red-500" />
          <h2 className="mt-3 text-lg font-bold text-slate-800">{t("p2.run.relayErrorTitle")}</h2>
          <p className="mt-2 text-sm text-slate-600">{t("p2.run.relayErrorDesc")}</p>
        </div>
      </div>
    );
  }

  if (phase === "ready") {
    return (
      <div className="min-h-screen overflow-x-hidden bg-slate-50">
        <div className="game-mobile-content mx-auto max-w-2xl px-4 py-6 md:py-10">
          <div className="game-mobile-meta flex items-center justify-between gap-2">
            <Link to={backTo} className="inline-flex shrink-0 items-center text-sm text-slate-500 hover:text-slate-700">
              <ArrowLeft className="mr-1 h-4 w-4" />
              {t("p2.run.exit")}
              </Link>
              <span className="text-sm font-medium text-slate-600">
              {t("p2.run.dictationQuestionsFmt", { n: totalQuestions, max: DICTATION_MAX_PLAYS })}
              </span>
          </div>

          <div className="mt-6 rounded-2xl border-2 border-blue-100 bg-white p-8 text-center shadow-sm">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-blue-100">
              <Headphones className="h-8 w-8 text-blue-600" />
            </div>
            <h1 className="mt-5 text-2xl font-bold text-slate-800">{t("p2.run.dictationStartTitle")}</h1>
            <p className="mt-3 break-keep text-sm text-slate-600">
              {t("p2.run.dictationStartDesc")}
              <br />
              {t("p2.run.dictationStartDesc2")}
            </p>
            <button
              type="button"
              onClick={handleStart}
              className="mt-7 w-full rounded-xl bg-blue-600 px-4 py-4 text-base font-bold text-white transition hover:bg-blue-700"
            >
              <Volume2 className="mr-2 inline h-5 w-5" />
              {t("p2.run.gameStart")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "result") {
    return (
      <DictationResultScreen
        records={answerRecords}
        score={score}
        correctCount={correctCount}
        wrongCount={wrongCount}
        totalQuestions={totalQuestions}
        elapsedSeconds={finalElapsedSeconds || elapsedSeconds}
        averageResponseSeconds={averageResponseSeconds}
        saveState={saveState}
        onRetry={handleRetry}
        backTo={backTo}
      />
    );
  }

  if (!currentQuestion) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <p className="text-sm text-slate-500">{t("p2.run.prepareFail")}</p>
      </div>
    );
  }

  const feedbackBorder =
    feedback === "correct"
      ? "border-emerald-300 bg-emerald-50"
      : feedback === "wrong"
      ? "border-red-300 bg-red-50"
      : "border-slate-200 bg-white";

  const remainingPlays = DICTATION_MAX_PLAYS - playCount;
  const inputDisabled = !!feedback || judging;

  return (
    <GameStageShell
      gameCode="listening_dictation"
      gameName={t("game.catalog.listening_dictation.name")}
      levelLabel={t(`game.${level}`)}
      current={currentIndex + 1}
      total={totalQuestions}
      score={score}
      correctCount={correctCount}
      wrongCount={wrongCount}
      elapsedSeconds={elapsedSeconds}
      backTo={backTo}
      tutorial={tutorial}
    >
      <div className="mx-auto max-w-2xl px-4 py-6 md:py-10">
        <div className="flex items-center justify-between gap-2">
          <Link to={backTo} className="inline-flex shrink-0 items-center text-sm text-slate-500 hover:text-slate-700">
            <ArrowLeft className="mr-1 h-4 w-4" />
            {t("p2.run.exit")}
          </Link>
          <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-sm">
            <span className="font-medium text-slate-600">
              {currentIndex + 1} / {totalQuestions}
            </span>
            <span className="font-medium text-slate-500">{t("p2.run.timeLabel")} {formatClock(elapsedSeconds)}</span>
            <span className="font-medium text-emerald-600">{t("p2.run.correctLabel")} {correctCount}{t("p2.common.unitCount")}</span>
            <span className="font-medium text-red-600">{t("p2.run.wrongLabel")} {wrongCount}{t("p2.common.unitCount")}</span>
            <span className="font-bold text-blue-700">{score}{t("p2.game.scoreUnit")}</span>
          </div>
        </div>

        <div className="game-mobile-secondary mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full rounded-full bg-blue-500 transition-all"
            style={{ width: `${((currentIndex + (feedback ? 1 : 0)) / totalQuestions) * 100}%` }}
          />
        </div>

        <div className={`game-mobile-problem mt-6 rounded-2xl border-2 p-5 md:p-6 ${feedbackBorder}`}>
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-800">
              <Headphones className="h-5 w-5 text-blue-600" />
              {t("p2.run.dictationInstruction")}
            </h2>
          </div>

          {/* 음성 재생 영역 — 정답 문장은 화면에 표시하지 않음 */}
          <div className="mt-6 flex flex-col items-center gap-3 rounded-xl bg-white px-4 py-8">
            <button
              type="button"
              onClick={handlePlay}
              data-tutorial="dc-play"
              disabled={!!feedback || judging || speaking || loading || remainingPlays <= 0}
              className="flex h-20 w-20 items-center justify-center rounded-full bg-blue-600 text-white shadow-lg transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              aria-label={t("p2.run.playAria")}
            >
              <Volume2 className="h-9 w-9" />
            </button>
            <p className="text-sm font-medium text-slate-600">
              {speaking || loading
                ? t("p2.run.playing")
                : remainingPlays > 0
                ? t("p2.run.listenPlayFmt", { remain: remainingPlays, max: DICTATION_MAX_PLAYS })
                : t("p2.run.listenUsedAll", { max: DICTATION_MAX_PLAYS })}
            </p>
          </div>

          {/* 듣기 받아쓰기 — 영어 뜻·발음은 답(제출)한 뒤에만 보여 준다.
              답하기 전에 뜻이 보이면 소리를 듣지 않고도 문장을 맞힐 수 있다(뮤즈 검수 P0). */}
          <MeaningPronunciation
            meaning={feedback ? currentQuestion.meaning : ""}
            pronunciation={feedback ? currentQuestion.pronunciation : ""}
            pronunciationSymbol={feedback ? currentQuestion.pronunciation_symbol : ""}
            language={language}
          />

          {/* 답 입력 — Enter 또는 제출 버튼으로 판정 */}
          <form onSubmit={handleSubmit} className="mt-6">
            <input
              ref={inputRef}
              data-tutorial="dc-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={inputDisabled}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              onKeyDown={(e) => {
                if (e.isComposing || e.keyCode === 229) e.preventDefault(); // 한글 IME 조합 중 Enter 제출 방지
              }}
              placeholder={t("p2.run.dictationPlaceholder")}
              className="w-full rounded-xl border-2 border-slate-200 bg-white px-4 py-4 text-lg font-semibold text-slate-800 outline-none transition focus:border-blue-400 focus:bg-blue-50 disabled:cursor-not-allowed disabled:bg-slate-50"
            />
            <button
              type="submit"
              data-tutorial="dc-submit"
              disabled={inputDisabled || !input.trim()}
              className="mt-3 w-full rounded-xl bg-blue-600 px-4 py-4 text-base font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {judging ? t("p2.run.submitting") : t("p2.run.submitBtn")}
            </button>
          </form>

          {judgeError && (
            <div className="mt-4 flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-700">
              <AlertCircle className="h-5 w-5" />
              {judgeError}
            </div>
          )}

          {feedback === "correct" && (
            <div className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-100 px-4 py-3 text-sm font-bold text-emerald-700">
              <Check className="h-5 w-5" />
              {t("p2.run.dictationCorrectPlus")}
            </div>
          )}
          {feedback === "wrong" && (
            <div className="mt-4 space-y-2">
              <div className="flex items-center gap-2 rounded-xl bg-red-100 px-4 py-3 text-sm font-bold text-red-700">
                <X className="h-5 w-5" />
                {t("p2.run.wrongExclaim")}
              </div>
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
                <p className="text-slate-500">{t("p2.run.dictationMyAnswer")}</p>
                <p className="mt-1 break-keep font-semibold text-slate-800">{submittedAnswer || t("p2.run.dictationEmptyAnswer")}</p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                <p className="font-bold">{t("p2.run.correctAnswerPrefix")}</p>
                <p className="mt-1 break-keep font-semibold">{feedbackCorrectAnswer}</p>
              </div>
            </div>
          )}
          {feedback && (
            <NextQuestionButton
              isLast={isLastQuestion(currentIndex, totalQuestions)}
              onClick={handleNextQuestion}
            />
          )}
        </div>

        <p className="mt-4 flex items-center justify-center gap-1 text-center text-xs text-slate-400">
          <RotateCcw className="h-3 w-3" />
          {t("p2.run.listenMaxPerQ", { max: DICTATION_MAX_PLAYS })}
        </p>
        {currentIndex > 0 && answerRecords.length > 0 && phase === "playing" && !feedback && (
          <button type="button" onClick={() => { clearAutoPlayTimer(); setShowPrevReview(true); }} className="mx-auto mt-3 flex items-center gap-1 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 shadow-sm hover:bg-slate-50">
            <ArrowLeft className="h-3.5 w-3.5" /> 이전 문제 보기
          </button>
        )}
        {!isRelay && <GameBottomActionBar quitTo={backTo} listTo="/games" />}
        <PreviousQuestionReview open={showPrevReview} records={answerRecords} currentIndex={currentIndex} onClose={() => setShowPrevReview(false)} />
      </div>
    </GameStageShell>
  );
}