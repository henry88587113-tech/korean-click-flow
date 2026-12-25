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
import { normalizeListeningQuestion, shuffleOptions, LISTENING_MAX_PLAYS } from "@/lib/listeningUtils";
import ListeningResultScreen from "@/components/games/ListeningResultScreen";
import MeaningPronunciation from "@/components/games/MeaningPronunciation";
import { useI18n } from "@/i18n/I18nContext";
import { RELAY_EXECUTION_MODE, normalizeRelayGameResult } from "@/lib/relayRunnerContract";
import { useMobileGameViewport } from "@/hooks/useMobileGameViewport";
import PreviousQuestionReview from "@/components/games/PreviousQuestionReview";
import NextQuestionButton from "@/components/games/NextQuestionButton";
import GameStageShell from "@/components/games/GameStageShell";
import { useGameTutorial, usePauseShift } from "@/hooks/useGameTutorial";

const POINTS_PER_QUESTION = POINTS_PER_CORRECT;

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

export default function ListeningGameRunner({ config, executionMode = "single", relayContext = null, questionsOverride = null, onRelayComplete = null }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const isRelay = executionMode === RELAY_EXECUTION_MODE;
  const configQuestions = config?.questions ?? [];
  const level = config?.level ?? "beginner";
  const language = config?.language ?? "korean";
  const backTo = config?.backTo || "/games/listening";
  // 릴레이 모드: 서버가 미리 구성한 questionsOverride만 사용. 단판에서는 무시.
  const questionsOverrideArray = Array.isArray(questionsOverride) ? questionsOverride : [];
  const relayQuestionCount = relayContext?.question_count ?? 0;
  const relayValid = !isRelay || (questionsOverrideArray.length === relayQuestionCount && relayQuestionCount > 0);
  const relayInvalid = isRelay && !relayValid;
  const rawQuestions = isRelay ? questionsOverrideArray : configQuestions;

  const questions = useMemo(
    () => rawQuestions.map(normalizeListeningQuestion).filter(Boolean),
    [rawQuestions]
  );
  const totalQuestions = questions.length;

  const { isLocked, tryAcquireLock, releaseLock } = useJudgmentLock();
  const { isAuthenticated, saveState, saveResult } = useGameResultSave();
  const { state, speaking, loading, speak, cancel } = useSpeechPlayer();

  const [phase, setPhase] = useState("playing");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const [selectedOption, setSelectedOption] = useState(null);
  const [feedbackCorrectAnswer, setFeedbackCorrectAnswer] = useState("");
  const [judgeError, setJudgeError] = useState(null);
  const [judging, setJudging] = useState(false);
  const [answerRecords, setAnswerRecords] = useState([]);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  // 🎮 인터랙티브 튜토리얼 — 처음 1번 자동 표시 · [?] 다시보기
  const tutorial = useGameTutorial("listening", { ready: phase === "playing" });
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
  // 문제별 자동 재생 완료 추적 — 같은 문제가 재렌더링으로 중복 자동 재생되지 않게 차단.
  const autoPlayedIndexRef = useRef(-1);

  const currentQuestion = questions[currentIndex] ?? null;

  // 문제마다 선택지를 한 번만 섞는다(정답이 항상 첫 번째가 되지 않도록).
  const shuffledOptions = useMemo(
    () => (currentQuestion ? shuffleOptions(currentQuestion.options) : []),
    [currentIndex, currentQuestion]
  );

  useEffect(() => {
    if (phase !== "playing" || !currentQuestion) return;
    if (advanceTimerRef.current) { clearTimeout(advanceTimerRef.current); advanceTimerRef.current = null; }
    setFeedback(null);
    setSelectedOption(null);
    setFeedbackCorrectAnswer("");
    setJudgeError(null);
    setJudging(false);
    setPlayCount(0);
    advancingRef.current = false;
    // 문제 이동 시 이전 음성 재생 취소
    cancel();
    questionStartedAtRef.current = Date.now();
  }, [currentIndex, phase, currentQuestion, cancel]);

  // 문제 진입 시 음성 자동 1회 재생(단판·릴레이 동일).
  // 자동 재생은 '횟수'에 포함하지 않는다 — 학생이 실제로 누른 [음성 듣기]만 3회로 센다.
  //  (뮤즈 검수 FAIL: 안내는 '문제당 최대 3회'인데 Q1에 들어가자마자 2/3로 줄어 있었음)
  // autoPlayedIndexRef 로 문제별 중복 자동 재생 방지(재렌더링·중복 effect 실행 차단).
  // 브라우저 자동재생이 실패해도 게임 진행은 막지 않는다(수동 듣기 버튼 유지).
  useEffect(() => {
    if (phase !== "playing" || !currentQuestion) return;
    if (tutorial.open) return; // 🎮 튜토리얼을 다 본 뒤에 자동 재생
    if (autoPlayedIndexRef.current === currentIndex) return;
    autoPlayedIndexRef.current = currentIndex;
    speak(currentQuestion.prompt);
  }, [phase, currentIndex, currentQuestion, speak]);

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

  // 페이지 이탈 / 언마운트 시 음성 재생 취소
  useEffect(() => {
    return () => {
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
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
    if (isRelay) {
      cancel();
      if (advanceTimerRef.current) { clearTimeout(advanceTimerRef.current); advanceTimerRef.current = null; }
      if (relayCompletionSentRef.current) return;
      relayCompletionSentRef.current = true;
      const lastRecord = records[records.length - 1];
      const result = normalizeRelayGameResult({
        gameType: "listening",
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
      gameType: "listening",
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

  // 음성 재생 — 문제당 최대 3회, 재생 중 연속 클릭 방지.
  const handlePlay = () => {
    if (phase !== "playing" || feedback || judging || !currentQuestion) return;
    if (playCount >= LISTENING_MAX_PLAYS) return;
    if (speaking || loading) return;
    setPlayCount((n) => n + 1);
    speak(currentQuestion.prompt);
  };

  // 선택지 클릭 → 서버 판정 함수(judgeListeningAnswer) 호출.
  // 클라이언트가 정답을 직접 비교하지 않는다 (정답 노출 방지).
  // 잠금으로 재선택·더블클릭·중복 판정 차단. 서버 판정은 멱등이므로 재전송해도 점수 중복 없음.
  const handleSelect = async (option) => {
    if (phase !== "playing" || feedback || judging) return;
    if (isLocked.current) return;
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
      const res = await base44.functions.invoke("judgeListeningAnswer", {
        question_code: q.question_code,
        revision: q.revision,
        selected_answer: option,
        attempt_id: clientLearningSessionIdRef.current,
      });
      const data = res?.data ?? res;
      if (!data || data.ok === false || typeof data.is_correct !== "boolean") {
        releaseLock();
        setJudging(false);
        setJudgeError(t("p2.run.judgeFailCheck"));
        return;
      }
      judgment = data;
    } catch {
      releaseLock();
      setJudging(false);
      setJudgeError(t("p2.run.judgeFailCheck"));
      return;
    }

    const isCorrect = !!judgment.is_correct;
    const points = Number(judgment.score) || 0;
    const correctAnswer = String(judgment.correct_answer || "");
    const feedbackText = String(judgment.feedback || "");
    const errorType = String(judgment.error_type || (isCorrect ? "none" : "wrong_choice"));

    const record = {
      ...createAnswerRecord({
        questionIndex: currentIndex,
        prompt: q.prompt,
        userAnswer: option,
        correctAnswer,
        isCorrect,
        points,
        maxPoints: POINTS_PER_QUESTION,
        timeSpentSeconds,
        answeredAt: new Date(answeredAtMs).toISOString(),
        answerStatus: "answered",
        errorType,
        errorDetail: feedbackText,
        explanation: feedbackText,
        languageType: "korean",
        gameType: "listening",
        level,
        meaning: q.meaning,
        hint: q.hint,
        questionCode: q.question_code,
        sourceBatchCode: q.source_batch_code,
      }),
      revision: q.revision,
      responseTimeMs,
      responseTimeSeconds,
      selectedOption: option,
      options: q.options,
    };

    const newRecords = [...answerRecords, record];
    const newScore = score + points;
    const newCorrect = correctCount + (isCorrect ? 1 : 0);
    const newWrong = wrongCount + (isCorrect ? 0 : 1);
    setAnswerRecords(newRecords);
    setScore(newScore);
    setCorrectCount(newCorrect);
    setWrongCount(newWrong);
    setSelectedOption(option);
    setFeedbackCorrectAnswer(correctAnswer);
    setFeedback(isCorrect ? "correct" : "wrong");
    setJudging(false);
  };

  const handleNextQuestion = () => {
    if (advanceTimerRef.current) { clearTimeout(advanceTimerRef.current); advanceTimerRef.current = null; }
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

  const handleRetry = () => {
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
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
    setSelectedOption(null);
    setFeedbackCorrectAnswer("");
    setJudgeError(null);
    setJudging(false);
    setPlayCount(0);
    autoPlayedIndexRef.current = -1;
    advancingRef.current = false;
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

  if (phase === "result") {
    return (
      <ListeningResultScreen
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

  const remainingPlays = LISTENING_MAX_PLAYS - playCount;

  return (
    <GameStageShell
      gameCode="listening"
      gameName={t("game.catalog.listening.name")}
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
      <div className="game-mobile-content mx-auto max-w-2xl px-4 py-6 md:py-10">
        <div className="game-mobile-meta flex items-center justify-between gap-2">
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
              {t("p2.run.listenInstruction")}
            </h2>
          </div>

          {/* 음성 재생 영역 — 정답 문장은 화면에 표시하지 않음 */}
          <div className="mt-6 flex flex-col items-center gap-3 rounded-xl bg-white px-4 py-8">
            <button
              type="button"
              onClick={handlePlay}
              data-tutorial="ls-play"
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
                ? t("p2.run.listenPlayFmt", { remain: remainingPlays, max: LISTENING_MAX_PLAYS })
                : t("p2.run.listenUsedAll", { max: LISTENING_MAX_PLAYS })}
            </p>
          </div>

          {/* 듣기 정답 문장의 뜻은 답한 뒤에만 보여 준다 —
              답하기 전에 영어 뜻이 보이면 소리를 듣지 않고도 정답을 고를 수 있다(뮤즈 검수 FAIL). */}
          <MeaningPronunciation
            meaning={feedback ? currentQuestion.meaning : ""}
            pronunciation={feedback ? currentQuestion.pronunciation : ""}
            pronunciationSymbol={feedback ? currentQuestion.pronunciation_symbol : ""}
            language={language}
          />

          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2" data-tutorial="ls-choices">
            {shuffledOptions.map((option) => {
              const isSelected = selectedOption === option;
              const isCorrectOption = feedback && option === feedbackCorrectAnswer;
              let optionClass = "border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50 text-slate-800";
              if (feedback) {
                if (isCorrectOption) {
                  optionClass = "border-emerald-300 bg-emerald-50 text-emerald-800";
                } else if (isSelected) {
                  optionClass = "border-red-300 bg-red-50 text-red-700";
                } else {
                  optionClass = "border-slate-200 bg-white text-slate-400";
                }
              }
              return (
                <button
                  key={option}
                  type="button"
                  disabled={!!feedback || judging}
                  onClick={() => handleSelect(option)}
                  className={`flex min-h-[56px] items-center justify-center rounded-xl border-2 px-4 py-3 text-center text-lg font-semibold transition disabled:cursor-not-allowed ${optionClass}`}
                >
                  {option}
                </button>
              );
            })}
          </div>

          {judgeError && (
            <div className="mt-4 flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-700">
              <AlertCircle className="h-5 w-5" />
              {judgeError}
            </div>
          )}

          {feedback === "correct" && (
            <div className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-100 px-4 py-3 text-sm font-bold text-emerald-700">
              <Check className="h-5 w-5" />
              {t("p2.run.correctExclaim")}
            </div>
          )}
          {feedback === "wrong" && (
            <div className="mt-4 space-y-2">
              <div className="flex items-center gap-2 rounded-xl bg-red-100 px-4 py-3 text-sm font-bold text-red-700">
                <X className="h-5 w-5" />
                {t("p2.run.wrongExclaim")}
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                <span className="font-bold">{t("p2.run.correctAnswerPrefix")}</span>
                {feedbackCorrectAnswer}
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
          {t("p2.run.listenMaxPerQ", { max: LISTENING_MAX_PLAYS })}
        </p>
        {currentIndex > 0 && answerRecords.length > 0 && phase === "playing" && !feedback && (
          <button type="button" onClick={() => setShowPrevReview(true)} className="mx-auto mt-3 flex items-center gap-1 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 shadow-sm hover:bg-slate-50">
            <ArrowLeft className="h-3.5 w-3.5" /> 이전 문제 보기
          </button>
        )}
        {!isRelay && <GameBottomActionBar quitTo={backTo} listTo="/games" />}
        <PreviousQuestionReview open={showPrevReview} records={answerRecords} currentIndex={currentIndex} onClose={() => setShowPrevReview(false)} />
      </div>
    </GameStageShell>
  );
}