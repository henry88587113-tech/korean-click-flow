import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import GameBottomActionBar from "@/components/games/GameBottomActionBar";
import { ArrowLeft, CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { base44 } from "@/api/base44Client";
import { useJudgmentLock } from "@/hooks/useJudgmentLock";
import { useGameResultSave } from "@/hooks/useGameResultSave";
import { useMobileGameViewport } from "@/hooks/useMobileGameViewport";
import { createAnswerRecord, isLastQuestion } from "@/lib/gameEngine";
import NextQuestionButton from "@/components/games/NextQuestionButton";
import FillBlankResultScreen from "@/components/games/FillBlankResultScreen";
import { normalizeWrongSentenceQuestion, shuffleWrongSentenceOptions } from "@/lib/wrongSentenceUtils";
import { RELAY_EXECUTION_MODE, normalizeRelayGameResult } from "@/lib/relayRunnerContract";
import { useI18n } from "@/i18n/I18nContext";
import PreviousQuestionReview from "@/components/games/PreviousQuestionReview";
import GameStageShell from "@/components/games/GameStageShell";
import { useGameTutorial, usePauseShift } from "@/hooks/useGameTutorial";

const POINTS_PER_QUESTION = 10;

function makeId(prefix) {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return `${prefix}-${crypto.randomUUID()}`;
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export default function WrongSentenceGameRunner({
  questions = [],
  difficulty = "intermediate",
  executionMode = "single",
  relayContext = null,
  questionsOverride = null,
  onRelayComplete = null,
}) {
  useMobileGameViewport();
  const { t } = useI18n();
  const navigate = useNavigate();
  const isRelay = executionMode === RELAY_EXECUTION_MODE;
  // 릴레이 모드: 서버가 구성한 questionsOverride 사용, 난이도는 relayContext에서 가져온다(intermediate 고정).
  const effectiveDifficulty = isRelay ? (relayContext?.difficulty || "intermediate") : difficulty;
  const rawQuestions = isRelay ? (Array.isArray(questionsOverride) ? questionsOverride : []) : questions;
  const normalized = useMemo(
    () => rawQuestions.map(normalizeWrongSentenceQuestion).filter(Boolean),
    [rawQuestions]
  );
  const totalQuestions = normalized.length;
  const reviewQuestions = useMemo(() => {
    const map = {};
    for (const q of normalized) {
      if (q?.question_code) map[q.question_code] = q;
    }
    return map;
  }, [normalized]);
  const { isLocked, tryAcquireLock, releaseLock } = useJudgmentLock();
  const { isAuthenticated, saveState, saveResult } = useGameResultSave();

  const [phase, setPhase] = useState("playing");
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [records, setRecords] = useState([]);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  // 🎮 인터랙티브 튜토리얼 — 처음 1번 자동 표시 · [?] 다시보기
  const tutorial = useGameTutorial("wrong_sentence", { ready: phase === "playing" });
  const [finalElapsedSeconds, setFinalElapsedSeconds] = useState(0);
  const [judging, setJudging] = useState(false);
  const [showPrevReview, setShowPrevReview] = useState(false);

  const startedAtRef = useRef(Date.now());
  const questionStartedAtRef = useRef(Date.now());
  const sessionIdRef = useRef(makeId("gs"));
  const learningSessionIdRef = useRef(makeId("ls"));
  const savedRef = useRef(false);
  const relayCompletionSentRef = useRef(false);
  const advancingRef = useRef(false);
  const advanceTimerRef = useRef(null);

  const current = normalized[index] || null;
  const options = useMemo(
    () => current ? shuffleWrongSentenceOptions(current.options) : [],
    [current?.question_code]
  );

  usePauseShift(tutorial.open, startedAtRef);
  useEffect(() => {
    if (phase !== "playing") return;
    if (tutorial.open) return;
    const id = setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAtRef.current) / 1000));
    }, 1000);
    return () => {
      clearInterval(id);
      if (advanceTimerRef.current) { clearTimeout(advanceTimerRef.current); advanceTimerRef.current = null; }
    };
  }, [phase, tutorial.open]);

  useEffect(() => {
    if (advanceTimerRef.current) { clearTimeout(advanceTimerRef.current); advanceTimerRef.current = null; }
    setSelected("");
    setFeedback(null);
    setJudging(false);
    advancingRef.current = false;
    questionStartedAtRef.current = Date.now();
  }, [index]);

  const finish = (nextRecords, nextScore, nextCorrect, nextWrong) => {
    // 릴레이 모드: 중간 결과 화면·saveResult 생략, onRelayComplete 1회 호출(최신 records 전달).
    if (isRelay) {
      if (relayCompletionSentRef.current) return;
      relayCompletionSentRef.current = true;
      const lastRecord = nextRecords[nextRecords.length - 1];
      const result = normalizeRelayGameResult({
        gameType: "wrong_sentence",
        questions: normalized,
        answerRecords: nextRecords,
        startedAt: new Date(startedAtRef.current).toISOString(),
        endedAt: lastRecord?.answeredAt || new Date().toISOString(),
      });
      if (typeof onRelayComplete === "function") onRelayComplete(result);
      return;
    }
    const endedAt = new Date().toISOString();
    const finalElapsed = Math.floor((Date.now() - startedAtRef.current) / 1000);
    setFinalElapsedSeconds(finalElapsed);
    if (isAuthenticated && !savedRef.current) {
      savedRef.current = true;
      saveResult({
        gameType: "wrong_sentence",
        difficulty,
        totalQuestions,
        score: nextScore,
        correctCount: nextCorrect,
        wrongCount: nextWrong,
        startedAt: new Date(startedAtRef.current).toISOString(),
        endedAt,
        clientSessionId: sessionIdRef.current,
        clientLearningSessionId: learningSessionIdRef.current,
        answerRecords: nextRecords,
      });
    }
    setPhase("result");
  };

  const choose = async (option) => {
    if (!current || feedback || judging || isLocked.current) return;
    if (!tryAcquireLock()) return;
    setJudging(true);
    setSelected(option);

    try {
      const response = await base44.functions.invoke("judgeWrongSentenceAnswer", {
        question_code: current.question_code,
        revision: current.revision,
        selected_answer: option,
        attempt_id: learningSessionIdRef.current,
        difficulty: effectiveDifficulty,
        game_type: "wrong_sentence",
      });
      const result = response?.data ?? response;
      if (!result?.ok || typeof result.is_correct !== "boolean") throw new Error("judge_failed");

      const isCorrect = result.is_correct;
      const points = Number(result.score) || 0;
      const answeredAt = Date.now();
      const seconds = Math.max(0, Math.round((answeredAt - questionStartedAtRef.current) / 1000));

      const record = {
        ...createAnswerRecord({
          questionIndex: index,
          prompt: current.instruction,
          userAnswer: option,
          correctAnswer: String(result.correct_answer || ""),
          isCorrect,
          points,
          maxPoints: POINTS_PER_QUESTION,
          timeSpentSeconds: seconds,
          answeredAt: new Date(answeredAt).toISOString(),
          answerStatus: "answered",
          errorType: isCorrect ? "none" : "wrong_choice",
          errorDetail: String(result.explanation || ""),
          explanation: String(result.explanation || ""),
          languageType: "korean",
          gameType: "wrong_sentence",
          level: effectiveDifficulty,
          meaning: String(result.translation || current.translation || ""),
          hint: String(result.corrected_sentence || current.corrected_sentence || ""),
          questionCode: current.question_code,
          sourceBatchCode: current.source_batch_code,
        }),
        // 이전 문제 보기에서 학생이 보았던 선택지 4개를 읽기 전용으로 표시하기 위해 보존.
        // 판정·점수에는 관여하지 않는 표시 전용 데이터.
        options,
      };

      const nextRecords = [...records, record];
      const nextScore = score + points;
      const nextCorrect = correctCount + (isCorrect ? 1 : 0);
      const nextWrong = wrongCount + (isCorrect ? 0 : 1);
      setRecords(nextRecords);
      setScore(nextScore);
      setCorrectCount(nextCorrect);
      setWrongCount(nextWrong);
      setFeedback({
        isCorrect,
        correctAnswer: String(result.correct_answer || ""),
        correctedSentence: String(result.corrected_sentence || ""),
        translation: String(result.translation || ""),
        pronunciation: String(result.pronunciation || ""),
        explanation: String(result.explanation || ""),
      });
    } catch {
      releaseLock();
      setJudging(false);
      setSelected("");
      alert(t("p2.run.judgeFailAlert"));
    }
  };

  const retry = () => window.location.reload();

  const handleNextQuestion = () => {
    if (advanceTimerRef.current) { clearTimeout(advanceTimerRef.current); advanceTimerRef.current = null; }
    if (advancingRef.current) return;
    advancingRef.current = true;
    if (isLastQuestion(index, totalQuestions)) {
      finish(records, score, correctCount, wrongCount);
    } else {
      setIndex((v) => v + 1);
      releaseLock();
      advancingRef.current = false;
    }
  };

  if (phase === "result") {
    const avg = records.length
      ? Math.round((records.reduce((sum, r) => sum + (Number(r.timeSpentSeconds) || 0), 0) / records.length) * 10) / 10
      : 0;
    return (
      <FillBlankResultScreen
        gameKey="wrong_sentence"
        records={records}
        score={score}
        correctCount={correctCount}
        wrongCount={wrongCount}
        totalQuestions={totalQuestions}
        elapsedSeconds={finalElapsedSeconds}
        averageResponseSeconds={avg}
        saveState={saveState}
        onRetry={retry}
        backTo="/games"
        title={t("p2.run.wsResultTitle")}
        userAnswerLabel={t("p2.run.wsUserAnswerLabel")}
        reviewQuestions={reviewQuestions}
      />
    );
  }

  if (!current) return null;

  return (
    <GameStageShell
      gameCode="wrong_sentence"
      gameName={t("game.catalog.wrong_sentence.name")}
      levelLabel={t(`game.${difficulty}`)}
      current={index + 1}
      total={totalQuestions}
      score={score}
      correctCount={correctCount}
      wrongCount={wrongCount}
      elapsedSeconds={elapsedSeconds}
      backTo="/games"
      tutorial={tutorial}
    >
      <div className="game-mobile-content mx-auto max-w-2xl px-4 py-5">
        <div className="game-mobile-meta rounded-2xl border bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
            <Link to="/games" className="inline-flex items-center text-slate-500">
              <ArrowLeft className="mr-1 h-4 w-4" /> {t("p2.run.exit")}
            </Link>
            <span>{index + 1}/{totalQuestions}</span>
            <span className="text-emerald-600">{t("p2.run.correctLabel")} {correctCount}</span>
            <span className="text-red-600">{t("p2.run.wrongLabel")} {wrongCount}</span>
            <span className="text-blue-700">{score}{t("p2.game.scoreUnit")}</span>
            <span className="text-slate-500">{elapsedSeconds}{t("p2.common.unitSeconds")}</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200">
            <div className="h-full bg-blue-600" style={{ width: `${((index + 1) / totalQuestions) * 100}%` }} />
          </div>
        </div>

        <div className="game-mobile-problem mt-5 rounded-2xl border bg-white p-5 shadow-sm">
          <div className={`rounded-xl px-4 py-3 text-center font-bold ${
            current.question_mode === "find_correct"
              ? "bg-emerald-50 text-emerald-700"
              : "bg-red-50 text-red-700"
          }`} data-tutorial="ws-instruction">
            {current.instruction}
          </div>

          <div className="mt-4 space-y-3" data-tutorial="ws-options">
            {options.map((option, optionIndex) => {
              const active = selected === option;
              const correct = feedback?.correctAnswer === option;
              return (
                <button
                  key={`${current.question_code}-${optionIndex}`}
                  type="button"
                  disabled={!!feedback || judging}
                  onClick={() => choose(option)}
                  className={`w-full rounded-xl border-2 p-4 text-left text-sm leading-relaxed transition ${
                    feedback
                      ? correct
                        ? "border-emerald-400 bg-emerald-50"
                        : active
                          ? "border-red-400 bg-red-50"
                          : "border-slate-200 bg-white"
                      : "border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50"
                  }`}
                >
                  <span className="mr-2 font-bold text-slate-500">{optionIndex + 1}.</span>
                  {option}
                </button>
              );
            })}
          </div>

          {feedback && (
            <div className={`mt-4 rounded-xl p-4 ${feedback.isCorrect ? "bg-emerald-50" : "bg-red-50"}`}>
              <div className="flex items-center gap-2 font-bold">
                {feedback.isCorrect ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : <XCircle className="h-5 w-5 text-red-600" />}
                {feedback.isCorrect ? t("p2.run.correctExclaim") : t("p2.run.wrongExclaim")}
              </div>
              {feedback.correctedSentence && <p className="mt-2 text-sm"><b>{t("p2.run.wsCorrectSentenceLabel")}</b> {feedback.correctedSentence}</p>}
              {feedback.translation && <p className="mt-1 text-sm"><b>{t("p2.run.wsMeaningLabel")}</b> {feedback.translation}</p>}
              {feedback.pronunciation && <p className="mt-1 text-sm"><b>{t("p2.run.wsPronunciationLabel")}</b> {feedback.pronunciation}</p>}
              {feedback.explanation && <p className="mt-1 text-sm"><b>{t("p2.run.wsExplanationLabel")}</b> {feedback.explanation}</p>}
            </div>
          )}
          {feedback && (
            <NextQuestionButton
              isLast={isLastQuestion(index, totalQuestions)}
              onClick={handleNextQuestion}
            />
          )}
        </div>
        {index > 0 && records.length > 0 && phase === "playing" && !feedback && (
          <button type="button" onClick={() => setShowPrevReview(true)} className="mx-auto mt-3 flex items-center gap-1 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 shadow-sm hover:bg-slate-50">
            <ArrowLeft className="h-3.5 w-3.5" /> 이전 문제 보기
          </button>
        )}
        {!isRelay && <GameBottomActionBar quitTo="/games" listTo="/games" />}
        <PreviousQuestionReview open={showPrevReview} records={records} currentIndex={index} onClose={() => setShowPrevReview(false)} />
      </div>
    </GameStageShell>
  );
}