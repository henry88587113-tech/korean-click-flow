import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useSpeechPlayer } from "@/hooks/useSpeechPlayer";
import { useGameAccessGate } from "@/hooks/useGameAccessGate";
import { useGameResultSave } from "@/hooks/useGameResultSave";
import { useMobileGameViewport } from "@/hooks/useMobileGameViewport";
import { fetchSentenceTransformSets } from "@/services/sentenceTransformService";
import SentenceTransformResultScreen from "@/components/games/SentenceTransformResultScreen";
import {
  SENTENCE_TRANSFORM_ROUND_LABELS,
  buildSentenceTransformRounds,
  computeRoundTypeAccuracies,
  computeSentenceTransformScore,
  getBeginnerChoices,
  judgeSentenceTransformAnswer,
} from "../../../base44/shared/sentenceTransformUtils";
import GameStageShell from "@/components/games/GameStageShell";
import { useGameTutorial } from "@/hooks/useGameTutorial";
import {
  ArrowLeft,
  Volume2,
  Loader2,
  AlertCircle,
  Flame,
} from "lucide-react";
import { GAME_DISPLAY_LABELS } from "@/lib/wrongAnswerNotebook";
import { getLevelLabel } from "@/lib/levelLabels";

const FEEDBACK_DELAY_MS = 800;
const TOTAL_QUESTIONS = 10;

