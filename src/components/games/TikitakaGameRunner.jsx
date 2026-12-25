import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import GameBottomActionBar from "@/components/games/GameBottomActionBar";
import { ArrowLeft, Check, X, AlertCircle } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useJudgmentLock } from "@/hooks/useJudgmentLock";
import { useGameResultSave } from "@/hooks/useGameResultSave";
import { createAnswerRecord, getAdvanceDelayMs, isLastQuestion } from "@/lib/gameEngine";
import { POINTS_PER_CORRECT } from "@/lib/gameRulesConfig";
import { normalizeTikitakaQuestion, shuffleOptions } from "@/lib/tikitakaUtils";
import TikitakaResultScreen from "@/components/games/TikitakaResultScreen";
import MeaningPronunciation from "@/components/games/MeaningPronunciation";
import { useI18n } from "@/i18n/I18nContext";
import { RELAY_EXECUTION_MODE, normalizeRelayGameResult } from "@/lib/relayRunnerContract";
import { useMobileGameViewport } from "@/hooks/useMobileGameViewport";
import { useSpeechPlayer } from "@/hooks/useSpeechPlayer";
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

// 티키타카 prompt "가: <가 대사> / 나: ___" 에서 가 대사만 추출해 TTS로 재생한다.
function extractGaLine(prompt) {
  const text = String(prompt || "").trim();
  if (!text) return "";
  const match = text.match(/^가\s*[:：]\s*([\s\S]*?)\s*\/?\s*나\s*[:：]/);
  if (match) return match[1].replace(/[\/\-\s]+$/, "").trim();
  return text.replace(/^가\s*[:：]\s*/, "").trim();
}

