import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import GameBottomActionBar from "@/components/games/GameBottomActionBar";
import ImageSceneSentenceResultScreen from "@/components/games/ImageSceneSentenceResultScreen";
import { Input } from "@/components/ui/input";
import { Image as UIImage } from "@/components/ui/image";
import { useGameResultSave } from "@/hooks/useGameResultSave";
import { createAnswerRecord } from "@/lib/gameEngine";
import { normalizeImageSceneQuestion, normalizeKoreanText } from "@/lib/imageSceneTypingUtils";
import { useMobileGameViewport } from "@/hooks/useMobileGameViewport";
import { scheduleInputFocus } from "@/lib/gameInputFocus";
import { base44 } from "@/api/base44Client";
import { useI18n } from "@/i18n/I18nContext";
import { ArrowLeft, Check, X, AlertCircle, Maximize2, Lightbulb, Sparkles } from "lucide-react";
import GameStageShell from "@/components/games/GameStageShell";

const TOTAL_GAME_TIME_SECONDS = 120;
// AUTO NEXT V1: 정답·오답 무관 feedback 800ms 후 다음 단계 자동 진행.
const FEEDBACK_MS = 800;

function generateId(prefix) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * 이미지 장면 문장 입력 게임 러너(intermediate/advanced 전용).
 * - beginner는 절대 이 러너로 보내지 않는다.
 * - intermediate: 서로 다른 의미 그룹의 유효 문장 3개 성공 → 다음 이미지.
 * - advanced: 서로 다른 의미 그룹의 유효 표현 3개 성공 → 다음 이미지(상세도 점수 차등).
 * - 최종 판정은 Backend(judgeImageSceneAnswer)에서 deterministic 수행. 클라이언트 점수만 신뢰하지 않는다.
 * - 저장은 기존 useGameResultSave 계약 호환(gameType=image_word_typing, score=correctCount×10).
 * - DB WRITE / QuestionBank schema 변경 없음.
 */
