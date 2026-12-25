import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import GameBottomActionBar from "@/components/games/GameBottomActionBar";
import { ArrowLeft, Check, X, Shuffle, AlertCircle, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useJudgmentLock } from "@/hooks/useJudgmentLock";
import { useGameResultSave } from "@/hooks/useGameResultSave";
import { createAnswerRecord, getAdvanceDelayMs, isLastQuestion } from "@/lib/gameEngine";
import { POINTS_PER_CORRECT } from "@/lib/gameRulesConfig";
import {
  createPieceInstances,
  createInitialSelection,
  selectPiece,
  deselectPiece,
  resetSelection,
  isAllSelected,
  judgeSentenceOrder,
} from "@/lib/sentenceOrderUtils";
import SentenceOrderResultScreen from "@/components/games/SentenceOrderResultScreen";
import MeaningPronunciation from "@/components/games/MeaningPronunciation";
import { useSpeechPlayer } from "@/hooks/useSpeechPlayer";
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

const POINTS_PER_QUESTION = POINTS_PER_CORRECT;
const AUTO_SUBMIT_DELAY_MS = 280;
export default function SentenceOrderGameRunner({ config, executionMode = "single", relayContext = null, questionsOverride = null, onRelayComplete = null }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const isRelay = executionMode === RELAY_EXECUTION_MODE;
  const configQuestions = config?.questions ?? [];
  const level = config?.level ?? "beginner";
  const language = config?.language ?? "korean";
  const backTo = config?.backTo || "/games/typing";
  // 릴레이 모드: 서버가 미리 구성한 questionsOverride만 사용. 단판에서는 무시.
  const questionsOverrideArray = Array.isArray(questionsOverride) ? questionsOverride : [];
  const relayQuestionCount = relayContext?.question_count ?? 0;
  const relayValid = !isRelay || (questionsOverrideArray.length === relayQuestionCount && relayQuestionCount > 0);
  const relayInvalid = isRelay && !relayValid;
  const questions = isRelay ? questionsOverrideArray : configQuestions;
  const totalQuestions = questions.length;

  const { isLocked, tryAcquireLock, releaseLock } = useJudgmentLock();
  const { isAuthenticated, saveState, saveResult } = useGameResultSave();

  const [phase, setPhase] = useState("playing");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selection, setSelection] = useState(() => createInitialSelection([]));
  const [feedback, setFeedback] = useState(null); // "correct" | "wrong" | null
  const [, setShowCorrect] = useState(false);
  const [answerRecords, setAnswerRecords] = useState([]);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [showPrevReview, setShowPrevReview] = useState(false);

  const startedAtRef = useRef(Date.now());
  const questionStartedAtRef = useRef(Date.now());
  const clientSessionIdRef = useRef(generateId("gs"));
  const clientLearningSessionIdRef = useRef(generateId("ls"));
  const advanceTimerRef = useRef(null);
  const autoSubmitTimerRef = useRef(null);
  const autoSubmitAtRef = useRef(0);
  const savedRef = useRef(false);
  const relayCompletionSentRef = useRef(false);

  // 정답 후 "문제 듣기" 음성 재생 상태 — Runner가 직접 소유(이동 게이트용).
  const { speaking, loading, speak: playSpeech, cancel: cancelSpeech } = useSpeechPlayer();
  const [delayElapsed, setDelayElapsed] = useState(false);
  const pendingAdvanceRef = useRef(null);
  const advancingRef = useRef(false);

  const currentQuestion = questions[currentIndex] ?? null;
  const feedbackSpeakText = feedback && currentQuestion
    ? (currentQuestion.answer || currentQuestion.correct_answer || currentQuestion.sentence || (currentQuestion.parts || []).join(" "))
    : "";

  // 문제 변경 시 조각 초기화
  useEffect(() => {
    if (phase !== "playing" || !currentQuestion) return;
    if (advanceTimerRef.current) { clearTimeout(advanceTimerRef.current); advanceTimerRef.current = null; }
    const pieces = createPieceInstances(currentQuestion.parts || [], currentIndex);
    setSelection(createInitialSelection(pieces));
    setFeedback(null);
    setShowCorrect(false);
    questionStartedAtRef.current = Date.now();
    advancingRef.current = false;
    pendingAdvanceRef.current = null;
    setDelayElapsed(false);
    cancelSpeech();
  }, [currentIndex, phase, currentQuestion]);

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
      if (autoSubmitTimerRef.current) clearTimeout(autoSubmitTimerRef.current);
    };
  }, []);

  useMobileGameViewport();

  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [finalElapsedSeconds, setFinalElapsedSeconds] = useState(0);
  // 🎮 인터랙티브 튜토리얼 — 처음 1번 자동 표시 · [?] 다시보기
  const tutorial = useGameTutorial("sentence_order", { ready: phase === "playing" });

  // 실시간 총 진행 시간 — 첫 문제 표시 순간부터 시작, 결과 화면 이동 시 정지.
  // 리렌더링해도 startedAtRef 기준이므로 0으로 초기화되지 않음.
  // 🎮 튜토리얼이 열린 동안에는 멈춘다(닫힌 뒤 경과시간 보정).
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

  const averageResponseSeconds = useMemo(() => {
    if (answerRecords.length === 0) return 0;
    const total = answerRecords.reduce(
      (sum, r) => sum + (Number(r.responseTimeSeconds) || Number(r.timeSpentSeconds) || 0),
      0
    );
    return Math.round((total / answerRecords.length) * 10) / 10;
  }, [answerRecords]);

  const handleSelect = (pieceInstanceId) => {
    if (isLocked.current || feedback) return;
    setSelection((prev) => selectPiece(prev, pieceInstanceId));
  };

  const handleDeselect = (pieceInstanceId) => {
    if (isLocked.current || feedback) return;
    setSelection((prev) => deselectPiece(prev, pieceInstanceId));
  };

  const handleReset = () => {
    if (isLocked.current || feedback) return;
    setSelection((prev) => resetSelection(prev));
  };

  const finishGame = (records, finalScore, finalCorrect, finalWrong) => {
    if (isRelay) {
      if (advanceTimerRef.current) { clearTimeout(advanceTimerRef.current); advanceTimerRef.current = null; }
      if (autoSubmitTimerRef.current) { clearTimeout(autoSubmitTimerRef.current); autoSubmitTimerRef.current = null; }
      if (relayCompletionSentRef.current) return;
      relayCompletionSentRef.current = true;
      const lastRecord = records[records.length - 1];
      const result = normalizeRelayGameResult({
        gameType: "sentence_order",
        questions,
        answerRecords: records,
        startedAt: new Date(startedAtRef.current).toISOString(),
        endedAt: lastRecord?.answeredAt || new Date().toISOString(),
      });
      if (typeof onRelayComplete === "function") onRelayComplete(result);
      return;
    }
    const endedAt = new Date().toISOString();
    const startedAt = new Date(startedAtRef.current).toISOString();
    const finalElapsed = Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000));
    setFinalElapsedSeconds(finalElapsed);
    const gameData = {
      gameType: "sentence_order",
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

  const runJudgment = () => {
    if (phase !== "playing" || feedback) return;
    if (isLocked.current) return;
    if (!tryAcquireLock()) return;
    if (!isAllSelected(selection)) return;

    const q = currentQuestion;
    const judgment = judgeSentenceOrder({
      selectedOrder: selection.selected,
      correctAnswer: q.answer,
      acceptedAnswers: q.accepted_answers,
      pieces: q.parts || [],
      language,
      gameType: "sentence_order",
    });
    // 응답시간 종료 시점 = 마지막 조각 선택 시점(autoSubmitAtRef).
    // 280ms 자동 제출 준비시간·800ms/1200ms 피드백 대기시간은 응답시간에서 제외.
    const submitAtMs = autoSubmitAtRef.current || Date.now();
    const questionStartedAtIso = new Date(questionStartedAtRef.current).toISOString();
    const responseTimeMs = Math.max(0, submitAtMs - questionStartedAtRef.current);
    const responseTimeSeconds = responseTimeMs / 1000;
    const timeSpentSeconds = Math.max(0, Math.round(responseTimeMs / 1000));
    const points = judgment.isCorrect ? POINTS_PER_QUESTION : 0;
    const errorType = judgment.errorType === "none" ? "none" : judgment.errorType === "empty" ? "empty" : "word_order";

    const record = {
      ...createAnswerRecord({
        questionIndex: currentIndex,
        prompt: (q.parts || []).join(" / "),
        userAnswer: judgment.userAnswer,
        correctAnswer: q.answer,
        isCorrect: judgment.isCorrect,
        points,
        maxPoints: POINTS_PER_QUESTION,
        timeSpentSeconds,
        answeredAt: new Date(submitAtMs).toISOString(),
        answerStatus: "answered",
        errorType,
        errorDetail: judgment.errorDetail,
        explanation: judgment.explanation,
        languageType: "korean",
        gameType: "sentence_order",
        level,
        meaning: q.meaning,
        questionCode: q.question_code,
        sourceBatchCode: q.source_batch_code,
      }),
      questionStartedAt: questionStartedAtIso,
      responseTimeMs,
      responseTimeSeconds,
      originalParts: q.parts,
      displayedParts: q.parts,
      selectedPartIds: selection.selected.map((p) => p.piece_instance_id),
      userOrder: selection.selected.map((p) => p.text),
      hint: q.hint,
      originalFileName: q.original_file_name,
      revision: q.revision,
      matched_answer: judgment.matched_answer || "",
      matched_answer_type: judgment.matched_answer_type || "none",
    };

    const newRecords = [...answerRecords, record];
    const newScore = score + points;
    const newCorrect = correctCount + (judgment.isCorrect ? 1 : 0);
    const newWrong = wrongCount + (judgment.isCorrect ? 0 : 1);
    setAnswerRecords(newRecords);
    setScore(newScore);
    setCorrectCount(newCorrect);
    setWrongCount(newWrong);
    setFeedback(judgment.isCorrect ? "correct" : "wrong");
    setShowCorrect(!judgment.isCorrect);

    // 학습형 게임: 자동 이동 없음. feedback 표시 후 학생이 "다음 문제" 버튼을 직접 눌러 이동(기존 handleNextQuestion 재사용).
    // 280ms 자동 제출·판정·조각 선택 방식은 유지.
  };

  // 문장 완성 즉시 자동 제출 — 마지막 조각 선택 후 약 280ms 대기 후 판정.
  // 대기 중 조각을 빼면(미완성) 타이머가 취소되고, 판정·중복 제출은 잠금으로 차단된다.
  // 응답시간은 마지막 조각 선택 시점(autoSubmitAtRef) 기준이며 280ms 대기시간은 제외된다.
  useEffect(() => {
    if (phase !== "playing" || feedback || isLocked.current) return;
    if (!isAllSelected(selection)) return;
    if (autoSubmitTimerRef.current) return;
    autoSubmitAtRef.current = Date.now();
    autoSubmitTimerRef.current = setTimeout(() => {
      autoSubmitTimerRef.current = null;
      runJudgment();
    }, AUTO_SUBMIT_DELAY_MS);
    return () => {
      if (autoSubmitTimerRef.current) {
        clearTimeout(autoSubmitTimerRef.current);
        autoSubmitTimerRef.current = null;
      }
    };
  }, [selection, phase, feedback]);

  // 학습형 게임: 정답·오답 모두 자동 이동 없음. 학생이 "다음 문제" 버튼을 직접 눌러 이동.
  // 음성 재생 중이면 "다음 문제" 클릭 시 안전하게 정지 후 이동.
  const handleNextQuestion = () => {
    if (advanceTimerRef.current) { clearTimeout(advanceTimerRef.current); advanceTimerRef.current = null; }
    if (advancingRef.current) return;
    advancingRef.current = true;
    cancelSpeech();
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
    if (autoSubmitTimerRef.current) {
      clearTimeout(autoSubmitTimerRef.current);
      autoSubmitTimerRef.current = null;
    }
    autoSubmitAtRef.current = 0;
    releaseLock();
    savedRef.current = false;
    advancingRef.current = false;
    pendingAdvanceRef.current = null;
    setDelayElapsed(false);
    cancelSpeech();
    relayCompletionSentRef.current = false;
    startedAtRef.current = Date.now();
    clientSessionIdRef.current = generateId("gs");
    clientLearningSessionIdRef.current = generateId("ls");
    setPhase("playing");
    setCurrentIndex(0);
    setAnswerRecords([]);
    setScore(0);
    setCorrectCount(0);
    setWrongCount(0);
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
      <SentenceOrderResultScreen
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

  return (
    <GameStageShell
      variant="frame"
      gameCode="sentence_order"
      gameName={t("game.catalog.sentence_order.name")}
      levelLabel={t(`game.${level}`)}
      backTo={backTo}
      tutorial={tutorial}
    >
      <div className="game-mobile-content mx-auto max-w-2xl px-4 py-6 md:py-10">
        {/* Header */}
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

        {/* Progress */}
        <div className="game-mobile-secondary mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full rounded-full bg-blue-500 transition-all"
            style={{ width: `${((currentIndex + (feedback ? 1 : 0)) / totalQuestions) * 100}%` }}
          />
        </div>

        {/* Question */}
        <div className={`game-mobile-problem mt-6 rounded-2xl border-2 p-5 md:p-6 ${feedbackBorder}`}>
          <div>
            <h2 className="text-base font-bold text-slate-800">{t("p2.run.sentenceOrderInstruction")}</h2>
            <MeaningPronunciation
              meaning={currentQuestion.meaning}
              pronunciation={currentQuestion.pronunciation}
              pronunciationSymbol={currentQuestion.pronunciation_symbol}
              language={language}
              speakText=""
              hintText={currentQuestion.hint || currentQuestion.meaning || ""}
            />
            {feedback && feedbackSpeakText && (
              <div className="mt-2 flex">
                <button
                  type="button"
                  disabled={speaking || loading}
                  onClick={() => playSpeech(feedbackSpeakText, language === "english" ? "en-US" : "ko-KR")}
                  className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700 shadow-sm disabled:opacity-50"
                >
                  <Volume2 className="mr-1 h-3.5 w-3.5" />
                  {loading || speaking ? t("p2.review.playing") : t("p2.review.listenQuestion")}
                </button>
              </div>
            )}
          </div>

          {/* Selected area (아래쪽: 학생이 선택한 순서) */}
          <div className="mt-5">
            <p className="mb-2 text-xs font-medium text-slate-500">{t("p2.run.selectedOrder")}</p>
            <div className="min-h-[64px] rounded-xl border-2 border-dashed border-slate-300 bg-white p-3" data-tutorial="so-selected">
              {selection.selected.length === 0 ? (
                <p className="py-3 text-center text-xs text-slate-400">{t("p2.run.selectedOrderEmpty")}</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {selection.selected.map((piece) => (
                    <button
                      key={piece.piece_instance_id}
                      type="button"
                      disabled={!!feedback}
                      onClick={() => handleDeselect(piece.piece_instance_id)}
                      className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-medium text-slate-800 transition hover:border-blue-400 disabled:opacity-60"
                    >
                      {piece.text}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Available area (위쪽: 아직 선택하지 않은 조각) */}
          <div className="mt-4">
            <p className="mb-2 text-xs font-medium text-slate-500">{t("p2.run.availablePieces")}</p>
            <div className="min-h-[64px] rounded-xl border border-slate-200 bg-slate-50 p-3" data-tutorial="so-bank">
              {selection.available.length === 0 ? (
                <p className="py-3 text-center text-xs text-slate-400">{t("p2.run.allPiecesSelected")}</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {selection.available.map((piece) => (
                    <button
                      key={piece.piece_instance_id}
                      type="button"
                      disabled={!!feedback}
                      onClick={() => handleSelect(piece.piece_instance_id)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 shadow-sm transition hover:border-blue-400 hover:bg-blue-50 disabled:opacity-60"
                    >
                      {piece.text}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Feedback */}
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
                <span className="font-bold">{t("p2.run.correctSentencePrefix")}</span>
                {currentQuestion.answer}
              </div>
            </div>
          )}
          {feedback && (
            <NextQuestionButton
              isLast={isLastQuestion(currentIndex, totalQuestions)}
              onClick={handleNextQuestion}
            />
          )}

          {/* Controls */}
          <div className="mt-5 flex justify-start">
            <Button
              type="button"
              variant="outline"
              onClick={handleReset}
              disabled={!!feedback || selection.selected.length === 0}
              className="rounded-xl"
            >
              <Shuffle className="mr-2 h-4 w-4" />
              {t("p2.run.resetArrangement")}
            </Button>
          </div>
        </div>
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

function q_meaning(q) {
  return q?.meaning;
}

function formatClock(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}