function shuffleArray(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function makeId() {
  try {
    return `st_${crypto.randomUUID()}`;
  } catch {
    return `st_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  }
}

/**
 * 문장 변신(sentence_transform) 게임 러너.
 * - 1게임 = 서로 다른 10 Sentence Set × 각 1 변신 목표 = 10문제, 최대 100점(정답 +10점)
 * - 출제: getSentenceTransformSets가 active 풀에서 서로 다른 10세트를 랜덤 추출하고
 *   각 세트의 변신 목표(round_type)를 current/past/future/negative_an/negative_mot 중 랜덤 1개로 지정
 * - 한 문장 = 한 문제. 정답·오답 모두 feedback 800ms 후 다음 랜덤 문장으로 자동 이동(SET CLEAR 없음)
 * - beginner: 5지선다 유지 / intermediate_advanced: 직접 타이핑 + 자동 focus 유지
 * - 판정: base44/shared/sentenceTransformUtils deterministic normalization (AI 판정 0회)
 * - TTS: useSpeechPlayer 재사용(자동 1회 재생 + 🔊 다시 듣기). autoplay 차단 시에도 게임 실패 아님.
 */
export default function SentenceTransformGameRunner({ difficulty = "beginner" }) {
  const navigate = useNavigate();
  const { state: speechState, speaking, loading: speechLoading, speak, cancel } = useSpeechPlayer();
  const gate = useGameAccessGate("sentence_transform");
  const { isAuthenticated, saveState, saveResult } = useGameResultSave();
  useMobileGameViewport();

  const [phase, setPhase] = useState("gate"); // gate | loading | blocked | error | playing | result
  // 🎮 인터랙티브 튜토리얼 — 게임이 시작(playing)됐을 때 처음 1번 자동 표시 · [?] 다시보기
  const tutorial = useGameTutorial("sentence_transform", { ready: phase === "playing" });
  const [sets, setSets] = useState([]);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const [records, setRecords] = useState([]);
  const [input, setInput] = useState("");
  const [selected, setSelected] = useState("");
  const [locked, setLocked] = useState(false);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [options, setOptions] = useState([]);

  const startedAtRef = useRef(null);
  const inputRef = useRef(null);
  const roundStartRef = useRef(0);
  const comboRef = useRef(0);
  const bestComboRef = useRef(0);
  const recordsRef = useRef([]);
  const savedRef = useRef(false);
  const advanceTimerRef = useRef(null);
  const sessionIdRef = useRef(makeId());

  const isBeginner = difficulty === "beginner";
  const rounds = useMemo(() => buildSentenceTransformRounds(sets), [sets]);
  const current = phase === "playing" ? rounds[questionIndex] : null;
  recordsRef.current = records;

  const loadSets = useCallback(async () => {
    setPhase("loading");
    try {
      const data = await fetchSentenceTransformSets({ difficulty });
      if (!data?.ok || !Array.isArray(data.sets) || data.sets.length < TOTAL_QUESTIONS) {
        setPhase("error");
        return;
      }
      setSets(data.sets);
      setQuestionIndex(0);
      setRecords([]);
      setFeedback(null);
      setInput("");
      setSelected("");
      setLocked(false);
      comboRef.current = 0;
      bestComboRef.current = 0;
      setCombo(0);
      setBestCombo(0);
      savedRef.current = false;
      sessionIdRef.current = makeId();
      startedAtRef.current = new Date().toISOString();
      roundStartRef.current = Date.now();
      setPhase("playing");
    } catch {
      setPhase("error");
    }
  }, [difficulty]);

  // 접근 게이트 — 게스트는 회원 전용 안내, 미완성 프로필 회원은 프로필 완성 안내.
  // 프로필 로드가 끝난 뒤 판정한다(초기 로드 중인 빈 프로필로 오판 방지).
  useEffect(() => {
    if (gate.profileLoading) return;
    let cancelled = false;
    gate.requestStart(() => {
      if (!cancelled) {
        gate.clearBlock();
        loadSets();
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gate.profileLoading]);

  // 게이트 차단 시 안내 화면 전환
  useEffect(() => {
    if (gate.blockReason && phase !== "blocked" && phase !== "result") {
      setPhase("blocked");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gate.blockReason]);

  // 문제 진입 시 상태 초기화 + 초급 보기 셔플 + 자동 1회 TTS 재생
  useEffect(() => {
    if (phase !== "playing" || !current) return;
    setInput("");
    setSelected("");
    setLocked(false);
    roundStartRef.current = Date.now();
    if (isBeginner) {
      const choices = getBeginnerChoices(sets[current.setIndex]);
      setOptions(shuffleArray(choices));
    }
    // 자동 1회 재생 — 브라우저 autoplay 정책으로 차단되어도 게임은 계속 진행(다시 듣기 버튼 사용)
    speak(current.ttsText, "ko-KR");
    return () => cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, questionIndex]);

  // 중·고급 타이핑: 문제가 활성화된 직후(잠금 해제 커밋 후) 입력창에 자동 focus.
  // 게임 시작 첫 문제, 정답/오답 피드백 후 다음 문장 이동까지 모두 이 effect를 거친다.
  // 초급 5지선다에는 적용하지 않는다.
  useEffect(() => {
    if (isBeginner || phase !== "playing" || locked || feedback) return;
    inputRef.current?.focus();
  }, [phase, questionIndex, locked, feedback, isBeginner]);

  // 타이머 정리
  useEffect(() => {
    return () => {
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
      cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finishGame = useCallback(() => {
    const finalRecords = recordsRef.current;
    const correctCount = finalRecords.filter((r) => r.isCorrect).length;
    if (!savedRef.current) {
      savedRef.current = true;
      saveResult({
        gameType: "sentence_transform",
        difficulty: isBeginner ? "beginner" : "intermediate_advanced",
        language: "korean",
        totalQuestions: TOTAL_QUESTIONS,
        score: computeSentenceTransformScore(correctCount),
        correctCount,
        wrongCount: TOTAL_QUESTIONS - correctCount,
        startedAt: startedAtRef.current,
        endedAt: new Date().toISOString(),
        clientSessionId: sessionIdRef.current,
        clientLearningSessionId: sessionIdRef.current,
        answerRecords: finalRecords,
      });
    }
    setPhase("result");
  }, [isBeginner, saveResult]);

  const advance = useCallback(() => {
    setFeedback(null);
    if (questionIndex < TOTAL_QUESTIONS - 1) {
      setQuestionIndex((v) => v + 1);
      return;
    }
    finishGame();
  }, [questionIndex, finishGame]);

  const handleAnswer = useCallback(
    (userAnswerText) => {
      if (locked || feedback || !current) return;
      const target = current.target;
      const judgment = judgeSentenceTransformAnswer(userAnswerText, target);
      const isCorrect = judgment.isCorrect;
      const timeSpentSeconds = (Date.now() - roundStartRef.current) / 1000;

      const nextCombo = isCorrect ? comboRef.current + 1 : 0;
      comboRef.current = nextCombo;
      bestComboRef.current = Math.max(bestComboRef.current, nextCombo);
      setCombo(nextCombo);
      setBestCombo(bestComboRef.current);

      const record = {
        questionIndex: current.setIndex,
        roundType: current.roundType,
        prompt: `${current.source} — ${current.instruction}`,
        userAnswer: userAnswerText,
        correctAnswer: target,
        isCorrect,
        answerStatus: "answered",
        errorType: isCorrect
          ? "none"
          : !String(userAnswerText || "").trim()
          ? "empty"
          : isBeginner
          ? "wrong_choice"
          : "grammar",
        explanation: isCorrect ? "정답입니다!" : `정답: ${target}`,
        points: isCorrect ? 10 : 0,
        maxPoints: 10,
        timeSpentSeconds,
        answeredAt: new Date().toISOString(),
        questionCode: current.questionCode,
        sourceBatchCode: current.sourceBatchCode,
        normalizedUserAnswer: judgment.normalizedUserAnswer,
        normalizedCorrectAnswer: judgment.normalizedCorrectAnswer,
        errorDetail: `변신 목표: ${SENTENCE_TRANSFORM_ROUND_LABELS[current.roundType]}`,
        combo: nextCombo,
      };
      setRecords((prev) => [...prev, record]);
      setLocked(true);
      setFeedback({ isCorrect, correctAnswer: target, combo: nextCombo });
      advanceTimerRef.current = setTimeout(advance, FEEDBACK_DELAY_MS);
    },
    [locked, feedback, current, isBeginner, advance]
  );

  const handleOptionClick = (option) => {
    if (locked || feedback) return;
    setSelected(option);
    handleAnswer(option);
  };

  const handleSubmitTyping = (e) => {
    e?.preventDefault?.();
    if (locked || feedback) return;
    const trimmed = input.trim();
    if (!trimmed) return;
    handleAnswer(trimmed);
  };

  const replay = useCallback(() => {
    setPhase("loading");
    loadSets();
  }, [loadSets]);

  // ===== 게이트/로딩/오류 화면 =====
  if (phase === "gate" || phase === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <Loader2 className="h-8 w-8 animate-spin text-violet-500" />
      </div>
    );
  }

  if (phase === "blocked") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white px-4">
        <div className="max-w-md rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-amber-500" />
          <h2 className="mt-3 text-lg font-bold text-slate-800">지금은 게임을 시작할 수 없어요</h2>
          <p className="mt-2 text-sm text-slate-600">
            {gate.blockReason === "GUEST_LIMIT"
              ? "비회원 체험 횟수를 모두 사용했어요. 로그인하고 계속해 보세요!"
              : gate.blockReason === "PROFILE_INCOMPLETE"
              ? "학습 기록 저장을 위해 프로필을 먼저 완성해 주세요."
              : "문장 변신은 회원 전용 게임이에요. 로그인하고 도전해 보세요!"}
          </p>
          <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
            <Link to="/register">
              <Button className="w-full rounded-xl bg-violet-600 text-white hover:bg-violet-700 sm:w-auto">
                회원가입
              </Button>
            </Link>
            <Link to={gate.blockReason === "PROFILE_INCOMPLETE" ? "/my-learning" : "/login"}>
              <Button variant="outline" className="w-full rounded-xl sm:w-auto">
                {gate.blockReason === "PROFILE_INCOMPLETE" ? "프로필 완성하기" : "로그인"}
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white px-4">
        <div className="max-w-md rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-red-500" />
          <h2 className="mt-3 text-lg font-bold text-slate-800">문제가 아직 준비되지 않았어요</h2>
          <p className="mt-2 text-sm text-slate-600">
            활성화된 문장이 10개 이상 필요해요. 잠시 후 다시 시도해 주세요.
          </p>
          <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
            <Button onClick={replay} className="rounded-xl bg-violet-600 text-white hover:bg-violet-700">
              다시 시도
            </Button>
            <Link to="/games/sentence-transform">
              <Button variant="outline" className="w-full rounded-xl sm:w-auto">
                처음으로
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // ===== 결과 화면 =====
  if (phase === "result") {
    const correctCount = records.filter((r) => r.isCorrect).length;
    return (
      <div className="min-h-screen bg-slate-50">
        <SentenceTransformResultScreen
          records={records}
          difficulty={isBeginner ? "beginner" : "intermediate_advanced"}
          score={computeSentenceTransformScore(correctCount)}
          correctCount={correctCount}
          wrongCount={records.length - correctCount}
          bestCombo={bestCombo}
          roundAccuracies={computeRoundTypeAccuracies(records)}
          saveState={saveState}
          isAuthenticated={isAuthenticated}
          onReplay={replay}
        />
      </div>
    );
  }

  if (!current) return null;

  const score = records.filter((r) => r.isCorrect).length * 10;
  const questionNumber = questionIndex + 1;

  // ===== 플레이 화면 =====
  return (
    <GameStageShell
      className="game-viewport-shell"
      variant="frame"
      gameCode="sentence_transform"
      gameName={GAME_DISPLAY_LABELS.sentence_transform}
      levelLabel={getLevelLabel(difficulty)}
      tutorial={tutorial}
    >
      <div className="game-mobile-content game-viewport-inner mx-auto flex w-full max-w-2xl flex-col">
        {/* 헤더 */}
        <div className="game-compact-header flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate("/games/sentence-transform")}
              aria-label="나가기"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div>
              <p className="text-xs font-black text-slate-800">문장 변신</p>
              <p className="text-[10px] text-slate-500">
                {isBeginner ? "초급 · 듣기 5지선다" : "중·고급 · 듣고 직접 입력"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {combo > 1 && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-700">
                <Flame className="h-3 w-3" /> COMBO ×{combo}
              </span>
            )}
            <span className="rounded-full bg-violet-100 px-2.5 py-1 text-[11px] font-black tabular-nums text-violet-700">
              {score}점
            </span>
          </div>
        </div>

        {/* 진행 — 전체 10문제 기준 + 현재 문제의 변신 목표 배지 */}
        <div className="game-progress mt-2">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
            <span>
              문제 {questionNumber} / {TOTAL_QUESTIONS}
            </span>
            <span className="rounded-full bg-violet-600 px-3 py-1 text-[10px] font-black text-white">
              목표 · {SENTENCE_TRANSFORM_ROUND_LABELS[current.roundType]}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-violet-500 transition-all"
              style={{ width: `${(questionNumber / TOTAL_QUESTIONS) * 100}%` }}
            />
          </div>
        </div>

        {/* 문제 영역 */}
        <div className="game-problem-frame mt-3 flex-1 rounded-2xl border border-slate-100 bg-slate-50 p-4">
          <div className="flex flex-col items-center">
            <button
              type="button"
              onClick={() => speak(current.ttsText, "ko-KR")}
              disabled={speechLoading || speaking}
              aria-label="다시 듣기"
              data-tutorial="st-listen"
              className="flex h-16 w-16 items-center justify-center rounded-full bg-violet-600 text-white shadow-lg transition hover:bg-violet-700 disabled:opacity-60"
            >
              {speechLoading || speaking ? (
                <Loader2 className="h-7 w-7 animate-spin" />
              ) : (
                <Volume2 className="h-8 w-8" />
              )}
            </button>
            <p className="mt-1.5 text-[11px] font-medium text-slate-400">
              {speechState === "error" ? "음성을 사용할 수 없어요" : "🔊 다시 듣기"}
            </p>
          </div>

          <div className="mt-4 text-center">
            <p className="text-xs font-bold text-slate-400">SOURCE SENTENCE</p>
            <p className="mt-1 break-keep text-2xl font-black text-slate-800 md:text-3xl" dir="auto">
              {current.source}
            </p>
            {/* 한국어 SOURCE 문장 아래 해당 단계의 영어 번역 표시(초급·중·고급 공용). 영어 데이터가 없는 세트는 자동 생략. */}
            {current.sourceEn ? (
              <p className="mt-1.5 break-keep text-sm font-medium text-slate-500 md:text-base" dir="auto">
                {current.sourceEn}
              </p>
            ) : null}
            <p className="mt-3 break-keep text-sm font-bold text-violet-600 md:text-base" data-tutorial="st-target">
              {current.instruction}
            </p>
          </div>

          {/* 입력 영역 */}
          {isBeginner ? (
            <div className="mt-5 space-y-2" data-tutorial="st-answer">
              {options.map((option, i) => {
                const isSelected = selected === option;
                const isCorrectOption = feedback && option === feedback.correctAnswer;
                return (
                  <button
                    key={`${option}-${i}`}
                    type="button"
                    disabled={locked}
                    onClick={() => handleOptionClick(option)}
                    className={`w-full rounded-xl border-2 p-3 text-left text-sm font-medium leading-relaxed transition ${
                      feedback
                        ? isCorrectOption
                          ? "border-emerald-400 bg-emerald-50 text-emerald-800"
                          : isSelected
                          ? "border-red-400 bg-red-50 text-red-800"
                          : "border-slate-200 bg-white text-slate-400"
                        : "border-slate-200 bg-white text-slate-800 hover:border-violet-400 hover:bg-violet-50"
                    }`}
                    dir="auto"
                  >
                    <span className="mr-2 font-bold text-slate-400">{i + 1}.</span>
                    {option}
                  </button>
                );
              })}
            </div>
          ) : (
            <form className="game-input-dock mt-5" onSubmit={handleSubmitTyping} data-tutorial="st-answer">
              <input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={locked}
                autoFocus
                autoComplete="off"
                spellCheck={false}
                dir="auto"
                placeholder="바꾼 문장을 입력하세요"
                className="h-12 w-full rounded-xl border-2 border-slate-200 bg-white px-4 text-base outline-none focus:border-violet-400"
              />
              <Button
                type="submit"
                disabled={locked || !input.trim()}
                className="mt-3 h-11 w-full rounded-xl bg-violet-600 text-base font-bold text-white hover:bg-violet-700"
              >
                제출
              </Button>
            </form>
          )}
        </div>

        {/* 피드백 */}
        {feedback && (
          <div
            className={`game-feedback mt-3 rounded-2xl p-4 text-center ${
              feedback.isCorrect ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"
            }`}
          >
            <p className="text-lg font-black">
              {feedback.isCorrect ? "✅ 정답!" : "❌ 오답입니다"}
            </p>
            <p className="mt-1 break-keep text-sm font-bold" dir="auto">
              {feedback.isCorrect ? feedback.correctAnswer : `정답: ${feedback.correctAnswer}`}
            </p>
            {feedback.isCorrect && (
              <p className="mt-1 text-xs font-bold">
                +10점
                {feedback.combo > 1 && (
                  <span className="ml-1 inline-flex items-center gap-0.5 text-amber-600">
                    <Flame className="h-3 w-3" /> COMBO ×{feedback.combo} 🔥
                  </span>
                )}
              </p>
            )}
          </div>
        )}
      </div>
    </GameStageShell>
  );
}