export default function ImageSceneSentenceGameRunner({ config }) {
  const { t } = useI18n();
  const level = config?.level ?? "intermediate";
  const backTo = config?.backTo || "/games/image-word-typing";
  const title = config?.title || "";
  const rawQuestions = Array.isArray(config?.questions) ? config.questions.slice(0, 10) : [];
  const questions = useMemo(
    () => rawQuestions.map(normalizeImageSceneQuestion).filter(Boolean),
    [rawQuestions]
  );

  const totalImages = questions.length;
  const { isAuthenticated, saveState, saveResult } = useGameResultSave();

  const [phase, setPhase] = useState("playing");
  const [imageZoomOpen, setImageZoomOpen] = useState(false);
  const [imageIndex, setImageIndex] = useState(0);
  const [inputText, setInputText] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [locked, setLocked] = useState(false);
  const [records, setRecords] = useState([]);
  const [solvedGroups, setSolvedGroups] = useState([]); // [{ meaningKey, sentence, detailScore }]
  const [now, setNow] = useState(Date.now());
  const [finalSummary, setFinalSummary] = useState(null);
  const [judging, setJudging] = useState(false);

  const startedAtRef = useRef(Date.now());
  const imageStartRef = useRef(Date.now());
  const recordsRef = useRef([]);
  const solvedGroupsRef = useRef([]);
  const imageSubmissionsRef = useRef([]);
  const imageIndexRef = useRef(0);
  const gameOverRef = useRef(false);
  const savedRef = useRef(false);
  const feedbackTimerRef = useRef(null);
  const inputRef = useRef(null);
  const clientSessionIdRef = useRef(generateId("gs"));
  const clientLearningSessionIdRef = useRef(generateId("ls"));

  useEffect(() => { recordsRef.current = records; }, [records]);
  useEffect(() => { solvedGroupsRef.current = solvedGroups; }, [solvedGroups]);
  useEffect(() => { imageIndexRef.current = imageIndex; }, [imageIndex]);

  const globalTimeLeft = Math.max(0, TOTAL_GAME_TIME_SECONDS - Math.floor((now - startedAtRef.current) / 1000));

  const currentQuestion = questions[imageIndex] ?? null;
  const requiredCount = currentQuestion?.required_count || 3;

  const callJudge = useCallback(async (typed) => {
    if (!currentQuestion?.question_code) {
      return { accepted: false, meaning_key: null, detail_level: 0, duplicate: false, source: "error", reason: "no_question_code" };
    }
    try {
      const priorMeaningKeys = solvedGroupsRef.current.map((g) => g.meaningKey).filter(Boolean);
      const priorSentences = solvedGroupsRef.current
        .map((g) => ({ sentence: g.sentence, meaningKey: g.meaningKey }))
        .filter((g) => g.sentence && g.meaningKey);
      const response = await base44.functions.invoke("judgeImageSceneAnswer", {
        questionCode: currentQuestion.question_code,
        difficulty: level,
        userAnswer: typed,
        priorMeaningKeys,
        priorSentences,
      });
      const data = response?.data ?? response;
      if (data && data.ok) {
        return {
          accepted: !!data.accepted,
          meaning_key: data.meaning_key || null,
          detail_level: Number(data.detail_level) || 0,
          duplicate: !!data.duplicate,
          source: data.source || "semantic",
          reason: data.reason || "no_match",
        };
      }
      return { accepted: false, meaning_key: null, detail_level: 0, duplicate: false, source: "error", reason: data?.reason || "judge_failed" };
    } catch {
      return { accepted: false, meaning_key: null, detail_level: 0, duplicate: false, source: "error", reason: "judge_error" };
    }
  }, [currentQuestion, level]);

  const finishGame = useCallback((byTimeout = false) => {
    if (gameOverRef.current) return;
    gameOverRef.current = true;
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
    const filled = [...recordsRef.current];
    const existingIndexes = new Set(filled.map((r) => Number(r.questionIndex)));

    // 시간 초과 시: 현재 이미지에 제출 기록이 있으면 미완료 기록으로 보존(입력 없음 방지)
    if (byTimeout) {
      const curIdx = imageIndexRef.current;
      if (!existingIndexes.has(curIdx) && imageSubmissionsRef.current.length > 0) {
        const subs = imageSubmissionsRef.current;
        const acceptedSubs = subs.filter((s) => s.status === "accepted");
        const rec = createAnswerRecord({
          questionIndex: curIdx,
          prompt: `${t("p2.run.iwImageFmt", { n: curIdx + 1, total: totalImages })}`,
          userAnswer: acceptedSubs.map((s) => s.sentence).join(" / "),
          correctAnswer: acceptedSubs.map((s) => s.sentence).join(" / "),
          isCorrect: false,
          points: 0,
          maxPoints: 10,
          timeSpentSeconds: subs[subs.length - 1]?.timeSpent || Math.max(0, Math.round((Date.now() - imageStartRef.current) / 1000)),
          answeredAt: new Date().toISOString(),
          answerStatus: "timeout",
          errorType: "timeout",
          errorDetail: `${subs.length}개 문장 제출(미완료)`,
          explanation: "시간 초과로 완료하지 못한 이미지입니다.",
          languageType: "korean",
          gameType: "image_word_typing",
          level,
          questionCode: questions[curIdx]?.question_code,
          sourceBatchCode: questions[curIdx]?.source_batch_code,
        });
        rec.submissions = subs;
        filled.push(rec);
        existingIndexes.add(curIdx);
      }
    }

    // 완전 미도달 이미지 → "입력 없음"
    for (let i = 0; i < totalImages; i++) {
      if (existingIndexes.has(i)) continue;
      filled.push(createAnswerRecord({
        questionIndex: i,
        prompt: `${t("p2.run.iwImageFmt", { n: i + 1, total: totalImages })}`,
        userAnswer: "",
        correctAnswer: "",
        isCorrect: false,
        points: 0,
        maxPoints: 10,
        timeSpentSeconds: 0,
        answeredAt: new Date().toISOString(),
        answerStatus: byTimeout ? "timeout" : "answered",
        errorType: byTimeout ? "timeout" : "other",
        errorDetail: "입력 없음",
        explanation: byTimeout ? "시간 초과 전 미도달 이미지입니다." : "완료하지 못한 이미지입니다.",
        languageType: "korean",
        gameType: "image_word_typing",
        level,
        questionCode: questions[i]?.question_code,
        sourceBatchCode: questions[i]?.source_batch_code,
      }));
    }
    filled.sort((a, b) => Number(a.questionIndex || 0) - Number(b.questionIndex || 0));
    recordsRef.current = filled;
    setRecords(filled);

    const solved = filled.filter((r) => r.isCorrect).length;
    const wrong = Math.max(0, totalImages - solved);
    const elapsed = Math.min(TOTAL_GAME_TIME_SECONDS, Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000)));
    const score = solved * 10;
    const summary = { solved, wrong, elapsed, score, byTimeout };
    setFinalSummary(summary);

    const gameData = {
      gameType: "image_word_typing",
      difficulty: level,
      totalQuestions: totalImages,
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
  }, [isAuthenticated, level, questions, saveResult, t, totalImages]);

  const completeCurrentImage = useCallback(() => {
    if (imageIndex + 1 >= totalImages) {
      finishGame(false);
      return;
    }
    setImageIndex((i) => i + 1);
    imageStartRef.current = Date.now();
    imageSubmissionsRef.current = [];
    setSolvedGroups([]);
    solvedGroupsRef.current = [];
    setInputText("");
    setFeedback(null);
    setLocked(false);
  }, [finishGame, imageIndex, totalImages]);

  const handleSubmit = useCallback(async () => {
    const typed = normalizeKoreanText(inputText);
    if (!typed || locked || judging || gameOverRef.current || !currentQuestion) return;
    setLocked(true);
    setJudging(true);

    const result = await callJudge(typed);
    setJudging(false);

    const pushSubmission = (status, meaningKey, detailLevel) => {
      const timeSpent = Math.max(0, Math.round((Date.now() - imageStartRef.current) / 1000));
      imageSubmissionsRef.current = [...imageSubmissionsRef.current, {
        sentence: typed, status, meaningKey, detailLevel, timeSpent, at: new Date().toISOString(),
      }];
    };

    // 판정 실패(AI 오류/timeout) — 입력 문장 보존, 재시도 유도(시스템 오류로 다시 타이핑시키지 않음)
    if (result.source === "error") {
      setFeedback({ type: "wrong", text: "판정에 실패했습니다. 다시 시도해주세요.", detail: 0 });
      setLocked(false);
      scheduleInputFocus(inputRef);
      return;
    }

    // 판정 확정(ACCEPTED / DUPLICATE / REJECTED) — 즉시 입력창 초기화, 잠금 해제, 포커스
    setInputText("");
    if (feedbackTimerRef.current) { clearTimeout(feedbackTimerRef.current); feedbackTimerRef.current = null; }

    const clearFeedbackSoon = () => {
      feedbackTimerRef.current = setTimeout(() => {
        feedbackTimerRef.current = null;
        if (gameOverRef.current) return;
        setFeedback(null);
      }, FEEDBACK_MS);
    };
    const unlockAndFocus = () => {
      setLocked(false);
      scheduleInputFocus(inputRef);
    };

    if (result.accepted && result.meaning_key) {
      const isDuplicate = result.duplicate || solvedGroupsRef.current.some((g) => g.meaningKey === result.meaning_key);
      if (isDuplicate) {
        pushSubmission("duplicate", result.meaning_key, 0);
        setFeedback({ type: "duplicate", text: t("p2.run.iwAlreadySolved"), detail: 0 });
        unlockAndFocus();
        clearFeedbackSoon();
      } else {
        pushSubmission("accepted", result.meaning_key, result.detail_level);
        const nextSolved = [...solvedGroupsRef.current, { meaningKey: result.meaning_key, sentence: typed, detailScore: result.detail_level }];
        solvedGroupsRef.current = nextSolved;
        setSolvedGroups(nextSolved);
        setFeedback({ type: "correct", text: t("p2.run.correctExclaim"), detail: result.detail_level });
        if (nextSolved.length >= requiredCount) {
          // 이미지 완료 — 제출 전체(정답/오답/중복) 기록 보존, 잠금 유지 후 다음 이미지로 이동
          const subs = imageSubmissionsRef.current;
          const acceptedSubs = subs.filter((s) => s.status === "accepted");
          const record = createAnswerRecord({
            questionIndex: imageIndex,
            prompt: `${t("p2.run.iwImageFmt", { n: imageIndex + 1, total: totalImages })}`,
            userAnswer: acceptedSubs.map((s) => s.sentence).join(" / "),
            correctAnswer: acceptedSubs.map((s) => s.sentence).join(" / "),
            isCorrect: true,
            points: 10,
            maxPoints: 10,
            timeSpentSeconds: subs[subs.length - 1]?.timeSpent || Math.max(0, Math.round((Date.now() - imageStartRef.current) / 1000)),
            answeredAt: new Date().toISOString(),
            answerStatus: "answered",
            errorType: "none",
            errorDetail: `${acceptedSubs.length}개 의미 그룹 완료`,
            explanation: `${requiredCount}개 서로 다른 의미 그룹 달성`,
            languageType: "korean",
            gameType: "image_word_typing",
            level,
            questionCode: currentQuestion.question_code,
            sourceBatchCode: currentQuestion.source_batch_code,
          });
          record.submissions = subs;
          recordsRef.current = [...recordsRef.current, record];
          setRecords(recordsRef.current);
          feedbackTimerRef.current = setTimeout(() => {
            feedbackTimerRef.current = null;
            if (gameOverRef.current) return;
            completeCurrentImage();
          }, FEEDBACK_MS);
          return;
        }
        unlockAndFocus();
        clearFeedbackSoon();
      }
    } else if (result.duplicate) {
      pushSubmission("duplicate", result.meaning_key, 0);
      setFeedback({ type: "duplicate", text: t("p2.run.iwAlreadySolved"), detail: 0 });
      unlockAndFocus();
      clearFeedbackSoon();
    } else {
      pushSubmission("rejected", null, 0);
      setFeedback({ type: "wrong", text: t("p2.run.iwWrong"), detail: 0 });
      unlockAndFocus();
      clearFeedbackSoon();
    }
  }, [callJudge, completeCurrentImage, currentQuestion, imageIndex, inputText, judging, level, locked, requiredCount, t, totalImages]);

  useEffect(() => {
    if (phase !== "playing") return undefined;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== "playing" || globalTimeLeft > 0 || gameOverRef.current) return;
    finishGame(true);
  }, [finishGame, globalTimeLeft, phase]);

  useEffect(() => () => {
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
  }, []);

  const { keyboardOpen } = useMobileGameViewport();

  useEffect(() => {
    if (phase !== "playing" || gameOverRef.current) return;
    scheduleInputFocus(inputRef, { preventScroll: true, delayFrames: 2 });
  }, [imageIndex, phase]);

  const handleRetry = () => {
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = null;
    const ts = Date.now();
    gameOverRef.current = false;
    savedRef.current = false;
    recordsRef.current = [];
    solvedGroupsRef.current = [];
    imageSubmissionsRef.current = [];
    startedAtRef.current = ts;
    imageStartRef.current = ts;
    clientSessionIdRef.current = generateId("gs");
    clientLearningSessionIdRef.current = generateId("ls");
    setPhase("playing");
    setImageIndex(0);
    setInputText("");
    setFeedback(null);
    setLocked(false);
    setRecords([]);
    setSolvedGroups([]);
    setNow(ts);
    setFinalSummary(null);
  };

  // 데이터 없으면 준비 안내(beginner 체험 샘플 사용 금지 — intermediate/advanced 전용)
  if (totalImages === 0) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <AlertCircle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-4 text-xl font-bold text-slate-800">{t("p2.wrapper.preparingTitle", { game: title, level: "" })}</h1>
          <p className="mt-3 break-keep text-sm text-slate-600">{t("p2.wrapper.imagePreparingDesc")}</p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link to={backTo}>
              <button type="button" className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">{t("p2.wrapper.toGameList")}</button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "result" && finalSummary) {
    const baseTitle = level === "advanced" ? "이미지 표현하기 결과" : "이미지 문장 만들기 결과";
    return (
      <ImageSceneSentenceResultScreen
        records={records}
        score={finalSummary.score}
        correctCount={finalSummary.solved}
        wrongCount={finalSummary.wrong}
        totalQuestions={totalImages}
        elapsedSeconds={finalSummary.elapsed}
        saveState={saveState}
        onRetry={handleRetry}
        backTo={backTo}
        title={finalSummary.byTimeout ? `${baseTitle} (시간 초과)` : baseTitle}
        level={level}
      />
    );
  }

  const progressPercent = totalImages > 0 ? Math.min(100, ((imageIndex) / totalImages) * 100) : 0;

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
            <span className="font-medium text-slate-600">{t("p2.run.iwImageFmt", { n: imageIndex + 1, total: totalImages })}</span>
            <span className="font-medium text-slate-600">{t("p2.run.iwInputFmt", { n: solvedGroups.length, total: requiredCount })}</span>
            <span className="font-medium text-amber-600">{String(Math.floor(globalTimeLeft / 60)).padStart(2, "0")}:{String(globalTimeLeft % 60).padStart(2, "0")}</span>
            <span className="font-bold text-blue-700">{finalSummary ? finalSummary.score : solvedGroups.length * 10}{t("p2.game.scoreUnit")}</span>
          </div>
        </div>

        <div className="game-progress mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
          <div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: `${progressPercent}%` }} />
        </div>

        <div className="game-problem-frame mt-3 rounded-2xl border-2 border-slate-200 bg-white">
          <div className="game-image-stage relative">
            <UIImage
              src={currentQuestion?.image_url}
              alt={t("p2.run.iwImageAlt")}
              className="game-image-object mx-auto w-full max-w-md rounded-xl object-contain"
              fittingType="fit"
            />
            <button type="button" onClick={() => setImageZoomOpen(true)} className="absolute right-2 top-2 inline-flex items-center rounded-full bg-slate-900/70 px-3 py-1.5 text-xs font-bold text-white">
              <Maximize2 className="mr-1 h-3.5 w-3.5" /> {t("p2.run.iwZoomView")}
            </button>
          </div>

          <div className="game-word-status flex flex-wrap gap-2">
            {Array.from({ length: requiredCount }).map((_, i) => {
              const solved = solvedGroups[i];
              return (
                <span
                  key={i}
                  className={`inline-flex min-w-14 items-center justify-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                    solved ? "border-emerald-200 bg-emerald-100 text-emerald-700" : "border-slate-200 bg-slate-50 text-slate-400"
                  }`}
                >
                  {solved ? <Check className="h-3 w-3" /> : null}
                  {solved ? `${i + 1}` : t("p2.run.iwWaiting")}
                </span>
              );
            })}
          </div>

          {level === "advanced" && (
            <div className="game-word-meta space-y-0.5 text-xs text-slate-500">
              {solvedGroups.map((g, i) => (
                <p key={i}>
                  <b className="text-slate-700">{g.sentence}</b>
                  {` · 상세도 ${g.detailScore}`}
                </p>
              ))}
            </div>
          )}

          <div className="game-instruction flex items-start gap-2 rounded-lg bg-violet-50 px-3 py-2 text-xs text-violet-700">
            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              {level === "advanced"
                ? t("p2.intro.imageWord.step4")
                : t("p2.intro.imageWord.descIntAdv")}
            </p>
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
              {feedback.type === "correct" ? <Check className="h-4 w-4" /> : feedback.type === "duplicate" ? <Sparkles className="h-4 w-4" /> : <X className="h-4 w-4" />}
              {feedback.text}
            </div>
          ) : null}

          <div className="game-input-dock flex items-center gap-2">
            <Input
              ref={inputRef}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder={level === "advanced" ? t("p2.run.iwPlaceholder") : t("p2.run.iwPlaceholder")}
              className="h-11 flex-1 text-base"
              disabled={locked || judging}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="done"
              autoFocus
            />
            <button
              type="button"
              onClick={handleSubmit}
              disabled={locked || judging || !inputText.trim()}
              className="h-11 rounded-lg bg-violet-600 px-4 text-sm font-semibold text-white disabled:opacity-50"
            >
              {judging ? "…" : t("p2.run.iwConfirm")}
            </button>
          </div>
        </div>
        <GameBottomActionBar quitTo={backTo} listTo="/games" />
      </div>
      {imageZoomOpen ? (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/90 p-3" role="dialog" aria-modal="true">
          <button type="button" onClick={() => setImageZoomOpen(false)} className="absolute right-4 top-4 rounded-full bg-white/15 p-3 text-white"><X className="h-6 w-6" /></button>
          <img src={currentQuestion?.image_url} alt={t("p2.run.iwZoomAlt")} className="max-h-[88dvh] max-w-[96vw] rounded-2xl object-contain" />
        </div>
      ) : null}
    </div>
    </GameStageShell>
  );
}