export default function TikitakaGameRunner({ config, executionMode = "single", relayContext = null, questionsOverride = null, onRelayComplete = null }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const isRelay = executionMode === RELAY_EXECUTION_MODE;
  const configQuestions = config?.questions ?? [];
  const level = config?.level ?? "beginner";
  const language = config?.language ?? "korean";
  const backTo = config?.backTo || "/games/tikitaka";
  // 릴레이 모드: 서버가 미리 구성한 questionsOverride만 사용. 단판에서는 무시.
  const questionsOverrideArray = Array.isArray(questionsOverride) ? questionsOverride : [];
  const relayQuestionCount = relayContext?.question_count ?? 0;
  const relayValid = !isRelay || (questionsOverrideArray.length === relayQuestionCount && relayQuestionCount > 0);
  const relayInvalid = isRelay && !relayValid;
  const rawQuestions = isRelay ? questionsOverrideArray : configQuestions;

  const questions = useMemo(
    () => rawQuestions.map(normalizeTikitakaQuestion).filter(Boolean),
    [rawQuestions]
  );
  const totalQuestions = questions.length;

  const { isLocked, tryAcquireLock, releaseLock } = useJudgmentLock();
  const { isAuthenticated, saveState, saveResult } = useGameResultSave();

  const [phase, setPhase] = useState("playing");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const [selectedOption, setSelectedOption] = useState(null);
  const [feedbackCorrectAnswer, setFeedbackCorrectAnswer] = useState("");
  const [feedbackExplanation, setFeedbackExplanation] = useState("");
  const [judgeError, setJudgeError] = useState(null);
  const [judging, setJudging] = useState(false);
  const [answerRecords, setAnswerRecords] = useState([]);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  // 🎮 인터랙티브 튜토리얼 — 처음 1번 자동 표시 · [?] 다시보기
  const tutorial = useGameTutorial("tikitaka", { ready: phase === "playing" });
  const [finalElapsedSeconds, setFinalElapsedSeconds] = useState(0);

  const startedAtRef = useRef(Date.now());
  const questionStartedAtRef = useRef(Date.now());
  const clientSessionIdRef = useRef(generateId("gs"));
  const clientLearningSessionIdRef = useRef(generateId("ls"));
  const advanceTimerRef = useRef(null);
  const advancingRef = useRef(false);
  const savedRef = useRef(false);
  const relayCompletionSentRef = useRef(false);
  const spokenCodeRef = useRef(null);
  const { speak, cancel } = useSpeechPlayer();
  const [showPrevReview, setShowPrevReview] = useState(false);

  const currentQuestion = questions[currentIndex] ?? null;
  const gaLine = currentQuestion ? extractGaLine(currentQuestion.prompt) : "";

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
    setFeedbackExplanation("");
    setJudgeError(null);
    setJudging(false);
    advancingRef.current = false;
    questionStartedAtRef.current = Date.now();
  }, [currentIndex, phase, currentQuestion]);

  // 문제 진입 시 가 대사를 1회 자동 재생. 같은 문제에서는 재렌더링되어도 반복하지 않는다.
  // 이전 음성이 재생 중이면 먼저 중지한 뒤 새 음성을 재생한다(겹침 방지).
  // 자동재생 실패해도 게임 진행은 막지 않는다(문제 듣기 버튼은 항상 유지).
  useEffect(() => {
    if (phase !== "playing" || !currentQuestion) return;
    if (tutorial.open) return; // 🎮 튜토리얼을 다 본 뒤에 자동 재생
    const code = currentQuestion.question_code;
    if (!code || spokenCodeRef.current === code) return;
    spokenCodeRef.current = code;
    cancel();
    speak(gaLine, "ko-KR");
  }, [phase, currentQuestion, gaLine, speak, cancel, tutorial.open]);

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
    };
  }, []);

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
      if (advanceTimerRef.current) { clearTimeout(advanceTimerRef.current); advanceTimerRef.current = null; }
      if (relayCompletionSentRef.current) return;
      relayCompletionSentRef.current = true;
      const lastRecord = records[records.length - 1];
      const result = normalizeRelayGameResult({
        gameType: "tikitaka",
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
      gameType: "tikitaka",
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

  // 선택지 클릭 → 서버 판정 함수(judgeTikitakaAnswer) 호출.
  // 클라이언트가 정답을 직접 비교하지 않는다 (정답 노출 방지).
  // 잠금으로 재선택·더블클릭·중복 판정 차단. 서버 판정은 멱등이므로 재전송해도 점수 중복 없음.
  const handleSelect = async (option) => {
    if (phase !== "playing" || feedback || judging) return;
    if (isLocked.current) return;
    if (!tryAcquireLock()) return;

    const q = currentQuestion;
    const answeredAtMs = Date.now();
    const responseTimeMs = Math.max(0, answeredAtMs - questionStartedAtRef.current);
    const responseTimeSeconds = responseTimeMs / 1000;
    const timeSpentSeconds = Math.max(0, Math.round(responseTimeMs / 1000));

    setJudgeError(null);
    setJudging(true);

    let judgment;
    try {
      const res = await base44.functions.invoke("judgeTikitakaAnswer", {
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
        gameType: "tikitaka",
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
    setFeedbackExplanation(feedbackText);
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
      <TikitakaResultScreen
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
      gameCode="tikitaka"
      gameName={t("game.catalog.tikitaka.name")}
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
            <h2 className="text-base font-bold text-slate-800">{t("p2.run.tikitakaInstruction")}</h2>
          </div>

          <p className="mt-5 break-keep text-2xl font-bold leading-relaxed text-slate-800 md:text-3xl" data-tutorial="tt-prompt">
            {currentQuestion.prompt}
          </p>
          <MeaningPronunciation
            meaning={feedback ? currentQuestion.meaning : ""}
            pronunciation={feedback ? currentQuestion.pronunciation : ""}
            pronunciationSymbol={feedback ? currentQuestion.pronunciation_symbol : ""}
            language={language}
            speakText={gaLine}
            speakLanguage={language === "english" ? "en-US" : "ko-KR"}
            hintText={currentQuestion.hint || ""}
          />

          {feedback && currentQuestion.example && (
            <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3">
              <p className="text-xs font-bold text-blue-500">{t("p2.run.completedConversation")}</p>
              <p className="mt-1 break-keep text-base font-semibold text-blue-800">{currentQuestion.example}</p>
              {currentQuestion.example_translation && (
                <p className="mt-1 break-keep text-sm text-blue-600">{currentQuestion.example_translation}</p>
              )}
            </div>
          )}

          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2" data-tutorial="tt-choices">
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

          {feedback && (
            <div className="mt-4 space-y-2">
              <div className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-bold ${feedback === "correct" ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>
                {feedback === "correct" ? <Check className="h-5 w-5" /> : <X className="h-5 w-5" />}
                {feedback === "correct" ? t("p2.run.correctExclaim") : t("p2.run.wrongExclaim")}
              </div>
              {feedback === "wrong" && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                  <span className="font-bold">{t("p2.run.correctAnswerPrefix")}</span>
                  {feedbackCorrectAnswer}
                </div>
              )}
              {feedbackExplanation && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                  <span className="font-bold">{t("p2.run.explanationPrefix")}</span>
                  {feedbackExplanation}
                </div>
              )}
            </div>
          )}
          {feedback && (
            <NextQuestionButton
              isLast={isLastQuestion(currentIndex, totalQuestions)}
              onClick={handleNextQuestion}
            />
          )}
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