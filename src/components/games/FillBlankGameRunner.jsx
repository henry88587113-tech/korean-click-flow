import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import GameBottomActionBar from "@/components/games/GameBottomActionBar";
import { ArrowLeft, Check, X, AlertCircle } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useJudgmentLock } from "@/hooks/useJudgmentLock";
import { useGameResultSave } from "@/hooks/useGameResultSave";
import { createAnswerRecord, getAdvanceDelayMs, isLastQuestion } from "@/lib/gameEngine";
import { POINTS_PER_CORRECT } from "@/lib/gameRulesConfig";
import { normalizeFillBlankQuestion, shuffleOptions } from "@/lib/fillBlankUtils";
import { saveFillBlankSession, clearFillBlankSession } from "@/lib/fillBlankSession";
import FillBlankResultScreen from "@/components/games/FillBlankResultScreen";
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
// 정답 판정 후 다음 문제로 자동 이동하기까지의 대기 시간(ms)
const AUTO_ADVANCE_DELAY_MS = 800;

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

export default function FillBlankGameRunner({ config, executionMode = "single", relayContext = null, questionsOverride = null, onRelayComplete = null, initialSession = null }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const isRelay = executionMode === RELAY_EXECUTION_MODE;
  const configQuestions = config?.questions ?? [];
  const level = config?.level ?? "beginner";
  const language = config?.language ?? "korean";
  const backTo = config?.backTo || "/games/fill-blank";
  // 릴레이 모드: 서버가 미리 구성한 questionsOverride만 사용. 단판에서는 무시.
  const questionsOverrideArray = Array.isArray(questionsOverride) ? questionsOverride : [];
  const relayQuestionCount = relayContext?.question_count ?? 0;
  const relayValid = !isRelay || (questionsOverrideArray.length === relayQuestionCount && relayQuestionCount > 0);
  const relayInvalid = isRelay && !relayValid;
  const rawQuestions = isRelay ? questionsOverrideArray : configQuestions;

  const questions = useMemo(
    () => rawQuestions.map(normalizeFillBlankQuestion).filter(Boolean),
    [rawQuestions]
  );
  const totalQuestions = questions.length;

  const { isLocked, tryAcquireLock, releaseLock } = useJudgmentLock();
  const { isAuthenticated, saveState, saveResult } = useGameResultSave();
  // 빈칸 문제 prompt는 정답(빈칸)을 노출하지 않으므로 자동 음성 재생에 안전하게 사용.
  const { speak, cancel } = useSpeechPlayer();

  const [phase, setPhase] = useState("playing");
  const [currentIndex, setCurrentIndex] = useState(() => Math.max(0, Number(initialSession?.currentIndex) || 0));
  const [feedback, setFeedback] = useState(null);
  const [selectedOption, setSelectedOption] = useState(null);
  const [feedbackCorrectAnswer, setFeedbackCorrectAnswer] = useState("");
  // 예문은 정답을 낸 뒤(판정 응답)에만 받는다 — 답하기 전에는 화면에 없다. (뮤즈 검수 FAIL: 정답 사전 노출)
  const [feedbackExample, setFeedbackExample] = useState(null);
  const [judgeError, setJudgeError] = useState(null);
  const [judging, setJudging] = useState(false);
  const [answerRecords, setAnswerRecords] = useState(() => (Array.isArray(initialSession?.answerRecords) ? initialSession.answerRecords : []));
  const [score, setScore] = useState(() => Number(initialSession?.score) || 0);
  const [correctCount, setCorrectCount] = useState(() => Number(initialSession?.correctCount) || 0);
  const [wrongCount, setWrongCount] = useState(() => Number(initialSession?.wrongCount) || 0);
  const [elapsedSeconds, setElapsedSeconds] = useState(() => {
    // 이어하기 — 저장된 "실제로 푼 시간"에서 이어 간다(자리 비운 시간 제외, 30분 상한).
    const saved = Math.round(Number(initialSession?.elapsedSeconds) || 0);
    return Math.min(Math.max(0, saved), 30 * 60);
  });
  const [finalElapsedSeconds, setFinalElapsedSeconds] = useState(0);
  const [showPrevReview, setShowPrevReview] = useState(false);

  // 🎮 인터랙티브 튜토리얼 — 처음 1번 자동 표시 · [?] 다시보기
  const tutorial = useGameTutorial("fill_blank", { ready: phase === "playing" });

  const startedAtRef = useRef(
    Date.now() - Math.min(Math.max(0, Math.round(Number(initialSession?.elapsedSeconds) || 0)), 30 * 60) * 1000
  );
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

  // 답하기 전 화면에 보여 줄 공개 필드만 추린다 — 상위 데이터·옛 저장 세션에 example·correct_answer 가
  // 섞여 들어와도 화면에는 절대 나오지 않는다. (뮤즈 검수 FAIL: 답하기 전 빈칸 힌트에 정답 노출)
  const displayQuestion = useMemo(() => {
    if (!currentQuestion) return null;
    return {
      question_code: String(currentQuestion.question_code || ""),
      prompt: String(currentQuestion.prompt || ""),
      options: Array.isArray(currentQuestion.options) ? currentQuestion.options : [],
      meaning: String(currentQuestion.meaning || ""),
      hint: String(currentQuestion.hint || ""),
      pronunciation: String(currentQuestion.pronunciation || ""),
      pronunciation_symbol: String(currentQuestion.pronunciation_symbol || ""),
    };
  }, [currentQuestion]);

  // 문제마다 선택지를 한 번만 섞는다(정답이 항상 첫 번째가 되지 않도록).
  const shuffledOptions = useMemo(
    () => (displayQuestion ? shuffleOptions(displayQuestion.options) : []),
    [currentIndex, displayQuestion]
  );

  useEffect(() => {
    if (phase !== "playing" || !currentQuestion) return;
    if (advanceTimerRef.current) { clearTimeout(advanceTimerRef.current); advanceTimerRef.current = null; }
    setFeedback(null);
    setSelectedOption(null);
    setFeedbackCorrectAnswer("");
    setFeedbackExample(null);
    setJudgeError(null);
    setJudging(false);
    advancingRef.current = false;
    questionStartedAtRef.current = Date.now();
  }, [currentIndex, phase, currentQuestion]);

  // 빈칸 문제 prompt는 정답을 노출하지 않으므로(빈칸 ___ 포함) 문제 진입 시 자동 1회 재생.
  // 단판·릴레이 동일. 자동재생 실패해도 진행은 막지 않음. 수동 문제 듣기 버튼은 유지.
  useEffect(() => {
    if (phase !== "playing" || !displayQuestion) return;
    if (tutorial.open) return; // 🎮 튜토리얼을 다 본 뒤에 자동 재생
    if (autoPlayedIndexRef.current === currentIndex) return;
    autoPlayedIndexRef.current = currentIndex;
    speak(displayQuestion.prompt);
  }, [phase, currentIndex, displayQuestion, speak, tutorial.open]);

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

  // 진행 상황을 브라우저에 남긴다 — 새로고침(F5)해도 보던 문제·점수에서 이어진다.
  useEffect(() => {
    if (isRelay) return;
    if (phase !== "playing" || !questions.length) return;
    saveFillBlankSession(level, {
      questions,
      currentIndex,
      answerRecords,
      score,
      correctCount,
      wrongCount,
      startedAtMs: startedAtRef.current,
      elapsedSeconds,
    });
  }, [isRelay, level, phase, questions, currentIndex, answerRecords, score, correctCount, wrongCount, elapsedSeconds]);

  // 결과 화면에 도착했거나 다시 시작했으면 남긴 진행을 지운다(다음에는 새 판).
  useEffect(() => {
    if (isRelay) return;
    if (phase === "result") clearFillBlankSession(level);
  }, [isRelay, level, phase]);

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
      cancel();
    };
  }, [cancel]);

  useMobileGameViewport();

  // 결과 화면의 '푼 시간(Total time)'과 같은 기준으로 평균을 낸다.
  //  (뮤즈 검수 FAIL: Total 50초 · Avg 3.6초 — 문항별 응답시간 합은 피드백을 읽는 시간을 빼고 있어
  //   같은 화면의 Total과 숫자가 어긋났다. 이제 Total ÷ 문항수 = Avg 로 항상 맞아떨어진다.)
  const averageResponseSeconds = useMemo(() => {
    if (answerRecords.length === 0) return 0;
    const totalSeconds = Number(finalElapsedSeconds) || Number(elapsedSeconds) || 0;
    const divisor = totalQuestions || answerRecords.length;
    if (totalSeconds > 0 && divisor > 0) {
      return Math.round((totalSeconds / divisor) * 10) / 10;
    }
    const total = answerRecords.reduce(
      (sum, r) => sum + (Number(r.responseTimeSeconds) || Number(r.timeSpentSeconds) || 0),
      0
    );
    return Math.round((total / answerRecords.length) * 10) / 10;
  }, [answerRecords, elapsedSeconds, finalElapsedSeconds, totalQuestions]);

  const finishGame = (records, finalScore, finalCorrect, finalWrong) => {
    if (isRelay) {
      if (advanceTimerRef.current) { clearTimeout(advanceTimerRef.current); advanceTimerRef.current = null; }
      if (relayCompletionSentRef.current) return;
      relayCompletionSentRef.current = true;
      const lastRecord = records[records.length - 1];
      const result = normalizeRelayGameResult({
        gameType: "fill_blank",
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
      gameType: "fill_blank",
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

  // 선택지 클릭 → 서버 판정 함수(judgeFillBlankAnswer) 호출.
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
      const res = await base44.functions.invoke("judgeFillBlankAnswer", {
        question_code: q.question_code,
        revision: q.revision,
        selected_answer: option,
        attempt_id: clientLearningSessionIdRef.current,
      });
      const data = res?.data ?? res;
      if (!data || data.ok === false || typeof data.is_correct !== "boolean") {
        releaseLock();
        setJudging(false);
        setJudgeError(t("p2.run.judgeFailSelect"));
        return;
      }
      judgment = data;
    } catch {
      releaseLock();
      setJudging(false);
      setJudgeError(t("p2.run.judgeFailSelect"));
      return;
    }

    const isCorrect = !!judgment.is_correct;
    const points = Number(judgment.score) || 0;
    const correctAnswer = String(judgment.correct_answer || "");
    const feedbackText = String(judgment.feedback || "");
    const errorType = String(judgment.error_type || (isCorrect ? "none" : "wrong_choice"));
    const judgedExample = String(judgment.example || "").trim();
    if (judgedExample) {
      setFeedbackExample({
        example: judgedExample,
        translation: String(judgment.example_translation || "").trim(),
      });
    } else {
      setFeedbackExample(null);
    }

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
        gameType: "fill_blank",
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
      // 다음 문항을 그리기 '전에' 이전 문항의 정답/오답 표시를 즉시 비운다.
      //  (뮤즈 검수 FAIL: '씻어요'가 Q4·Q5에서 흐리게/회색으로 남아 보임 —
      //   effect에서 늦게 지우면 한 프레임 동안 이전 문항의 회색 보기 색이 남아 다음 문항 보기에 새어 든다)
      setFeedback(null);
      setSelectedOption(null);
      setFeedbackCorrectAnswer("");
      setFeedbackExample(null);
      setJudgeError(null);
      setJudging(false);
      setCurrentIndex((idx) => idx + 1);
      releaseLock();
      advancingRef.current = false;
    }
  };

  // 정답 판정(피드백 "correct") 후 800ms 대기 뒤 다음 문제로 자동 이동.
  // 오답은 기존처럼 [다음 문제] 버튼을 눌러야 이동한다.
  useEffect(() => {
    if (phase !== "playing" || feedback !== "correct") return;
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    advanceTimerRef.current = setTimeout(() => {
      advanceTimerRef.current = null;
      handleNextQuestion();
    }, AUTO_ADVANCE_DELAY_MS);
    return () => {
      if (advanceTimerRef.current) { clearTimeout(advanceTimerRef.current); advanceTimerRef.current = null; }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, feedback]);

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
    clearFillBlankSession(level);
    setScore(0);
    setCorrectCount(0);
    setWrongCount(0);
    setFeedback(null);
    setSelectedOption(null);
    setFeedbackCorrectAnswer("");
    setFeedbackExample(null);
    setJudgeError(null);
    setJudging(false);
    autoPlayedIndexRef.current = -1;
    advancingRef.current = false;
    cancel();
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
      <FillBlankResultScreen
        gameKey="fill_blank"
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
      gameCode="fill_blank"
      gameName={t("game.catalog.fill_blank.name")}
      levelLabel={t(`game.${level}`)}
      current={currentIndex + 1}
      total={totalQuestions}
      score={score}
      correctCount={correctCount}
      wrongCount={wrongCount}
      elapsedSeconds={elapsedSeconds}
      backTo={backTo}
      onExit={() => navigate(backTo)}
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

        <div className={`game-mobile-problem mt-6 rounded-2xl border-2 p-5 md:p-6 ${feedbackBorder}`} data-tutorial="fb-card">
          <div>
            <h2 className="text-base font-bold text-slate-800">{t("p2.run.fillBlankInstruction")}</h2>
          </div>

          <p className="mt-5 break-keep text-2xl font-bold leading-relaxed text-slate-800 md:text-3xl" data-question-prompt data-tutorial="fb-prompt">
            {displayQuestion.prompt}
          </p>
          {/* 🃏 2026-12-26 고스톱 TOP5 #4 — 영어 뜻(번역)·발음은 답을 고른 뒤에만 공개.
              답하기 전에 "I sell an item..." 이 보이면 빈칸에 들어갈 단어(팔아요)를 의미만으로 고를 수 있다(뮤즈 검수 P0). */}
          <MeaningPronunciation
            meaning={feedback ? displayQuestion.meaning : ""}
            pronunciation={feedback ? displayQuestion.pronunciation : ""}
            pronunciationSymbol={feedback ? displayQuestion.pronunciation_symbol : ""}
            language={language}
            speakText={displayQuestion.prompt}
            speakLanguage={language === "english" ? "en-US" : "ko-KR"}
            hintText={displayQuestion.hint || ""}
          />

          {feedback && feedbackExample?.example && (
            <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3">
              <p className="text-xs font-bold text-blue-500">{t("p2.run.exampleLabel")}</p>
              <p className="mt-1 break-keep text-base font-semibold text-blue-800">{feedbackExample.example}</p>
              {feedbackExample.translation && (
                <p className="mt-1 break-keep text-sm text-blue-600">{feedbackExample.translation}</p>
              )}
            </div>
          )}

          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2" data-tutorial="fb-choices">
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