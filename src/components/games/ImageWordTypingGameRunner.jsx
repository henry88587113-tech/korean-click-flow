import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import GameBottomActionBar from "@/components/games/GameBottomActionBar";
import { ArrowLeft, Check, X, AlertCircle, Maximize2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Image as UIImage } from "@/components/ui/image";
import { useGameResultSave } from "@/hooks/useGameResultSave";
import { normalizeImageWordTypingQuestion, resolveImageWordTarget } from "@/lib/imageWordTypingUtils";
import FillBlankResultScreen from "@/components/games/FillBlankResultScreen";
import { useMobileGameViewport } from "@/hooks/useMobileGameViewport";
import { scheduleInputFocus } from "@/lib/gameInputFocus";
import { useI18n } from "@/i18n/I18nContext";
import PreviousImageReview from "@/components/games/PreviousImageReview";
import { preloadImage, runOnIdle } from "@/lib/imagePreload";
import { generateChoseongHint } from "@/lib/koreanHint";
import GameStageShell from "@/components/games/GameStageShell";
import { useGameTutorial, usePauseShift } from "@/hooks/useGameTutorial";

// Image Word Typing V2 — Beginner 규칙
// - 최대 10장 이미지, 이미지 1장 = 1개 큰 문제
// - 그림에 보이는 단어를 자유롭게 하나씩 입력
// - 서로 다른 정답 concept 1개 = 1점, 이미지당 최대 10점
// - 동일 concept(동의어/alias) 중복 → 추가 점수 없음, 오답 수 증가 없음
// - 오답 3회 → 현재 이미지 종료 → 다음 이미지 자동 이동 (전체 게임 종료 아님)
// - target_word_count(현재 V5=4) concept 달성(PERFECT) → 다음 이미지 자동 이동
// - 전체 최대 100점, 이미지 1장 = GameAnswer 1건
const MAX_IMAGES = 10;
const MAX_POINTS_PER_IMAGE = 10;
const MAX_WRONG_PER_IMAGE = 3;
// AUTO NEXT V1: 정답·오답 무관 feedback 800ms 후 다음 단계(다음 단어/다음 이미지) 자동 진행.
const FEEDBACK_MS = 800;

function generateId(prefix) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function formatScore(value) {
  return String(Math.round(Number(value) || 0));
}

function normalizeList(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.map((v) => String(v ?? "").trim()).filter(Boolean);
}

// 점수 호환성: target_word_count 기준으로 이미지당 최대 10점 정규화.
// 4단어 문제: 1개=2.5점, 4개=10점(PERFECT). 10단어 문제: 1개=1점, 10개=10점(PERFECT).
function getTargetCount(question) {
  if (!question) return MAX_POINTS_PER_IMAGE;
  const tc = Number(question.target_word_count) || 0;
  if (tc > 0) return Math.min(MAX_POINTS_PER_IMAGE, tc);
  const words = Array.isArray(question.words) ? question.words : [];
  return Math.min(MAX_POINTS_PER_IMAGE, words.length) || MAX_POINTS_PER_IMAGE;
}

function computeImagePoints(uniqueCount, targetCount) {
  if (targetCount <= 0) return 0;
  return Math.min(MAX_POINTS_PER_IMAGE, (uniqueCount * MAX_POINTS_PER_IMAGE) / targetCount);
}

