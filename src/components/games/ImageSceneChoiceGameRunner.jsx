import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import GameBottomActionBar from "@/components/games/GameBottomActionBar";
import { Image as UIImage } from "@/components/ui/image";
import { Button } from "@/components/ui/button";
import { useGameResultSave } from "@/hooks/useGameResultSave";
import { createAnswerRecord } from "@/lib/gameEngine";
import { useSpeechPlayer } from "@/hooks/useSpeechPlayer";
import { useMobileGameViewport } from "@/hooks/useMobileGameViewport";
import PreviousQuestionReview from "@/components/games/PreviousQuestionReview";
import { preloadImage, runOnIdle } from "@/lib/imagePreload";
import NextQuestionButton from "@/components/games/NextQuestionButton";
import { base44 } from "@/api/base44Client";
import { useI18n } from "@/i18n/I18nContext";
import { ArrowLeft, Check, X, AlertCircle, Maximize2, Volume2 } from "lucide-react";
import GameStageShell from "@/components/games/GameStageShell";
import { WrongNotebookRecorder } from "@/components/games/WrongAnswerNotebook";

const TOTAL_GAME_TIME_SECONDS = 120;
const FEEDBACK_MS = 900;
const OPTION_POSITION_IDS = ["opt_a", "opt_b", "opt_c", "opt_d"];

function generateId(prefix) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

// 공식 계약 PublicPayload.options?: string[] 형태의 공개 fixture 를 받아
// 위치 기반 비밀 없는 ID(opt_a..opt_d)를 부여한다. 정답 정보는 포함하지 않는다.
function normalizeChoiceQuestion(raw) {
  if (!raw || typeof raw !== "object") return null;
  const code = String(raw.question_code || "");
  const imageUrl = String(raw.image_url || "").trim();
  const isAudio = String(raw.choice_variant || raw.mode || "") === "audio";
  const options = Array.isArray(raw.options)
    ? raw.options.map((o) => (typeof o === "string" ? o : String(o?.text || o?.speech_text || "")))
    : [];
  const validOptions = options.filter((o) => o && o.trim().length > 0);
  if (!code || !imageUrl || validOptions.length !== 4) return null;
  return {
    question_code: code,
    image_url: imageUrl,
    isAudio,
    time_limit: Number(raw.time_limit) || TOTAL_GAME_TIME_SECONDS,
    options: validOptions.map((text, i) => ({ id: OPTION_POSITION_IDS[i], text })),
  };
}

