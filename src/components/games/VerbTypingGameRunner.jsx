import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import GameBottomActionBar from "@/components/games/GameBottomActionBar";
import { normalizeTextAnswer } from "@/lib/textAnswerUtils";
import { COMMON_GAME_RULES, POINTS_PER_CORRECT } from "@/lib/gameRulesConfig";
import { useGameResultSave } from "@/hooks/useGameResultSave";
import { createAnswerRecord, getAdvanceDelayMs, isLastQuestion } from "@/lib/gameEngine";
import FillBlankResultScreen from "@/components/games/FillBlankResultScreen";
import MeaningPronunciation from "@/components/games/MeaningPronunciation";
import {
  Keyboard,
  Clock,
  Trophy,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Home,
  ArrowLeft,
  RotateCcw,
} from "lucide-react";
import { useMobileGameViewport } from "@/hooks/useMobileGameViewport";
import { useSpeechPlayer } from "@/hooks/useSpeechPlayer";
import { RELAY_EXECUTION_MODE, normalizeRelayGameResult } from "@/lib/relayRunnerContract";
import { useI18n } from "@/i18n/I18nContext";
import PreviousQuestionReview from "@/components/games/PreviousQuestionReview";
import GameStageShell from "@/components/games/GameStageShell";
import { useGameTutorial, usePauseShift } from "@/hooks/useGameTutorial";

const TIME_LIMIT = 30;
const GAME_TYPE = "verb_typing";
const LANGUAGE_TYPE = "korean";

function generateId(prefix) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * 동사 타이핑 판정 — normalizeTextAnswer + 한국어 띄어쓰기 무시.
 */
export function gradeVerbTyping(userInput, correctAnswer, acceptedAnswers) {
  const norm = (s) => normalizeTextAnswer(s).replace(/\s+/gu, "");
  const user = norm(userInput);
  if (user === "") {
    return { isCorrect: false, errorType: "empty", errorDetail: "입력이 비어 있습니다." };
  }
  const targets = [correctAnswer, ...(acceptedAnswers || [])]
    .map(norm)
    .filter((s) => s.length > 0);
  if (targets.includes(user)) {
    return { isCorrect: true, errorType: "none", errorDetail: "정답입니다." };
  }
  let errorType = "typo_or_order";
  let errorDetail = "오타·글자 누락/추가 또는 순서가 다릅니다.";
  if (user.length < targets[0].length) {
    errorType = "missing_character";
    errorDetail = "글자가 누락되었습니다.";
  } else if (user.length > targets[0].length) {
    errorType = "extra_character";
    errorDetail = "글자가 추가되었습니다.";
  }
  return { isCorrect: false, errorType, errorDetail };
}