export default function ImageWordTypingGameRunner({ config }) {
  const { t } = useI18n();
  const level = config?.level ?? "beginner";
  const backTo = config?.backTo || "/games/image-word-typing";
  const rawQuestions = Array.isArray(config?.questions) ? config.questions.slice(0, MAX_IMAGES) : [];
  const questions = useMemo(
    () => rawQuestions.map(normalizeImageWordTypingQuestion).filter(Boolean),
    [rawQuestions]
  );
  const imageCount = questions.length;
  const { isAuthenticated, saveState, saveResult } = useGameResultSave();

  const [phase, setPhase] = useState("playing");
  const [imageZoomOpen, setImageZoomOpen] = useState(false);
  const [imageIndex, setImageIndex] = useState(0);
  const [foundWords, setFoundWords] = useState([]);
  const [wrongAttempts, setWrongAttempts] = useState(0);
  const [inputText, setInputText] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [locked, setLocked] = useState(false);
  const [records, setRecords] = useState([]);
  const [finalSummary, setFinalSummary] = useState(null);
  const [showPrevImage, setShowPrevImage] = useState(false);
  const [hintOpen, setHintOpen] = useState(true);
  const [imageLoading, setImageLoading] = useState(true);

  const startedAtRef = useRef(Date.now());
  // 🎮 인터랙티브 튜토리얼 — 처음 1번 자동 표시 · [?] 다시보기
  const tutorial = useGameTutorial("image_word_typing", { ready: phase === "playing" });
  // 🎮 튜토리얼이 열린 시간은 경과시간(결과의 푼 시간)에서 뺀다
  usePauseShift(tutorial.open, startedAtRef);
  const questionStartedAtRef = useRef(Date.now());
  const recordsRef = useRef([]);
  const foundWordsRef = useRef([]);
  const wrongAttemptsRef = useRef(0);
  const imageIndexRef = useRef(0);
  const gameOverRef = useRef(false);
  const savedRef = useRef(false);
  const feedbackTimerRef = useRef(null);
  const inputRef = useRef(null);
  const enterAdvanceGuardRef = useRef(false);
  const clientSessionIdRef = useRef(generateId("gs"));
  const clientLearningSessionIdRef = useRef(generateId("ls"));

  useEffect(() => { recordsRef.current = records; }, [records]);
  useEffect(() => { foundWordsRef.current = foundWords; }, [foundWords]);
  useEffect(() => { wrongAttemptsRef.current = wrongAttempts; }, [wrongAttempts]);
  useEffect(() => { imageIndexRef.current = imageIndex; }, [imageIndex]);
  // 이미지별 실제 소요 시간 측정 — 랭킹 총 플레이 시간(active_duration_seconds) 합산용
  useEffect(() => { questionStartedAtRef.current = Date.now(); }, [imageIndex]);

  // 이미지 게임 전용 슬라이딩 background preload (표시 이미지와 분리)
  // - 현재 이미지가 먼저 브라우저에 요청될 시간을 준 뒤(1300ms) next+1 preload
  // - 그 다음 idle 상태에서 next+2 preload (최대 2장, 10장 전체 동시 다운로드 금지)
  // - 표시 UIImage의 ref/onLoad/imageLoaded에 의존하지 않음 (게임 로직/점수/타이머/DB 미변경)
  useEffect(() => {
    const next1 = questions[imageIndex + 1]?.image_url;
    const next2 = questions[imageIndex + 2]?.image_url;
    const t = setTimeout(() => {
      if (next1) preloadImage(next1, { priority: "low" });
      if (next2) runOnIdle(() => preloadImage(next2, { priority: "low" }));
    }, 1300);
    return () => clearTimeout(t);
  }, [imageIndex, questions]);

  const currentQuestion = questions[imageIndex] || null;
  const currentWords = useMemo(() => normalizeList(currentQuestion?.words), [currentQuestion]);
  const currentAliases = currentQuestion?.aliases || {};
  const wordMeanings = currentQuestion?.word_meanings || {};

  // 첫 장은 화면에 들어오자마자 바로 받아 온다 — 예전에는 1.3초 뒤에야 요청해
  // '이미지 기다리는 8초'처럼 보였다(뮤즈 검수 FAIL).
  useEffect(() => {
    const first = questions[0]?.image_url;
    if (first) preloadImage(first, { priority: "high" });
  }, [questions]);
  useEffect(() => { setImageLoading(true); }, [imageIndex]);
  const targetCountForCurrent = getTargetCount(currentQuestion);
  const maxFindForImage = targetCountForCurrent;
  const foundCount = foundWords.length;
  const imageScore = computeImagePoints(foundCount, targetCountForCurrent);
  const totalScoreSoFar = useMemo(
    () => records.reduce((acc, r) => acc + (Number(r.points) || 0), 0) + imageScore,
    [records, imageScore]
  );

  const createImageRecord = useCallback(
    (idx, found, timedOut = false) => {
      const q = questions[idx];
      if (!q) return null;
      const foundList = Array.from(found);
      const targetCount = getTargetCount(q);
      const points = computeImagePoints(foundList.length, targetCount);
      const isCorrect = foundList.length >= targetCount;
      return {
        questionIndex: idx,
        prompt: t("p2.run.iwImageFmt", { n: idx + 1, total: imageCount }),
        userAnswer: foundList.join(" / "),
        correctAnswer: foundList.join(" / "),
        isCorrect,
        points,
        maxPoints: MAX_POINTS_PER_IMAGE,
        timeSpentSeconds:
          idx === imageIndexRef.current
            ? Math.max(0, Math.round((Date.now() - questionStartedAtRef.current) / 1000))
            : 0,
        answeredAt: new Date().toISOString(),
        answerStatus: timedOut ? "timeout" : "answered",
        errorType: isCorrect ? "none" : timedOut ? "timeout" : "wrong_answer",
        errorDetail: isCorrect ? t("p2.run.iwRecordCorrect") : timedOut ? t("p2.run.iwRecordTimeout") : t("p2.run.iwRecordWrong"),
        explanation: isCorrect
          ? `${foundList.length}개 단어 발견`
          : timedOut
          ? t("p2.run.iwRecordTimeoutExp")
          : t("p2.run.iwRecordWrongExp"),
        languageType: "korean",
        gameType: "image_word_typing",
        level,
        questionCode: q.question_code,
        sourceBatchCode: q.source_batch_code,
        image_url: q.image_url,
        commonImageKey: q.commonImageKey,
        targetWordCount: targetCount,
        targetWords: Array.isArray(q.words) ? [...q.words] : [],
        questionAliases: q.aliases && typeof q.aliases === "object" ? { ...q.aliases } : {},
        foundWords: foundList,
        missingWords: [],
      };
    },
    [imageCount, level, questions, t]
  );

  const finishGame = useCallback(
    ({ byTimeout = false } = {}) => {
      if (gameOverRef.current) return;
      gameOverRef.current = true;
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = null;
      }

      const existingIndexes = new Set(recordsRef.current.map((r) => Number(r.questionIndex)));
      const filled = [...recordsRef.current];
      for (let i = 0; i < imageCount; i++) {
        if (existingIndexes.has(i)) continue;
        const found = i === imageIndexRef.current ? foundWordsRef.current : [];
        filled.push(createImageRecord(i, found, byTimeout && i === imageIndexRef.current));
      }
      filled.sort((a, b) => Number(a.questionIndex) - Number(b.questionIndex));
      recordsRef.current = filled;
      setRecords(filled);

      const solved = filled.filter((r) => r.isCorrect).length;
      const wrong = Math.max(0, imageCount - solved);
      const score = Math.min(100, filled.reduce((acc, r) => acc + (Number(r.points) || 0), 0));
      const elapsed = Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000));
      const summary = { solved, wrong, elapsed, score, byTimeout };
      setFinalSummary(summary);

      const gameData = {
        gameType: "image_word_typing",
        difficulty: level,
        totalQuestions: imageCount,
        score,
        correctCount: solved,
        wrongCount: wrong,
        completionStatus: byTimeout ? "timeout" : "completed",
        startedAt: new Date(startedAtRef.current).toISOString(),
        endedAt: new Date().toISOString(),
        clientSessionId: clientSessionIdRef.current,
        clientLearningSessionId: clientLearningSessionIdRef.current,
        answerRecords: filled,
      };

      if (isAuthenticated && !savedRef.current) {
        savedRef.current = true;
        saveResult(gameData);
      }
      setPhase("result");
    },
    [createImageRecord, imageCount, isAuthenticated, level, saveResult]
  );

  const advanceToNextImage = useCallback(() => {
    if (imageIndexRef.current + 1 >= imageCount) {
      finishGame({ byTimeout: false });
      return;
    }
    const next = imageIndexRef.current + 1;
    imageIndexRef.current = next;
    setImageIndex(next);
    setFoundWords([]);
    setWrongAttempts(0);
    setInputText("");
    setFeedback(null);
    setLocked(false);
    foundWordsRef.current = [];
    wrongAttemptsRef.current = 0;
  }, [finishGame, imageCount]);

  const completeCurrentImage = useCallback(
    (found) => {
      const record = createImageRecord(imageIndexRef.current, found, false);
      if (record) {
        const combined = [...recordsRef.current, record].sort(
          (a, b) => Number(a.questionIndex) - Number(b.questionIndex)
        );
        recordsRef.current = combined;
        setRecords(combined);
      }
      advanceToNextImage();
    },
    [advanceToNextImage, createImageRecord]
  );

  const applyJudgeResult = useCallback(
    (res) => {
      if (res.result === "correct" && res.target) {
        const nextFound = [...foundWordsRef.current, res.target];
        foundWordsRef.current = nextFound;
        setFoundWords(nextFound);
        setInputText("");
        const reachedMax = nextFound.length >= getTargetCount(currentQuestion);
        setFeedback({ type: "correct", text: t("p2.run.correctExclaim") });
        feedbackTimerRef.current = setTimeout(() => {
          feedbackTimerRef.current = null;
          if (gameOverRef.current) return;
          if (reachedMax) {
            completeCurrentImage(nextFound);
          } else {
            setFeedback(null);
            setLocked(false);
            scheduleInputFocus(inputRef);
          }
        }, FEEDBACK_MS);
      } else if (res.result === "duplicate") {
        setInputText("");
        setFeedback({ type: "duplicate", text: t("p2.run.iwAlreadySolved") });
        feedbackTimerRef.current = setTimeout(() => {
          feedbackTimerRef.current = null;
          if (gameOverRef.current) return;
          setFeedback(null);
          setLocked(false);
          scheduleInputFocus(inputRef);
        }, FEEDBACK_MS);
      } else {
        setInputText("");
        const nextWrong = wrongAttemptsRef.current + 1;
        wrongAttemptsRef.current = nextWrong;
        setWrongAttempts(nextWrong);
        const reachedLimit = nextWrong >= MAX_WRONG_PER_IMAGE;
        setFeedback({ type: "wrong", text: t("p2.run.iwWrong") });
        feedbackTimerRef.current = setTimeout(() => {
          feedbackTimerRef.current = null;
          if (gameOverRef.current) return;
          if (reachedLimit) {
            completeCurrentImage(foundWordsRef.current);
          } else {
            setFeedback(null);
            setLocked(false);
            scheduleInputFocus(inputRef);
          }
        }, FEEDBACK_MS);
      }
    },
    [completeCurrentImage, currentQuestion, t]
  );

  const handleSubmit = useCallback(async () => {
    const typed = inputText.trim();
    if (!typed || locked || gameOverRef.current || !currentQuestion || currentWords.length === 0) return;

    setLocked(true);

    // STEP 1 (fast path): pool / aliases / dictionary exact match — client
    const fast = resolveImageWordTarget(typed, currentWords, currentAliases, foundWordsRef.current);
    if (fast.reason === "correct" && fast.target) {
      applyJudgeResult({ result: "correct", target: fast.target });
      return;
    }
    if (fast.reason === "duplicate") {
      applyJudgeResult({ result: "duplicate", target: null });
      return;
    }

    // Fast dictionary-only beginner rule: the merged V5 pool is the complete runtime source.
    // Out-of-pool input is immediately wrong; no Vision/LLM round-trip and no spinner.
    applyJudgeResult({ result: "wrong", target: null });
  }, [applyJudgeResult, currentAliases, currentQuestion, currentWords, inputText, locked, t]);

  useEffect(() => () => {
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
  }, []);

  const { keyboardOpen } = useMobileGameViewport();

  useEffect(() => {
    if (phase !== "playing" || gameOverRef.current) return;
    scheduleInputFocus(inputRef, { preventScroll: true, delayFrames: 2 });
  }, [imageIndex, phase]);

  // Enter-to-next: 답변 채점 완료(피드백 + locked) 후 Enter 로 기존 advance(completeCurrentImage) 를 즉시 실행.
  // - 입력 중 Enter=제출(Input onKeyDown) 은 유지(disabled 입력이므로 피드백 중엔 Enter 가 window 로 옴).
  // - 종료형 피드백(정답 PERFECT / 오답 3회)에서만 advance. 비종료형은 기존 타이머에 맡김.
  // - 게임 로직/점수/타이머/채점 미변경, 기존 advance 핸들러 재사용.
  useEffect(() => {
    enterAdvanceGuardRef.current = false;
  }, [imageIndex]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== "Enter") return;
      if (e.repeat || e.isComposing) return;
      if (imageZoomOpen || gameOverRef.current) return;
      if (!feedback || !locked) return;
      const reachedMax = foundWords.length >= getTargetCount(currentQuestion);
      const reachedLimit = wrongAttempts >= MAX_WRONG_PER_IMAGE;
      if (!reachedMax && !reachedLimit) return;
      if (enterAdvanceGuardRef.current) return;
      const tag = String((e.target && e.target.tagName) || "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      e.preventDefault();
      enterAdvanceGuardRef.current = true;
      if (feedbackTimerRef.current) { clearTimeout(feedbackTimerRef.current); feedbackTimerRef.current = null; }
      completeCurrentImage(foundWordsRef.current);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [imageZoomOpen, feedback, locked, foundWords, wrongAttempts, currentQuestion, completeCurrentImage]);

  const handleRetry = () => {
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = null;
    const ts = Date.now();
    gameOverRef.current = false;
    savedRef.current = false;
    recordsRef.current = [];
    foundWordsRef.current = [];
    wrongAttemptsRef.current = 0;
    imageIndexRef.current = 0;
    startedAtRef.current = ts;
    // 이미지 전환 effect 는 imageIndex 가 바뀔 때만 실행되므로,
    // 재시작 시 인덱스가 0 → 0 으로 유지되면 이전 판의 시작시각이 남아
    // 새 판 첫 이미지 시간에 이전 판 체류시간이 합산된다. 재시작 시점으로 직접 초기화한다.
    questionStartedAtRef.current = ts;
    clientSessionIdRef.current = generateId("gs");
    clientLearningSessionIdRef.current = generateId("ls");
    setPhase("playing");
    setImageIndex(0);
    setFoundWords([]);
    setWrongAttempts(0);
    setInputText("");
    setFeedback(null);
    setLocked(false);
    setRecords([]);
    setFinalSummary(null);
  };

  if (phase === "result" && finalSummary) {
    return (
      <FillBlankResultScreen
        gameKey="image_word_typing"
        records={records}
        score={finalSummary.score}
        correctCount={finalSummary.solved}
        wrongCount={finalSummary.wrong}
        totalQuestions={imageCount}
        elapsedSeconds={finalSummary.elapsed}
        averageResponseSeconds={imageCount > 0 ? Math.round((finalSummary.elapsed / imageCount) * 10) / 10 : 0}
        saveState={saveState}
        onRetry={handleRetry}
        backTo={backTo}
        title={t("p2.run.iwResultTitle")}
        userAnswerLabel={t("p2.run.iwUserAnswerLabel")}
        backLabel={t("p2.game.backToGames")}
      />
    );
  }

  if (!currentQuestion || currentWords.length === 0) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <p className="text-sm text-slate-500">{t("p2.run.prepareFail")}</p>
      </div>
    );
  }

  const progressPercent =
    imageCount > 0
      ? Math.min(100, ((imageIndex + foundCount / Math.max(1, maxFindForImage)) / imageCount) * 100)
      : 0;

  return (
    <GameStageShell
      variant="frame"
      gameCode="image_word_typing"
      gameName={t("game.catalog.image_word_typing.name")}
      levelLabel={t(`game.${level}`)}
      backTo="/games/image-word-typing"
      tutorial={tutorial}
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
            <span className="font-medium text-slate-600">
              {t("p2.run.iwImageFmt", { n: imageIndex + 1, total: imageCount })}
            </span>
            <span className="font-medium text-emerald-600">
              {t("p2.run.correctLabel")} {foundCount}/{maxFindForImage}
            </span>
            <span className="font-medium text-red-500">
              {t("p2.run.wrongLabel")} {wrongAttempts}/{MAX_WRONG_PER_IMAGE}
            </span>
            <span className="font-bold text-blue-700">
              {formatScore(totalScoreSoFar)}{t("p2.game.scoreUnit")}
            </span>
          </div>
        </div>

        <div className="game-progress mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full rounded-full bg-blue-500 transition-all"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <div className="game-problem-frame mt-3 rounded-2xl border-2 border-slate-200 bg-white">
          <div className="game-image-stage relative" data-tutorial="iw-image">
            <UIImage
              src={currentQuestion.image_url}
              alt={t("p2.run.iwImageAlt")}
              className="game-image-object mx-auto w-full max-w-md rounded-xl object-contain"
              fittingType="fit"
              loading="eager"
              fetchPriority="high"
              onLoad={() => setImageLoading(false)}
            />
            {imageLoading ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl bg-white/70">
                <span className="animate-pulse rounded-full bg-slate-900/80 px-3 py-1.5 text-xs font-bold text-white">
                  {t("p2.run.iwImageLoading")}
                </span>
              </div>
            ) : null}
            <button
              type="button"
              onClick={() => setImageZoomOpen(true)}
              className="absolute right-2 top-2 inline-flex items-center rounded-full bg-slate-900/70 px-3 py-1.5 text-xs font-bold text-white"
            >
              <Maximize2 className="mr-1 h-3.5 w-3.5" /> {t("p2.run.iwZoomView")}
            </button>
          </div>

          <div className="game-word-status flex flex-wrap gap-2">
            {foundWords.map((word, i) => (
              <span
                key={`found-${word}-${i}`}
                className="inline-flex min-w-14 items-center justify-center gap-1 rounded-full border border-emerald-200 bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700"
              >
                <Check className="h-3 w-3" />
                {word}
              </span>
            ))}
            {foundWords.length === 0 ? (
              <span className="text-xs text-slate-400">{t("p2.run.iwWaiting")}</span>
            ) : null}
          </div>

          {/* 힌트 — 목표 단어 4개의 초성(과 영어 뜻이 있으면 함께)을 보여 준다.
              사진에 보이는 다른 사물(가족·과일 등)을 적어 오답이 나는 일을 막는다. */}
          <div className="game-hint-panel rounded-xl border border-amber-200 bg-amber-50 px-3 py-2" data-tutorial="iw-hint">
            <button
              type="button"
              onClick={() => setHintOpen((v) => !v)}
              data-testid="iw-hint-toggle"
              className="flex w-full items-center justify-between text-xs font-bold text-amber-800"
            >
              <span>💡 {t("p2.run.iwHintTitle", { n: maxFindForImage })} {hintOpen ? t("p2.review.hintClose") : t("p2.review.hintOpen")}</span>
              <span className="text-amber-600">{foundCount}/{maxFindForImage}</span>
            </button>
            {hintOpen ? (
              <ul className="mt-2 grid grid-cols-2 gap-1.5" data-testid="iw-hint-list">
                {/* 2026-12-31 뮤즈 FAIL: 제목은 "목표 단어 4개 초성 힌트"인데 사진의 단어 24개를 전부 나열했다 →
                    목표 개수(maxFindForImage)만큼만 보여 준다(나머지는 힌트 목록에서 뺀다). */}
                {currentWords.slice(0, Math.max(1, maxFindForImage)).map((word) => {
                  const done = foundWords.includes(word);
                  return (
                    <li
                      key={word}
                      className={`rounded-lg px-2 py-1 text-xs font-semibold ${done ? "bg-emerald-100 text-emerald-700 line-through" : "bg-white text-slate-700"}`}
                    >
                      <span className="tracking-widest">{generateChoseongHint(word)}</span>
                      {wordMeanings[word] ? <span className="ml-1 font-normal text-slate-500">{wordMeanings[word]}</span> : null}
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>

          <div className="game-instruction flex items-start gap-2 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{t("p2.run.iwInstruction")}</p>
          </div>

          {feedback ? (
            <div
              className={`game-feedback flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold ${
                feedback.type === "correct"
                  ? "bg-emerald-100 text-emerald-700"
                  : feedback.type === "duplicate"
                  ? "bg-amber-100 text-amber-700"
                  : "bg-red-100 text-red-700"
              }`}
            >
              {feedback.type === "correct" ? (
                <Check className="h-4 w-4" />
              ) : feedback.type === "duplicate" ? (
                <AlertCircle className="h-4 w-4" />
              ) : (
                <X className="h-4 w-4" />
              )}
              {feedback.text}
            </div>
          ) : null}

          <div className="game-input-dock flex items-center gap-2" data-tutorial="iw-input">
            <Input
              ref={inputRef}
              value={inputText}
              onChange={(event) => setInputText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder={t("p2.run.iwPlaceholder")}
              className="h-11 flex-1 text-base"
              disabled={locked}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="done"
              autoFocus
            />
            <button
              type="button"
              onClick={handleSubmit}
              disabled={locked || !inputText.trim()}
              className="h-11 inline-flex items-center justify-center gap-1 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white disabled:opacity-50"
            >
              {t("p2.run.iwConfirm")}
            </button>
          </div>
        </div>
        {records.length > 0 && phase === "playing" && (
          <button type="button" onClick={() => setShowPrevImage(true)} className="mx-auto mt-3 flex items-center gap-1 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 shadow-sm hover:bg-slate-50">
            <ArrowLeft className="h-3.5 w-3.5" /> 이전 이미지 보기
          </button>
        )}
        <GameBottomActionBar quitTo={backTo} listTo="/games" />
        <PreviousImageReview open={showPrevImage} records={records} currentIndex={imageIndex} onClose={() => setShowPrevImage(false)} />
      </div>
      {imageZoomOpen ? (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/90 p-3" role="dialog" aria-modal="true">
          <button type="button" onClick={() => setImageZoomOpen(false)} className="absolute right-4 top-4 rounded-full bg-white/15 p-3 text-white">
            <X className="h-6 w-6" />
          </button>
          <img src={currentQuestion.image_url} alt={t("p2.run.iwZoomAlt")} className="max-h-[88dvh] max-w-[96vw] rounded-2xl object-contain" />
        </div>
      ) : null}
    </div>
    </GameStageShell>
  );
}