export default function ImageSceneChoiceGameRunner({ config, onRequestRetry }) {
  const { t } = useI18n();
  const level = config?.level === "advanced" ? "advanced" : "intermediate";
  const backTo = config?.backTo || "/games/image-word-typing";
  const rawQuestions = Array.isArray(config?.questions) ? config.questions : [];
  const questions = useMemo(() => rawQuestions.map(normalizeChoiceQuestion).filter(Boolean), [rawQuestions]);
  const totalQuestions = questions.length;
  const isAudio = level === "advanced";
  const { isAuthenticated, saveState, saveResult } = useGameResultSave();
  const { speak } = useSpeechPlayer();

  const [phase, setPhase] = useState("playing");
  const [imageZoomOpen, setImageZoomOpen] = useState(false);
  const [qIndex, setQIndex] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const [locked, setLocked] = useState(false);
  const [records, setRecords] = useState([]);
  const [now, setNow] = useState(Date.now());
  const [finalSummary, setFinalSummary] = useState(null);
  const [judging, setJudging] = useState(false);
  const [showPrevReview, setShowPrevReview] = useState(false);

  const startedAtRef = useRef(Date.now());
  const qStartRef = useRef(Date.now());
  const recordsRef = useRef([]);
  const qIndexRef = useRef(0);
  const gameOverRef = useRef(false);
  const savedRef = useRef(false);
  const feedbackTimerRef = useRef(null);
  const advancingRef = useRef(false);
  const feedbackStartedAtRef = useRef(null);
  const autoNextTimerRef = useRef(null);
  const clientSessionIdRef = useRef(generateId("gs"));
  const clientLearningSessionIdRef = useRef(generateId("ls"));

  useEffect(() => { recordsRef.current = records; }, [records]);
  useEffect(() => { qIndexRef.current = qIndex; }, [qIndex]);

  // 이미지 게임 전용 슬라이딩 background preload (표시 이미지와 분리)
  // - 현재 이미지가 먼저 브라우저에 요청될 시간을 준 뒤(1300ms) next+1 preload
  // - 그 다음 idle 상태에서 next+2 preload (최대 2장, 10장 전체 동시 다운로드 금지)
  // - 표시 UIImage의 ref/onLoad/imageLoaded에 의존하지 않음 (게임 로직/점수/타이머/DB 미변경)
  useEffect(() => {
    const next1 = questions[qIndex + 1]?.image_url;
    const next2 = questions[qIndex + 2]?.image_url;
    const t = setTimeout(() => {
      if (next1) preloadImage(next1, { priority: "low" });
      if (next2) runOnIdle(() => preloadImage(next2, { priority: "low" }));
    }, 1300);
    return () => clearTimeout(t);
  }, [qIndex, questions]);

  const globalTimeLeft = Math.max(0, TOTAL_GAME_TIME_SECONDS - Math.floor((now - startedAtRef.current) / 1000));
  const currentQuestion = questions[qIndex] ?? null;

  const callJudge = useCallback(async (selectedId) => {
    if (!currentQuestion?.question_code) return { is_correct: false, correct_text: "" };
    try {
      const res = await base44.functions.invoke("judgeImageChoiceAnswer", {
        question_code: currentQuestion.question_code,
        selected_option_id: selectedId,
      });
      const data = res?.data ?? res;
      if (data && data.ok) {
        return {
          is_correct: !!data.is_correct,
          correct_text: String(data.correct_text || ""),
        };
      }
      return { is_correct: false, correct_text: "" };
    } catch {
      return { is_correct: false, correct_text: "" };
    }
  }, [currentQuestion]);

  const finishGame = useCallback((byTimeout = false) => {
    if (gameOverRef.current) return;
    gameOverRef.current = true;
    if (feedbackTimerRef.current) { clearTimeout(feedbackTimerRef.current); feedbackTimerRef.current = null; }
    const filled = [...recordsRef.current];
    const existing = new Set(filled.map((r) => Number(r.questionIndex)));
    for (let i = 0; i < totalQuestions; i++) {
      if (existing.has(i)) continue;
      filled.push(createAnswerRecord({
        questionIndex: i,
        prompt: `객관식 ${i + 1}/${totalQuestions}`,
        userAnswer: "",
        correctAnswer: "",
        isCorrect: false,
        points: 0,
        maxPoints: 10,
        timeSpentSeconds: 0,
        answeredAt: new Date().toISOString(),
        answerStatus: byTimeout ? "timeout" : "answered",
        errorType: byTimeout ? "timeout" : "other",
        explanation: byTimeout ? "시간 초과 전 미도달 문제입니다." : "선택하지 않은 문제입니다.",
        languageType: "korean",
        gameType: "image_word_typing",
        level,
        questionCode: questions[i]?.question_code,
      }));
    }
    filled.sort((a, b) => Number(a.questionIndex || 0) - Number(b.questionIndex || 0));
    recordsRef.current = filled;
    setRecords(filled);

    const solved = filled.filter((r) => r.isCorrect).length;
    const wrong = Math.max(0, totalQuestions - solved);
    const elapsed = Math.min(TOTAL_GAME_TIME_SECONDS, Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000)));
    const score = solved * 10;
    const summary = { solved, wrong, elapsed, score, byTimeout };
    setFinalSummary(summary);

    const gameData = {
      gameType: "image_word_typing",
      difficulty: level,
      totalQuestions,
      score,
      correctCount: solved,
      wrongCount: wrong,
      completionStatus: byTimeout ? "timeout" : "completed",
      startedAt: new Date(startedAtRef.current).toISOString(),
      endedAt: new Date().toISOString(),
      clientSessionId: clientSessionIdRef.current,
      clientLearningSessionId: clientLearningSessionIdRef.current,
      answerRecords: filled,
      choice_mode: true,
    };
    if (isAuthenticated && !savedRef.current) {
      savedRef.current = true;
      saveResult(gameData);
    }
    setPhase("result");
  }, [isAuthenticated, level, questions, saveResult, totalQuestions]);

  const handleSelect = useCallback(async (optionId) => {
    if (locked || judging || gameOverRef.current || !currentQuestion) return;
    setLocked(true);
    setJudging(true);
    const timeSpent = Math.max(0, Math.round((Date.now() - qStartRef.current) / 1000));
    const result = await callJudge(optionId);
    setJudging(false);

    const record = createAnswerRecord({
      questionIndex: qIndex,
      prompt: `객관식 ${qIndex + 1}/${totalQuestions}`,
      userAnswer: optionId,
      correctAnswer: result.correct_text,
      isCorrect: result.is_correct,
      points: result.is_correct ? 10 : 0,
      maxPoints: 10,
      timeSpentSeconds: timeSpent,
      answeredAt: new Date().toISOString(),
      answerStatus: "answered",
      errorType: result.is_correct ? "none" : "wrong_choice",
      explanation: result.is_correct ? "정답입니다." : `정답은 "${result.correct_text}" 입니다.`,
      languageType: "korean",
      gameType: "image_word_typing",
      level,
      questionCode: currentQuestion.question_code,
    });
    // 오답복습에서 원래 게임 형태(이미지+4선택지+option별 듣기)를 복원하기 위한 공개 데이터.
    // 정답 비밀 정보는 correctAnswer(서버 판정 후 반환)에만 저장되며 풀이 전 노출 없음.
    record.image_url = currentQuestion.image_url;
    record.options = currentQuestion.options.map((o) => o.text);
    record.choice_variant = isAudio ? "audio" : "text";
    record.selected_option_id = optionId;
    recordsRef.current = [...recordsRef.current, record];
    setRecords(recordsRef.current);
    setFeedback({ type: result.is_correct ? "correct" : "wrong", correctText: result.correct_text });

    feedbackStartedAtRef.current = Date.now();
    // 피드백 표시 중에는 전체 제한시간(120s) 타이머를 일시정지한다. 학생이 "다음 문제" 클릭 시 handleNextQuestion에서 재개.
  }, [callJudge, currentQuestion, finishGame, judging, level, locked, qIndex, totalQuestions]);

  useEffect(() => {
    if (phase !== "playing" || feedback) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [phase, feedback]);

  useEffect(() => {
    if (phase !== "playing" || feedback || globalTimeLeft > 0 || gameOverRef.current) return;
    finishGame(true);
  }, [finishGame, globalTimeLeft, phase, feedback]);

  useEffect(() => () => {
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    if (autoNextTimerRef.current) clearTimeout(autoNextTimerRef.current);
  }, []);

  const handleNextQuestion = () => {
    if (advancingRef.current) return;
    // 수동 Enter/"다음 문제" 클릭 시 예약된 autoNext timer 를 먼저 clear(중복 advance 방지).
    if (autoNextTimerRef.current) { clearTimeout(autoNextTimerRef.current); autoNextTimerRef.current = null; }
    advancingRef.current = true;
    // 피드백 대기 시간만큼 전체 타이머 시작점을 뒤로 밀어 제한시간을 유지한다.
    if (feedbackStartedAtRef.current) {
      const paused = Date.now() - feedbackStartedAtRef.current;
      if (paused > 0) startedAtRef.current += paused;
      feedbackStartedAtRef.current = null;
    }
    setNow(Date.now());
    if (qIndex + 1 >= totalQuestions) {
      finishGame(false);
    } else {
      setQIndex((i) => i + 1);
      qStartRef.current = Date.now();
      setFeedback(null);
      setLocked(false);
      advancingRef.current = false;
    }
  };

  // Enter-to-next: 답변 확정(피드백 표시) 후 Enter 로 "다음 문제" 버튼(handleNextQuestion)과 동일하게 이동.
  // - 미답변 / 확대 모달 열림 / 게임 종료 시 무시
  // - 포커스된 버튼·입력창이 Enter 를 직접 처리할 때는 중복 동작 방지(advance 는 advancingRef 가 1회 보장)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== "Enter") return;
      if (e.repeat || e.isComposing) return;
      if (imageZoomOpen || phase !== "playing" || !feedback) return;
      const target = e.target;
      const tag = String((target && target.tagName) || "").toUpperCase();
      const isAnswerOption =
        tag === "BUTTON" && !!target && !!target.dataset && target.dataset.imageAnswerOption === "true";
      if (isAnswerOption) {
        // 정답 선택지 버튼에 focus 가 남아 있을 때 Enter → "다음 문제" 버튼(handleNextQuestion) 과 동일 이동.
        // 네이티브 button Enter click 은 차단하고 global handler 로 정확히 1회 처리.
        e.preventDefault();
        e.stopPropagation();
        handleNextQuestion();
        return;
      }
      // "다음 문제" 버튼 등 다른 BUTTON/입력창은 네이티브 Enter 처리에 맡김(중복 advance 방지)
      if (tag === "BUTTON" || tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      e.preventDefault();
      handleNextQuestion();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [imageZoomOpen, phase, feedback, handleNextQuestion]);

  const handleRetry = () => {
    if (autoNextTimerRef.current) { clearTimeout(autoNextTimerRef.current); autoNextTimerRef.current = null; }
    gameOverRef.current = false;
    savedRef.current = false;
    recordsRef.current = [];
    advancingRef.current = false;
    feedbackStartedAtRef.current = null;
    startedAtRef.current = Date.now();
    qStartRef.current = Date.now();
    clientSessionIdRef.current = generateId("gs");
    clientLearningSessionIdRef.current = generateId("ls");
    setPhase("playing");
    setQIndex(0);
    setFeedback(null);
    setLocked(false);
    setRecords([]);
    setNow(Date.now());
    setFinalSummary(null);
  };

  const { keyboardOpen } = useMobileGameViewport();

  if (totalQuestions === 0) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <AlertCircle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-4 text-xl font-bold text-slate-800">V6 파일럿 문제 준비 중</h1>
          <p className="mt-3 break-keep text-sm text-slate-600">현재 선택한 난이도의 파일럿 문제가 없습니다.</p>
          <Link to={backTo} className="mt-6 inline-block">
            <Button variant="outline" className="rounded-xl">{t("p2.wrapper.toGameList")}</Button>
          </Link>
        </div>
      </div>
    );
  }

  if (phase === "result" && finalSummary) {
    return (
      <div className="notranslate game-viewport-shell bg-slate-50" translate="no">
        <WrongNotebookRecorder records={records} gameType="image_word_typing" />
        <div className="game-viewport-inner mx-auto w-full max-w-2xl">
          <div className="rounded-2xl border-2 border-slate-200 bg-white p-6">
            <h1 className="text-xl font-bold text-slate-800">{finalSummary.byTimeout ? "V6 객관식 결과 (시간 초과)" : "V6 객관식 결과"}</h1>
            <div className="mt-4 grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl bg-emerald-50 p-3">
                <p className="text-xs text-emerald-600">정답</p>
                <p className="text-2xl font-bold text-emerald-700">{finalSummary.solved}</p>
              </div>
              <div className="rounded-xl bg-red-50 p-3">
                <p className="text-xs text-red-600">오답</p>
                <p className="text-2xl font-bold text-red-700">{finalSummary.wrong}</p>
              </div>
              <div className="rounded-xl bg-blue-50 p-3">
                <p className="text-xs text-blue-600">점수</p>
                <p className="text-2xl font-bold text-blue-700">{finalSummary.score}</p>
              </div>
            </div>
            <p className="mt-3 text-center text-xs text-slate-500">소요 시간 {finalSummary.elapsed}초 · {saveState === "saving" ? "저장 중…" : saveState === "saved" ? "저장 완료" : saveState === "error" ? "저장 실패" : ""}</p>
            <div className="mt-5 space-y-2">
              {records.map((r, i) => (
                <div key={i} className={`rounded-xl border p-3 text-sm ${r.isCorrect ? "border-emerald-200 bg-emerald-50" : "border-red-200 bg-red-50"}`}>
                  <div className="flex items-center gap-2 font-bold">
                    {r.isCorrect ? <Check className="h-4 w-4 text-emerald-600" /> : <X className="h-4 w-4 text-red-600" />}
                    <span>문제 {i + 1}</span>
                  </div>
                  <p className="mt-1 text-slate-600">{r.explanation}</p>
                </div>
              ))}
            </div>
            <div className="mt-6 flex gap-2">
              <Button variant="outline" className="rounded-xl" onClick={onRequestRetry || handleRetry}>다시 하기</Button>
              <Link to={backTo} className="flex-1">
                <Button variant="outline" className="w-full rounded-xl">{t("p2.wrapper.toGameList")}</Button>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const progressPercent = totalQuestions > 0 ? Math.min(100, (qIndex / totalQuestions) * 100) : 0;

  return (
    <GameStageShell
      variant="frame"
      gameCode="image_word_typing"
      gameName={t("game.catalog.image_word_typing.name")}
      levelLabel={t(`game.${level}`)}
      backTo="/games/image-word-typing"
    >
    <div
      className="notranslate game-viewport-shell bg-slate-50"
      translate="no"
      data-keyboard-open={keyboardOpen ? "true" : "false"}
    >
      <div className="game-viewport-inner mx-auto w-full max-w-2xl">
        <div className="game-compact-header flex items-center justify-between gap-2">
          <Link to={backTo} className="inline-flex shrink-0 items-center text-sm text-slate-500 hover:text-slate-700">
            <ArrowLeft className="mr-1 h-4 w-4" />
            {t("p2.run.exit")}
          </Link>
          <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1 text-xs sm:text-sm">
            <span className="rounded-full bg-violet-100 px-2.5 py-0.5 font-bold text-violet-700">{level === "advanced" ? t("p2.game.lvAdvanced") : t("p2.game.lvIntermediate")}</span>
            <span className="font-medium text-slate-600">문제 {qIndex + 1}/{totalQuestions}</span>
            <span className="font-medium text-amber-600">{String(Math.floor(globalTimeLeft / 60)).padStart(2, "0")}:{String(globalTimeLeft % 60).padStart(2, "0")}</span>
            <span className="font-bold text-blue-700">{finalSummary ? finalSummary.score : recordsRef.current.filter((r) => r.isCorrect).length * 10}{t("p2.game.scoreUnit")}</span>
          </div>
        </div>

        <div className="game-progress mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
          <div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: `${progressPercent}%` }} />
        </div>

        <div className="game-problem-frame mt-3 rounded-2xl border-2 border-slate-200 bg-white">
          <div className="game-image-stage relative">
            <UIImage
              src={currentQuestion?.image_url}
              alt="장면 이미지"
              className="game-image-object mx-auto w-full max-w-md rounded-xl object-contain"
              fittingType="fit"
            />
            <button type="button" onClick={() => setImageZoomOpen(true)} className="absolute right-2 top-2 inline-flex items-center rounded-full bg-slate-900/70 px-3 py-1.5 text-xs font-bold text-white">
              <Maximize2 className="mr-1 h-3.5 w-3.5" /> {t("p2.run.iwZoomView")}
            </button>
          </div>

          <div className="game-instruction mt-2 rounded-lg bg-violet-50 px-3 py-2 text-xs text-violet-700">
            {isAudio ? "🔊 각 문항의 듣기 버튼을 눌러 음성을 들은 뒤, 그림과 가장 잘 어울리는 문항의 선택 버튼을 누르세요. (여러 번 듣기 가능)" : "그림과 가장 잘 어울리는 문장을 하나 선택하세요."}
          </div>

          <div className="mt-3 space-y-2">
            {currentQuestion?.options.map((opt, i) => (
              <div
                key={opt.id}
                className={`flex items-center gap-2 rounded-xl border-2 p-2 transition-colors ${
                  feedback ? "border-slate-200 bg-white" : "border-slate-200 bg-white"
                }`}
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-bold text-slate-600">{i + 1}</span>
                {isAudio ? (
                  <>
                    <button
                      type="button"
                      data-image-answer-option="true"
                      onClick={() => speak(opt.text, "ko-KR")}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-200"
                      aria-label={`문항 ${i + 1} 듣기`}
                    >
                      <Volume2 className="h-4 w-4" /> 듣기
                    </button>
                    <button
                      type="button"
                      data-image-answer-option="true"
                      onClick={() => handleSelect(opt.id)}
                      disabled={locked || judging}
                      className="flex-1 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      선택
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    data-image-answer-option="true"
                    onClick={() => handleSelect(opt.id)}
                    disabled={locked || judging}
                    className="flex-1 text-left text-sm font-medium text-slate-800 disabled:opacity-50"
                  >
                    {opt.text}
                  </button>
                )}
              </div>
            ))}
          </div>

          {feedback && (
            <div className={`game-feedback mt-3 flex items-start gap-2 rounded-xl px-3 py-2 text-sm font-bold ${feedback.type === "correct" ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>
              {feedback.type === "correct" ? <Check className="mt-0.5 h-4 w-4 shrink-0" /> : <X className="mt-0.5 h-4 w-4 shrink-0" />}
              <span className="break-keep">{feedback.type === "correct" ? "정답입니다!" : `오답입니다. 정답은 "${feedback.correctText}" 입니다.`}</span>
            </div>
          )}
          {feedback && (
            <NextQuestionButton
              isLast={qIndex + 1 >= totalQuestions}
              onClick={handleNextQuestion}
            />
          )}
        </div>
        {qIndex > 0 && records.length > 0 && phase === "playing" && !feedback && (
          <button type="button" onClick={() => setShowPrevReview(true)} className="mx-auto mt-3 flex items-center gap-1 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 shadow-sm hover:bg-slate-50">
            <ArrowLeft className="h-3.5 w-3.5" /> 이전 문제 보기
          </button>
        )}
        <GameBottomActionBar quitTo={backTo} listTo="/games" />
        <PreviousQuestionReview open={showPrevReview} records={records} currentIndex={qIndex} onClose={() => setShowPrevReview(false)} />
      </div>
      {imageZoomOpen ? (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/90 p-3" role="dialog" aria-modal="true">
          <button type="button" onClick={() => setImageZoomOpen(false)} className="absolute right-4 top-4 rounded-full bg-white/15 p-3 text-white"><X className="h-6 w-6" /></button>
          <img src={currentQuestion?.image_url} alt="확대 보기" className="max-h-[88dvh] max-w-[96vw] rounded-2xl object-contain" />
        </div>
      ) : null}
    </div>
    </GameStageShell>
  );
}