function formatClock(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

/**
 * 동사 타이핑 게임 러너(공용) — 공통 게임 완료·학습이력 구조 재사용.
 * @param {object} props
 * @param {Array} props.questions
 * @param {object} props.config { title, resultTitle, subtitle, backLink, backLabel, badgeText, footerNote }
 */
export default function VerbTypingGameRunner({
  questions,
  config,
  executionMode = "single",
  relayContext = null,
  questionsOverride = null,
  onRelayComplete = null,
  onNewGame = null,
}) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const {
    title = t("p2.wrapper.gameVerbTyping"),
    resultTitle = t("p2.wrapper.verbResultTitle"),
    subtitle = t("p2.wrapper.verbSubtitle"),
    backLink = "/games",
    backLabel = t("p2.wrapper.toGameList"),
    badgeText = t("p2.wrapper.verbBadge"),
    footerNote = null,
    difficulty: gameDifficulty = "beginner",
  } = config || {};

  const isRelay = executionMode === RELAY_EXECUTION_MODE;
  // 릴레이 모드: 서버가 구성한 questionsOverride만 사용. 단판에서는 questions prop 사용.
  const gameQuestions = isRelay
    ? (Array.isArray(questionsOverride) ? questionsOverride : [])
    : (Array.isArray(questions) ? questions : []);
  const TOTAL = gameQuestions.length;

  const { isAuthenticated, saveState, saveResult, resetSave } = useGameResultSave();

  const inputRef = useRef(null);
  const advanceTimerRef = useRef(null);
  const startedAtRef = useRef(Date.now());
  const questionStartedAtRef = useRef(Date.now());
  const clientSessionIdRef = useRef(generateId("gs"));
  const clientLearningSessionIdRef = useRef(generateId("ls"));
  const savedRef = useRef(false);
  const answerRecordsRef = useRef([]);
  const userInputRef = useRef("");
  const relayCompletionSentRef = useRef(false);
  const lastAutoSpokenKeyRef = useRef("");
  const autoSpeakTimerRef = useRef(null);
  const {
    speak: speakQuestion,
    cancel: cancelQuestionSpeech,
  } = useSpeechPlayer();

  // 릴레이 모드는 intro 없이 바로 playing에서 시작(단판은 intro → 게임 시작).
  const [gameState, setGameState] = useState(() => (isRelay ? "playing" : "intro"));
  const [currentIndex, setCurrentIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [timeLeft, setTimeLeft] = useState(TIME_LIMIT);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  // 🎮 인터랙티브 튜토리얼 — 게임이 시작(playing)됐을 때 처음 1번 자동 표시
  const tutorial = useGameTutorial("verb_typing", { ready: gameState === "playing" });
  const [finalElapsedSeconds, setFinalElapsedSeconds] = useState(0);
  const [userInput, setUserInput] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [inputDisabled, setInputDisabled] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [emptyWarning, setEmptyWarning] = useState(false);
  const [answerRecords, setAnswerRecords] = useState([]);
  const [showPrevReview, setShowPrevReview] = useState(false);

  const averageResponseSeconds = useMemo(() => {
    if (answerRecords.length === 0) return 0;
    const total = answerRecords.reduce(
      (sum, r) => sum + (Number(r.timeSpentSeconds) || 0),
      0
    );
    return Math.round((total / answerRecords.length) * 10) / 10;
  }, [answerRecords]);

  // 타이머: playing 중 1초마다 timeLeft/elapsedSeconds 감소·증가.
  // 🎮 튜토리얼이 열린 동안에는 멈춘다(닫힌 뒤 남은 시간부터 이어서).
  usePauseShift(tutorial.open, startedAtRef);
  useEffect(() => {
    if (gameState !== "playing") return;
    if (tutorial.open) return;
    const id = setInterval(() => {
      setTimeLeft((p) => (p <= 1 ? 0 : p - 1));
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000)));
    }, 1000);
    return () => clearInterval(id);
  }, [gameState, tutorial.open]);

  // 시간 초과 처리(1회).
  useEffect(() => {
    if (
      gameState !== "playing" ||
      timeLeft !== 0 ||
      feedback === "correct" ||
      feedback === "wrong" ||
      feedback === "timeout"
    ) {
      return;
    }
    handleTimeout();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, gameState, feedback, currentIndex]);

  // 입력창 포커스. 모바일에서는 브라우저 자동 스크롤을 막고 고정 viewport 안에서만 포커스한다.
  useEffect(() => {
    if (gameState !== "playing" || inputDisabled || feedback === "correct") return;
    const raf = requestAnimationFrame(() => {
      try {
        inputRef.current?.focus({ preventScroll: true });
      } catch {
        inputRef.current?.focus();
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [currentIndex, feedback, inputDisabled, gameState]);

  // 언마운트 시 타이머 정리 + 자동 TTS 정리.
  useEffect(() => () => {
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    if (autoSpeakTimerRef.current) {
      clearTimeout(autoSpeakTimerRef.current);
      autoSpeakTimerRef.current = null;
    }
    try { cancelQuestionSpeech?.(); } catch {}
  }, [cancelQuestionSpeech]);

  const { keyboardOpen } = useMobileGameViewport();

  const currentQuestion = gameQuestions[currentIndex] ?? null;

  // 문제 등장 시 한국어 자동 음성 1회 (ko-KR). 중복 방지 ref로 재렌더 시 재생 금지.
  useEffect(() => {
    if (gameState !== "playing" || !currentQuestion) return;
    const HANGUL = /[\uAC00-\uD7A3]/;
    const eng = [currentQuestion.verb_prompt, currentQuestion.answer_translation]
      .map((v) => String(v || "").trim())
      .find((v) => /[A-Za-z]/.test(v) && !HANGUL.test(v)) || "";
    const text = eng.normalize("NFKC").trim();
    if (!text) return;
    const key = `${currentQuestion.question_code || currentQuestion.id || currentIndex}|${text}`;
    if (lastAutoSpokenKeyRef.current === key) return;
    lastAutoSpokenKeyRef.current = key;
    if (autoSpeakTimerRef.current) clearTimeout(autoSpeakTimerRef.current);
    autoSpeakTimerRef.current = window.setTimeout(() => {
      try {
        cancelQuestionSpeech?.();
        speakQuestion?.(text, "en-US");
      } catch {}
    }, 220);
    return () => {
      if (autoSpeakTimerRef.current) {
        clearTimeout(autoSpeakTimerRef.current);
        autoSpeakTimerRef.current = null;
      }
    };
  }, [gameState, currentIndex, currentQuestion, speakQuestion, cancelQuestionSpeech]);

  const resetAll = () => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    startedAtRef.current = Date.now();
    questionStartedAtRef.current = Date.now();
    clientSessionIdRef.current = generateId("gs");
    clientLearningSessionIdRef.current = generateId("ls");
    savedRef.current = false;
    answerRecordsRef.current = [];
    userInputRef.current = "";
    lastAutoSpokenKeyRef.current = "";
    if (autoSpeakTimerRef.current) {
      clearTimeout(autoSpeakTimerRef.current);
      autoSpeakTimerRef.current = null;
    }
    setGameState("intro");
    setCurrentIndex(0);
    setScore(0);
    setCorrectCount(0);
    setWrongCount(0);
    setTimeLeft(TIME_LIMIT);
    setElapsedSeconds(0);
    setFinalElapsedSeconds(0);
    setUserInput("");
    setFeedback(null);
    setInputDisabled(false);
    setIsSubmitting(false);
    setAnswerRecords([]);
    resetSave();
  };

  const handleStart = () => {
    // 새 게임(첫 시작·재도전)마다 서버에서 새 랜덤 문제 세트를 재요청.
    if (typeof onNewGame === "function") {
      try { onNewGame(); } catch {}
    }
    resetAll();
    setGameState("playing");
  };

  const pushRecord = (record) => {
    answerRecordsRef.current = [...answerRecordsRef.current, record];
    setAnswerRecords(answerRecordsRef.current);
  };

  const buildRecord = (q, isCorrect, userAnswer, errorType, answerStatus, points) => {
    const answeredAtMs = Date.now();
    const timeSpentSeconds = Math.max(0, Math.round((answeredAtMs - questionStartedAtRef.current) / 1000));
    const englishMeaningForRecord = [q.verb_prompt, q.answer_translation, q.prompt_translation]
      .map((v) => String(v || "").trim())
      .find((v) => /[A-Za-z]/.test(v) && !/[\uAC00-\uD7A3]/.test(v)) || "";
    const record = createAnswerRecord({
      questionIndex: currentIndex,
      prompt: englishMeaningForRecord,
      userAnswer,
      correctAnswer: q.correct_answer,
      isCorrect,
      points,
      maxPoints: POINTS_PER_CORRECT,
      timeSpentSeconds,
      answeredAt: new Date(answeredAtMs).toISOString(),
      answerStatus,
      errorType,
      errorDetail: isCorrect ? "정답입니다." : (errorType === "timeout" ? "시간이 끝났습니다." : "오답입니다."),
      explanation: isCorrect ? "정답입니다." : "오답입니다.",
      languageType: LANGUAGE_TYPE,
      gameType: GAME_TYPE,
      level: gameDifficulty,
      questionCode: q.question_code,
      sourceBatchCode: q.source_batch_code || "verb_typing_korean_beginner__v1",
    });
    // 동사 타이핑 전용 메타(결과 화면 힌트 표시용, Entity 스키마 불변)
    record.hint = q.verb_base || "";
    record.verbBase = q.verb_base || "";
    record.requestedForm = q.requested_form || "";
    record.promptTranslation = q.prompt_translation || "";
    record.acceptedAnswers = Array.isArray(q.accepted_answers) ? q.accepted_answers : [];
    return record;
  };

  const finishGame = () => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    const records = answerRecordsRef.current;
    // 릴레이 모드: 중간 결과 화면·saveResult 생략, onRelayComplete 1회 호출(최신 records 전달).
    if (isRelay) {
      if (relayCompletionSentRef.current) return;
      relayCompletionSentRef.current = true;
      const lastRecord = records[records.length - 1];
      const result = normalizeRelayGameResult({
        gameType: "verb_typing",
        questions: gameQuestions,
        answerRecords: records,
        startedAt: new Date(startedAtRef.current).toISOString(),
        endedAt: lastRecord?.answeredAt || new Date().toISOString(),
      });
      if (typeof onRelayComplete === "function") onRelayComplete(result);
      return;
    }
    const finalCorrect = records.filter((r) => r.isCorrect).length;
    const finalWrong = records.length - finalCorrect;
    const finalScore = finalCorrect * POINTS_PER_CORRECT;
    const finalElapsed = Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000));
    setFinalElapsedSeconds(finalElapsed);
    setScore(finalScore);
    setCorrectCount(finalCorrect);
    setWrongCount(finalWrong);

    const endedAt = new Date().toISOString();
    const startedAt = new Date(startedAtRef.current).toISOString();
    const gameData = {
      gameType: GAME_TYPE,
      difficulty: gameDifficulty,
      totalQuestions: TOTAL,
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
    setGameState("result");
  };

  const goToNext = () => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    if (isLastQuestion(currentIndex, TOTAL)) {
      finishGame();
      return;
    }
    setCurrentIndex((i) => i + 1);
    setTimeLeft(TIME_LIMIT);
    setFeedback(null);
    setUserInput("");
    userInputRef.current = "";
    setInputDisabled(false);
    setIsSubmitting(false);
    questionStartedAtRef.current = Date.now();
  };

  const handleSubmit = () => {
    if (isSubmitting || inputDisabled) return;
    const trimmed = userInput.trim();
    if (trimmed === "") {
      setEmptyWarning(true);
      setTimeout(() => setEmptyWarning(false), 2000);
      return;
    }
    const q = currentQuestion;
    if (!q) return;
    setIsSubmitting(true);
    setInputDisabled(true);
    const result = gradeVerbTyping(userInput, q.correct_answer, q.accepted_answers);
    const points = result.isCorrect ? POINTS_PER_CORRECT : 0;
    const record = buildRecord(q, result.isCorrect, trimmed, result.errorType, "answered", points);
    pushRecord(record);
    if (result.isCorrect) {
      setScore((s) => s + points);
      setCorrectCount((c) => c + 1);
      setFeedback("correct");
    } else {
      setWrongCount((c) => c + 1);
      setFeedback("wrong");
    }
    setIsSubmitting(false);
    const delay = getAdvanceDelayMs(result.isCorrect ? "correct" : "wrong");
    advanceTimerRef.current = setTimeout(goToNext, delay);
  };

  const handleTimeout = () => {
    const q = currentQuestion;
    if (!q) return;
    const record = buildRecord(q, false, userInputRef.current.trim(), "timeout", "timeout", 0);
    pushRecord(record);
    setWrongCount((c) => c + 1);
    setFeedback("timeout");
    setInputDisabled(true);
    // AUTO NEXT V2: 시간종료도 1.2초 후 기존 goToNext 자동 호출.
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    advanceTimerRef.current = setTimeout(goToNext, COMMON_GAME_RULES.autoAdvanceDelayMs);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleInputChange = (e) => {
    setUserInput(e.target.value);
    userInputRef.current = e.target.value;
  };

  const Header = ({ tag }) => (
    <header className="sticky top-0 z-40 border-b border-slate-100 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <Link to="/games" className="flex items-center gap-2 font-bold text-slate-800">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
            <Keyboard className="h-5 w-5" />
          </span>
          {t("p2.run.verbBrand")}
        </Link>
        <span className="text-sm font-semibold text-slate-600">{tag}</span>
      </div>
    </header>
  );

  if (gameState === "intro") {
    return (
      <div className="min-h-screen bg-white">
        <Header tag={title} />
        <div className="mx-auto max-w-2xl px-4 py-12 md:py-16">
          <div className="text-center">
            <h1 className="text-3xl font-bold text-slate-800 md:text-4xl">{title}</h1>
            <p className="mt-4 text-base text-slate-600 md:text-lg">{subtitle}</p>
          </div>
          <div className="mt-8 rounded-2xl border-2 border-slate-100 bg-slate-50 p-6">
            <h2 className="text-sm font-bold text-slate-700">{t("p2.run.verbGameInfo")}</h2>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-blue-500" /> {t("p2.run.verbTotalFmt", { n: TOTAL })}</li>
              <li className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-blue-500" /> {t("p2.run.verbRuleOneJudge")}</li>
              <li className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-blue-500" /> {t("p2.run.verbRuleSpacing")}</li>
              <li className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-blue-500" /> {t("p2.run.verbRuleTypo")}</li>
            </ul>
          </div>
          {footerNote && (
            <p className="mt-4 text-center text-xs text-slate-400">{footerNote}</p>
          )}
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <Button onClick={handleStart} className="rounded-xl bg-blue-600 px-8 py-3 text-base hover:bg-blue-700">{t("p2.run.gameStart")}</Button>
            <Link to={backLink}>
              <Button variant="outline" className="w-full rounded-xl px-8 py-3 text-base sm:w-auto">
                <ArrowLeft className="mr-2 h-5 w-5" /> {backLabel}
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (gameState === "result") {
    return (
      <FillBlankResultScreen
        gameKey="verb_typing"
        records={answerRecords}
        score={score}
        correctCount={correctCount}
        wrongCount={wrongCount}
        totalQuestions={TOTAL}
        elapsedSeconds={finalElapsedSeconds || elapsedSeconds}
        averageResponseSeconds={averageResponseSeconds}
        saveState={saveState}
        onRetry={handleStart}
        backTo={backLink}
        title={resultTitle}
        userAnswerLabel={t("p2.run.verbUserAnswerLabel")}
        backLabel={backLabel}
      />
    );
  }

  if (!currentQuestion) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white px-4">
        <p className="text-sm text-slate-500">{t("p2.run.prepareFail")}</p>
      </div>
    );
  }

  const q = currentQuestion;
  const HANGUL_RE = /[\uAC00-\uD7A3]/;
  const englishMeaning = [q.verb_prompt, q.answer_translation]
    .map((v) => String(v || "").trim())
    .find((v) => /[A-Za-z]/.test(v) && !HANGUL_RE.test(v)) || "";
  const timeColor = timeLeft <= 10 ? "text-red-500" : "text-slate-700";
  return (
    <GameStageShell
      variant="frame"
      gameCode="verb_typing"
      gameName={t("game.catalog.verb_typing.name")}
      levelLabel={t(`game.${gameDifficulty}`)}
      backTo="/games/verb-typing"
      tutorial={tutorial}
    >
    <div
      className="game-viewport-shell bg-white"
      data-keyboard-open={keyboardOpen ? "true" : "false"}
    >
      <div className="game-viewport-inner mx-auto w-full max-w-2xl">
        <div className="game-compact-header flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-slate-200 bg-white p-3 shadow-sm">
          <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-700">{badgeText}</span>
          <span className="text-sm font-semibold text-slate-700">{t("p2.run.qNumberFmt", { n: currentIndex + 1, total: TOTAL })}</span>
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
            <span className="flex items-center gap-1 font-semibold text-slate-700"><Trophy className="h-4 w-4 text-amber-500" />{score}{t("p2.game.scoreUnit")}</span>
            <span className="flex items-center gap-1 font-semibold text-emerald-600"><CheckCircle2 className="h-4 w-4" />{t("p2.run.correctLabel")} {correctCount}</span>
            <span className="flex items-center gap-1 font-semibold text-red-500"><XCircle className="h-4 w-4" />{t("p2.run.wrongLabel")} {wrongCount}</span>
            <span className={`flex items-center gap-1 font-bold ${timeColor}`}><Clock className="h-4 w-4" />{formatClock(timeLeft)}</span>
          </div>
        </div>

        <div className="game-progress mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
          <div className="h-full rounded-full bg-blue-500 transition-all duration-300" style={{ width: `${((currentIndex + 1) / TOTAL) * 100}%` }} />
        </div>

        <div className="game-problem-frame mt-3 rounded-2xl border-2 border-slate-200 bg-slate-50">
          <div className="game-text-problem">
            <p className="text-sm font-medium text-slate-500">{t("p2.run.verbInstruction")}</p>
            <p className="mt-2 break-keep text-2xl font-bold leading-snug text-slate-800 md:text-4xl" dir="auto" data-tutorial="verb-prompt">
              {englishMeaning || t("p2.run.verbNoMeaning")}
            </p>
            <MeaningPronunciation
              pronunciation={q.pronunciation}
              pronunciationSymbol={q.pronunciation_symbol}
              language="korean"
              speakText={englishMeaning}
              speakLanguage="en-US"
              hintText={q.correct_answer ? q.correct_answer.trim().charAt(0) + "…" : ""}
            />
          </div>

          <div className="game-input-dock">
            <input
              ref={inputRef}
              data-tutorial="verb-input"
              type="text"
              value={userInput}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              disabled={inputDisabled}
              placeholder={t("p2.run.verbPlaceholder")}
              className="w-full rounded-xl border-2 border-slate-200 bg-white px-4 py-3 text-lg text-slate-800 shadow-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50 disabled:text-slate-400"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              enterKeyHint="done"
            />
            {emptyWarning && (
              <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-amber-600">
                <AlertCircle className="h-4 w-4" /> {t("p2.run.verbEmptyWarn")}
              </p>
            )}
            {feedback === "correct" && (
              <div className="mt-2 rounded-xl border-2 border-emerald-200 bg-emerald-50 p-3">
                <p className="flex items-center gap-2 font-bold text-emerald-700"><CheckCircle2 className="h-5 w-5" /> {t("p2.run.correctExclaim")}</p>
              </div>
            )}
            {feedback === "wrong" && (
              <div className="mt-2 rounded-xl border-2 border-red-200 bg-red-50 p-3">
                <p className="flex items-center gap-2 font-bold text-red-600"><XCircle className="h-5 w-5" /> {t("p2.run.wrongExclaim")}</p>
                <p className="mt-1 text-sm text-slate-500">{t("p2.run.correctAnswerPrefix")}<b className="text-slate-800">{q.correct_answer}</b></p>
              </div>
            )}
            {feedback === "timeout" && (
              <div className="mt-2 rounded-xl border-2 border-red-200 bg-red-50 p-3">
                <p className="flex items-center gap-2 font-bold text-red-600"><Clock className="h-5 w-5" /> {t("p2.run.timeoutExclaim")}</p>
                <p className="mt-1 text-sm text-slate-500">{t("p2.run.correctAnswerPrefix")}<b className="text-slate-800">{q.correct_answer}</b></p>
              </div>
            )}
            <div className="mt-3 flex gap-2">
              <Button onClick={handleSubmit} data-tutorial="verb-submit" disabled={isSubmitting || inputDisabled} className="flex-1 rounded-xl bg-blue-600 py-3 text-base hover:bg-blue-700 disabled:opacity-50">{t("p2.run.verbSubmit")}</Button>
              {(feedback === "wrong" || feedback === "timeout") && (
                <Button onClick={goToNext} className="flex-1 rounded-xl bg-blue-600 py-3 text-base hover:bg-blue-700">{t("p2.run.verbNext")}</Button>
              )}
            </div>
          </div>
        </div>
        {currentIndex > 0 && answerRecords.length > 0 && gameState === "playing" && !feedback && (
          <button type="button" onClick={() => setShowPrevReview(true)} className="mx-auto mt-3 flex items-center gap-1 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 shadow-sm hover:bg-slate-50">
            <ArrowLeft className="h-3.5 w-3.5" /> 이전 문제 보기
          </button>
        )}
        {!isRelay && <GameBottomActionBar quitTo={backLink} listTo="/games" />}
        <PreviousQuestionReview open={showPrevReview} records={answerRecords} currentIndex={currentIndex} onClose={() => setShowPrevReview(false)} />
      </div>
    </div>
    </GameStageShell>
  );
}