import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useGameAccessGate } from "@/hooks/useGameAccessGate";
import { useGameResultSave } from "@/hooks/useGameResultSave";
import { useMobileGameViewport } from "@/hooks/useMobileGameViewport";
import {
  TOPIK_MAX_SCORE,
  TOPIK_POINTS_PER_QUESTION,
  buildTopikRound,
  computeTopikScore,
  computeTopikTypeAccuracies,
  formatTopikClock,
  getTopikLevel,
  judgeTopikAnswer,
  shuffleTokens,
  topikTypeLabel,
} from "@/lib/topikGameUtils";
import GameStageShell from "@/components/games/GameStageShell";
import { useGameTutorial } from "@/hooks/useGameTutorial";
import { TOPIK_TYPES } from "@/data/koreanTopikQuestions";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock3,
  Loader2,
  RotateCcw,
  Timer,
  XCircle,
} from "lucide-react";
import { GAME_DISPLAY_LABELS } from "@/lib/wrongAnswerNotebook";
import { WrongNotebookRecorder } from "@/components/games/WrongAnswerNotebook";
import ResultCelebration from "@/components/games/ResultCelebration";

function makeId() {
  try {
    return `tpk_${crypto.randomUUID()}`;
  } catch {
    return `tpk_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  }
}

/**
 * 📝 TOPIK I·II 실전 게임 러너
 * - 한 판 = 10문항 · 문항당 10점 · 100점 만점
 * - 유형: 어휘·문법 / 빈칸 / 순서 배열 / 중심 생각 / 내용 일치 (유형마다 2문항)
 * - 문항마다 제한 시간(TOPIK I 35초 · TOPIK II 45초). 시간이 다 되면 자동으로 오답 처리된다.
 * - 답을 고르면 바로 해설이 열리고 '다음 문제'로 넘어간다(해설을 읽을 시간을 준다).
 * - 결과 화면에서 유형별 정확도·문항별 해설을 보고, 틀린 문항만 다시 풀 수 있다(오답 복습).
 */
export default function TopikGameRunner({ level = "topik1" }) {
  const navigate = useNavigate();
  const levelMeta = useMemo(() => getTopikLevel(level), [level]);
  const gate = useGameAccessGate("topik_exam");
  const { isAuthenticated, saveState, saveResult } = useGameResultSave();
  useMobileGameViewport();

  const [phase, setPhase] = useState("gate"); // gate | playing | result
  // 🎮 인터랙티브 튜토리얼 — 첫 문제가 뜰 때(phase=playing) 처음 1번 자동 표시 · [?] 다시보기
  const tutorial = useGameTutorial("topik_exam", { ready: phase === "playing" });
  const [round, setRound] = useState([]);
  const [index, setIndex] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const [records, setRecords] = useState([]);
  const [selected, setSelected] = useState("");
  const [pickedTokens, setPickedTokens] = useState([]);
  const [tokenOrder, setTokenOrder] = useState([]);
  const [timeLeft, setTimeLeft] = useState(levelMeta.secondsPerQuestion);
  const [totalElapsed, setTotalElapsed] = useState(0);
  const [isReview, setIsReview] = useState(false);
  const [firstRoundRecords, setFirstRoundRecords] = useState([]);

  const startedAtRef = useRef(null);
  const questionStartRef = useRef(0);
  const recordsRef = useRef([]);
  const savedRef = useRef(false);
  const sessionIdRef = useRef(makeId());
  recordsRef.current = records;

  const current = phase === "playing" ? round[index] : null;
  const correctCount = records.filter((r) => r.isCorrect).length;
  const score = computeTopikScore(correctCount);

  const resetQuestionState = useCallback(() => {
    setFeedback(null);
    setSelected("");
    setPickedTokens([]);
    setTimeLeft(levelMeta.secondsPerQuestion);
    questionStartRef.current = Date.now();
  }, [levelMeta.secondsPerQuestion]);

  const startRound = useCallback(
    (questions) => {
      setRound(questions);
      setIndex(0);
      setRecords([]);
      resetQuestionState();
      setPhase("playing");
    },
    [resetQuestionState]
  );

  const startFreshRound = useCallback(() => {
    const questions = buildTopikRound(levelMeta.id);
    if (questions.length === 0) return;
    setIsReview(false);
    setFirstRoundRecords([]);
    startedAtRef.current = new Date().toISOString();
    savedRef.current = false;
    sessionIdRef.current = makeId();
    setTotalElapsed(0);
    startRound(questions);
  }, [levelMeta.id, startRound]);

  const startWrongReview = useCallback(() => {
    const wrongIds = records.filter((r) => !r.isCorrect && r.questionId).map((r) => r.questionId);
    const questions = round.filter((q) => wrongIds.includes(q.id));
    if (questions.length === 0) return;
    setFirstRoundRecords(records);
    setIsReview(true);
    startRound(questions);
  }, [records, round, startRound]);

  // 접근 게이트 — 게스트 체험 5판 / 회원은 프로필 완성 여부를 서버에서 확인한다.
  useEffect(() => {
    if (gate.profileLoading) return;
    let cancelled = false;
    gate.requestStart(() => {
      if (cancelled) return;
      gate.clearBlock();
      startFreshRound();
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gate.profileLoading, levelMeta.id]);

  // 순서 배열: 문제가 바뀔 때마다 단어 칩을 새로 섞는다.
  useEffect(() => {
    if (!current || current.type !== "order") {
      setTokenOrder([]);
      return;
    }
    setTokenOrder(shuffleTokens(current.tokens));
  }, [current]);

  const pushRecord = useCallback(
    (question, userAnswerText, isCorrect, answerStatus) => {
      const timeSpentSeconds = Math.max(0, (Date.now() - questionStartRef.current) / 1000);
      const record = {
        questionIndex: index,
        questionId: question.id,
        type: question.type,
        prompt: question.question,
        userAnswer: userAnswerText,
        correctAnswer: question.answer,
        isCorrect,
        answerStatus,
        errorType: isCorrect ? "none" : answerStatus === "timeout" ? "timeout" : "wrong_answer",
        explanation: question.why,
        points: isCorrect ? TOPIK_POINTS_PER_QUESTION : 0,
        maxPoints: TOPIK_POINTS_PER_QUESTION,
        timeSpentSeconds,
        answeredAt: new Date().toISOString(),
        errorDetail: `TOPIK 유형: ${topikTypeLabel(question.type)}`,
      };
      setRecords((prev) => [...prev, record]);
      setFeedback({
        isCorrect,
        answerStatus,
        correctAnswer: question.answer,
        why: question.why,
      });
    },
    [index]
  );

  const answerChoice = useCallback(
    (option) => {
      if (!current || feedback) return;
      const judgment = judgeTopikAnswer(current, option);
      setSelected(option);
      pushRecord(current, option, judgment.isCorrect, "answered");
    },
    [current, feedback, pushRecord]
  );

  const submitOrder = useCallback(() => {
    if (!current || feedback) return;
    if (pickedTokens.length !== (current.tokens || []).length) return;
    // pickedTokens 는 화면에 보이는 칩의 인덱스이므로 실제 단어로 바꿔서 채점한다.
    const arranged = pickedTokens.map((i) => tokenOrder[i]);
    const judgment = judgeTopikAnswer(current, arranged);
    pushRecord(current, arranged.join(" "), judgment.isCorrect, "answered");
  }, [current, feedback, pickedTokens, tokenOrder, pushRecord]);

  // 제한 시간 — 오답 복습에서는 시간을 재지 않는다.
  // 🎮 튜토리얼이 열린 동안에는 문제 타이머를 멈춘다(닫힌 뒤 남은 시간부터).
  useEffect(() => {
    if (phase !== "playing" || feedback || isReview) return undefined;
    if (tutorial.open) return undefined;
    const id = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
      setTotalElapsed((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [phase, index, feedback, isReview, levelMeta.secondsPerQuestion, tutorial.open]);

  // 시간 초과 — 자동 오답 처리(해설은 그대로 보여 준다).
  useEffect(() => {
    if (phase !== "playing" || isReview || feedback || !current) return;
    if (timeLeft > 0) return;
    pushRecord(current, "", false, "timeout");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, phase, isReview, feedback, current]);

  const goNext = useCallback(() => {
    if (!feedback) return;
    if (index < round.length - 1) {
      setIndex((v) => v + 1);
      resetQuestionState();
      return;
    }
    const finalRecords = recordsRef.current;
    const finalCorrect = finalRecords.filter((r) => r.isCorrect).length;
    if (!isReview && !savedRef.current) {
      savedRef.current = true;
      saveResult({
        gameType: "topik_exam",
        difficulty: levelMeta.id,
        language: "korean",
        totalQuestions: finalRecords.length,
        score: computeTopikScore(finalCorrect),
        correctCount: finalCorrect,
        wrongCount: finalRecords.length - finalCorrect,
        startedAt: startedAtRef.current,
        endedAt: new Date().toISOString(),
        clientSessionId: sessionIdRef.current,
        clientLearningSessionId: sessionIdRef.current,
        answerRecords: finalRecords,
      });
    }
    setPhase("result");
  }, [feedback, index, round.length, resetQuestionState, isReview, levelMeta.id, saveResult]);

  // ===== 차단 안내 =====
  if (phase === "gate" && gate.blockReason) {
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
              : "TOPIK 실전 게임은 회원 전용이에요. 로그인하고 도전해 보세요!"}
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

  // ===== 결과 화면 =====
  if (phase === "result") {
    const typeAcc = computeTopikTypeAccuracies(records);
    const wrongCount = records.length - correctCount;
    const accuracy = records.length > 0 ? Math.round((correctCount / records.length) * 100) : 0;
    const wrongQuestions = records.filter((r) => !r.isCorrect);
    const gradeHint =
      score >= 90
        ? "아주 잘했어요! 실전에서도 충분히 해낼 수 있어요."
        : score >= 70
        ? "좋아요! 틀린 유형만 다시 풀면 더 올라가요."
        : score >= 40
        ? "기본은 잡혔어요. 해설을 읽고 한 판 더 도전해 보세요."
        : "괜찮아요. 해설을 먼저 읽고 오답 복습부터 해 봐요.";

    return (
      <div className="min-h-screen bg-slate-50 pb-16">
        <WrongNotebookRecorder records={records} gameType="topik_exam" />
        <div className="mx-auto w-full max-w-2xl px-4 py-10">
          <div className="text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-100">
              <CheckCircle2 className="h-7 w-7 text-violet-600" />
            </div>
            <h1 className="mt-4 text-2xl font-black text-slate-800 md:text-3xl">
              {isReview ? "오답 복습 완료!" : "TOPIK 실전 완료!"}
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              {levelMeta.label} · {records.length}문제 · 문제당 {TOPIK_POINTS_PER_QUESTION}점
            </p>
          </div>

          <div className="mt-6 rounded-2xl border-2 border-violet-100 bg-violet-50 p-6 text-center">
            <p className="text-xs font-bold text-violet-500">{isReview ? "다시 푼 결과" : "총 점수"}</p>
            <p className="mt-1 text-5xl font-black tabular-nums text-violet-700">
              {isReview ? correctCount : score}
              <span className="ml-1 text-lg font-bold text-violet-400">
                {isReview ? `/ ${records.length}` : `/ ${TOPIK_MAX_SCORE}`}
              </span>
            </p>
            <p className="mt-2 text-sm font-medium text-slate-600">정확도 {accuracy}%</p>
              <ResultCelebration gameKey="topik_exam" accuracy={accuracy} score={isReview ? correctCount : score} />
            {!isReview && (
              <p className="mt-3 inline-block rounded-full bg-white px-3 py-1 text-xs font-bold text-violet-600">
                {gradeHint}
              </p>
            )}
          </div>

          <div className={`mt-4 grid gap-3 ${isReview ? "grid-cols-2" : "grid-cols-3"}`}>
            <div className="rounded-xl bg-white p-3 text-center shadow-sm">
              <p className="text-xs font-medium text-slate-500">정답</p>
              <p className="mt-1 text-xl font-black tabular-nums text-emerald-600">
                {correctCount} / {records.length}
              </p>
            </div>
            <div className="rounded-xl bg-white p-3 text-center shadow-sm">
              <p className="text-xs font-medium text-slate-500">오답</p>
              <p className="mt-1 text-xl font-black tabular-nums text-red-600">
                {wrongCount} / {records.length}
              </p>
            </div>
            {!isReview && (
              <div className="rounded-xl bg-white p-3 text-center shadow-sm">
                <p className="text-xs font-medium text-slate-500">푼 시간</p>
                <p className="mt-1 text-xl font-black tabular-nums text-slate-700">
                  {formatTopikClock(totalElapsed)}
                </p>
              </div>
            )}
          </div>

          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-sm font-bold text-slate-700">유형별 정확도</p>
            <div className="mt-3 space-y-2">
              {TOPIK_TYPES.map((type) => {
                const stat = typeAcc[type] || { correct: 0, total: 0, accuracy: 0 };
                if (!stat.total) return null;
                return (
                  <div key={type} className="flex items-center gap-3">
                    <span className="w-20 shrink-0 text-sm font-medium text-slate-600">
                      {topikTypeLabel(type)}
                    </span>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          stat.accuracy >= 60
                            ? "bg-emerald-400"
                            : stat.accuracy > 0
                            ? "bg-amber-400"
                            : "bg-slate-200"
                        }`}
                        style={{ width: `${stat.accuracy}%` }}
                      />
                    </div>
                    <span className="w-16 shrink-0 text-right text-xs font-bold tabular-nums text-slate-600">
                      {stat.correct}/{stat.total} · {stat.accuracy}%
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {!isReview && (isAuthenticated ? (
            <div className="mt-5 text-center">
              {saveState === "saving" && (
                <p className="text-sm font-medium text-slate-500">점수를 저장하고 있습니다…</p>
              )}
              {saveState === "saved" && (
                <p className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-600">
                  <CheckCircle2 className="h-4 w-4" /> 학습 기록과 누적 점수에 저장되었습니다!
                </p>
              )}
              {saveState === "error" && (
                <p className="text-sm font-bold text-red-500">저장에 실패했습니다. 잠시 후 다시 시도해 주세요.</p>
              )}
            </div>
          ) : (
            <div className="mt-5 rounded-2xl border-2 border-amber-200 bg-amber-50 p-5 text-center">
              <p className="text-sm font-bold text-amber-800">로그인하고 점수를 저장해 보세요!</p>
              <div className="mt-3 flex flex-col justify-center gap-2 sm:flex-row">
                <Link to="/register">
                  <Button className="w-full rounded-xl bg-amber-500 px-6 font-bold text-white hover:bg-amber-600 sm:w-auto">
                    회원가입하고 점수 저장
                  </Button>
                </Link>
                <Link to="/login">
                  <Button variant="outline" className="w-full rounded-xl px-6 sm:w-auto">
                    로그인
                  </Button>
                </Link>
              </div>
            </div>
          ))}

          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            {wrongQuestions.length > 0 && !isReview && (
              <Button
                onClick={startWrongReview}
                className="rounded-xl bg-amber-500 px-6 font-bold text-white hover:bg-amber-600"
              >
                <RotateCcw className="mr-2 h-4 w-4" />
                오답만 다시 풀기 ({wrongQuestions.length})
              </Button>
            )}
            <Button
              onClick={startFreshRound}
              className="rounded-xl bg-violet-600 px-6 font-bold text-white hover:bg-violet-700"
            >
              <Timer className="mr-2 h-4 w-4" /> 다시 플레이
            </Button>
            <Button variant="outline" onClick={() => navigate("/topik-game")} className="rounded-xl px-6">
              급수 바꾸기
            </Button>
          </div>

          {isReview && firstRoundRecords.length > 0 && (
            <div className="mt-4 text-center">
              <Button
                variant="outline"
                className="rounded-xl"
                onClick={() => {
                  setRecords(firstRoundRecords);
                  setFirstRoundRecords([]);
                  setIsReview(false);
                  setPhase("result");
                }}
              >
                첫 판 결과로 돌아가기
              </Button>
            </div>
          )}

          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-sm font-bold text-slate-700">문항별 결과 · 해설</p>
            <div className="mt-2 space-y-2">
              {records.map((r, i) => (
                <div
                  key={`${r.questionId}-${i}`}
                  className={`rounded-xl px-3 py-2.5 text-xs ${
                    r.isCorrect ? "bg-emerald-50 text-emerald-900" : "bg-red-50 text-red-900"
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {r.isCorrect ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="break-keep font-bold" dir="auto">
                        {i + 1}. [{topikTypeLabel(r.type)}] {r.prompt}
                      </p>
                      {!r.isCorrect && (
                        <p className="mt-1 break-keep" dir="auto">
                          {r.answerStatus === "timeout"
                            ? "시간이 다 되어 오답 처리되었어요."
                            : `내 답: ${r.userAnswer || "-"}`}
                          {" · "}
                          <b>정답: {r.correctAnswer}</b>
                        </p>
                      )}
                      <p className="mt-1 break-keep leading-relaxed text-slate-600" dir="auto">
                        {r.explanation}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!current) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <Loader2 className="h-8 w-8 animate-spin text-violet-500" />
      </div>
    );
  }

  // ===== 플레이 화면 =====
  const questionNumber = index + 1;
  const isLast = index === round.length - 1;
  const timeRatio = Math.max(0, Math.min(1, timeLeft / levelMeta.secondsPerQuestion));
  const urgent = timeLeft <= 10 && !feedback;
  const isOrder = current.type === "order";
  const orderTokens = tokenOrder.length ? tokenOrder : current.tokens || [];
  const remainingTokens = orderTokens
    .map((_, i) => i)
    .filter((i) => !pickedTokens.includes(i));

  return (
    <GameStageShell
      className="game-viewport-shell"
      variant="frame"
      gameCode="topik_exam"
      gameName={GAME_DISPLAY_LABELS.topik_exam}
      levelLabel={levelMeta?.shortLabel || ""}
      tutorial={tutorial}
    >
      <div className="game-mobile-content game-viewport-inner mx-auto flex w-full max-w-2xl flex-col px-3 pb-6">
        {/* 헤더 */}
        <div className="game-compact-header flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate("/topik-game")}
              aria-label="나가기"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div>
              <p className="text-xs font-black text-slate-800">📝 TOPIK 실전</p>
              <p className="text-[10px] text-slate-500">
                {levelMeta.label}
                {isReview ? " · 오답 복습" : ""}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {!isReview && (
              <span
                data-tutorial="tp-timer"
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-black tabular-nums ${
                  urgent ? "bg-red-100 text-red-600" : "bg-slate-200 text-slate-600"
                }`}
              >
                <Clock3 className="h-3 w-3" />
                {timeLeft}초
              </span>
            )}
            <span className="rounded-full bg-violet-100 px-2.5 py-1 text-[11px] font-black tabular-nums text-violet-700">
              {score}점
            </span>
          </div>
        </div>

        {/* 진행 + 타이머 */}
        <div className="game-progress mt-2">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
            <span>
              문제 {questionNumber} / {round.length}
            </span>
            <span className="rounded-full bg-slate-800 px-3 py-1 text-[10px] font-black text-white">
              {topikTypeLabel(current.type)}
            </span>
          </div>
          <div className="mt-1.5 flex gap-1">
            {round.map((q, i) => (
              <span
                key={q.id}
                className={`h-1.5 flex-1 rounded-full ${
                  records[i]
                    ? records[i].isCorrect
                      ? "bg-emerald-400"
                      : "bg-red-300"
                    : i === index
                    ? "bg-violet-400"
                    : "bg-slate-100"
                }`}
              />
            ))}
          </div>
          {!isReview && (
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all duration-1000 ${
                  urgent ? "bg-red-400" : "bg-violet-400"
                }`}
                style={{ width: `${timeRatio * 100}%` }}
              />
            </div>
          )}
        </div>

        {/* 문제 */}
        <div className="game-problem-frame mt-3 flex-1 rounded-2xl border border-slate-100 bg-slate-50 p-4">
          <p className="break-keep text-[15px] font-bold leading-relaxed text-slate-800" dir="auto" data-tutorial="tp-question">
            {current.question}
          </p>
          {current.passage && (
            <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
              <p className="whitespace-pre-line break-keep text-sm leading-relaxed text-slate-700" dir="auto">
                {current.passage}
              </p>
            </div>
          )}

          {isOrder ? (
            <div className="mt-4" data-tutorial="tp-answer">
              {/* 정답 칸 */}
              <div className="min-h-[56px] rounded-xl border-2 border-dashed border-violet-200 bg-white p-2">
                {pickedTokens.length === 0 ? (
                  <p className="px-1 py-2 text-xs text-slate-400">
                    단어를 차례대로 누르면 이곳에 문장이 만들어져요.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {pickedTokens.map((tokenIndex, slot) => (
                      <button
                        key={`${tokenIndex}-${slot}`}
                        type="button"
                        disabled={!!feedback}
                        onClick={() => setPickedTokens((prev) => prev.filter((_, i) => i !== slot))}
                        className={`rounded-lg border-2 px-2.5 py-1.5 text-sm font-bold ${
                          feedback
                            ? "border-slate-200 bg-slate-100 text-slate-500"
                            : "border-violet-300 bg-violet-50 text-violet-700 hover:bg-violet-100"
                        }`}
                        dir="auto"
                      >
                        {orderTokens[tokenIndex]}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* 남은 칩 */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {remainingTokens.map((tokenIndex) => (
                  <button
                    key={tokenIndex}
                    type="button"
                    disabled={!!feedback}
                    onClick={() => setPickedTokens((prev) => [...prev, tokenIndex])}
                    className="rounded-lg border-2 border-slate-200 bg-white px-2.5 py-1.5 text-sm font-bold text-slate-800 transition hover:border-violet-400 hover:bg-violet-50 disabled:opacity-50"
                    dir="auto"
                  >
                    {orderTokens[tokenIndex]}
                  </button>
                ))}
              </div>

              {!feedback && (
                <div className="mt-3 flex gap-2">
                  <Button
                    onClick={() => setPickedTokens([])}
                    variant="outline"
                    className="h-10 flex-1 rounded-xl text-sm"
                    disabled={pickedTokens.length === 0}
                  >
                    처음부터
                  </Button>
                  <Button
                    onClick={submitOrder}
                    disabled={pickedTokens.length !== (current.tokens || []).length}
                    className="h-10 flex-[2] rounded-xl bg-violet-600 text-sm font-bold text-white hover:bg-violet-700"
                  >
                    정답 확인
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-4 space-y-2" data-tutorial="tp-answer">
              {(current.options || []).map((option, i) => {
                const isPicked = selected === option;
                const isRight = feedback && option === feedback.correctAnswer;
                return (
                  <button
                    key={`${option}-${i}`}
                    type="button"
                    disabled={!!feedback}
                    onClick={() => answerChoice(option)}
                    dir="auto"
                    className={`w-full rounded-xl border-2 p-3 text-left text-sm font-medium leading-relaxed transition ${
                      feedback
                        ? isRight
                          ? "border-emerald-400 bg-emerald-50 text-emerald-900"
                          : isPicked
                          ? "border-red-400 bg-red-50 text-red-900"
                          : "border-slate-200 bg-white text-slate-400"
                        : "border-slate-200 bg-white text-slate-800 hover:border-violet-400 hover:bg-violet-50"
                    }`}
                  >
                    <span className="mr-2 font-bold text-slate-400">{i + 1}.</span>
                    {option}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 피드백 + 해설 */}
        {feedback && (
          <div
            className={`game-feedback mt-3 rounded-2xl p-4 ${
              feedback.isCorrect ? "bg-emerald-50 text-emerald-900" : "bg-red-50 text-red-900"
            }`}
          >
            <p className="text-base font-black">
              {feedback.isCorrect
                ? "✅ 정답입니다!"
                : feedback.answerStatus === "timeout"
                ? "⏰ 시간이 다 되었어요"
                : "❌ 오답입니다"}
            </p>
            <p className="mt-1 break-keep text-sm font-bold" dir="auto">
              정답: {feedback.correctAnswer}
            </p>
            <p className="mt-2 break-keep text-[13px] leading-relaxed text-slate-700" dir="auto">
              {feedback.why}
            </p>
            <div className="mt-3 flex justify-end">
              <Button
                onClick={goNext}
                className={`h-10 rounded-xl px-5 text-sm font-bold ${
                  feedback.isCorrect
                    ? "bg-emerald-600 text-white hover:bg-emerald-700"
                    : "bg-red-500 text-white hover:bg-red-600"
                }`}
              >
                {isLast ? "결과 보기" : "다음 문제"}
                <ArrowRight className="ml-1.5 h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </GameStageShell>
  );
}
