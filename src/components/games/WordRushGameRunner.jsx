import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Loader2,
  Zap,
  Check,
  X,
  AlertTriangle,
  AlertCircle,
  HelpCircle,
  WifiOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  startWordRushSession,
  submitWordRushWord,
  resolveWordRushEntry,
  finishWordRushSession,
} from "@/services/wordRushService";
import WordRushResultScreen from "@/components/games/WordRushResultScreen";
import { useMobileGameViewport } from "@/hooks/useMobileGameViewport";
import GameStageShell from "@/components/games/GameStageShell";
import { GAME_DISPLAY_LABELS } from "@/lib/wrongAnswerNotebook";

const DURATION_SECONDS = 90;
const COUNTDOWN_FROM = 3;
const FINISH_MAX_RETRIES = 3;
const MAX_CONCURRENT_RESOLVES = 3;
const RESOLVE_WAIT_MAX_MS = 5000;
const RESOLVE_RETRY_MAX = 2; // 최초 1회 + 재시도 1회

function generateClientId(prefix) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * 단어 폭주 실시간 사전 판정 러너(서버 권위).
 * - 제출 → submitWordRushWord 즉시 판정(accepted/duplicate/rejected/checking).
 * - checking 은 파란색 항목 표시 후 입력칸 즉시 재사용. resolveWordRushEntry 백그라운드 호출(최대 3 동시).
 * - 사전 판정 결과 도착 시 해당 단어 항목만 갱신(다른 항목 덮어쓰기 없음).
 * - 90초 종료 → 진행 중 사전 요청 최대 5초 대기 → finishWordRushSession(서버 집계).
 * - 다시 하기 → 새 client_start_id, 새 세션, 이전 단어/결과 초기화. saveGameResult 호출 0회.
 */
export default function WordRushGameRunner({
  theme = "음식과 요리",
  difficulty = "beginner",
  backTo = "/games/start/word_rush",
}) {
  const [phase, setPhase] = useState("intro"); // intro|countdown|starting|playing|finishing|result|result_error|error
  const [countdown, setCountdown] = useState(COUNTDOWN_FROM);
  const [remaining, setRemaining] = useState(DURATION_SECONDS);
  const [input, setInput] = useState("");
  const [items, setItems] = useState([]); // { entry_id, submission_id, word, verdict, status }
  const [lastResult, setLastResult] = useState(null);
  const [resultData, setResultData] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);

  const inputRef = useRef(null);
  const timerRef = useRef(null);
  const countdownTimerRef = useRef(null);
  const clientStartIdRef = useRef(null);
  const sessionRef = useRef(null);
  const playStartedAtRef = useRef(null);
  const lastSubmitAtRef = useRef(null);
  const endedRef = useRef(false);
  const finishAttemptRef = useRef(0);
  const resolveQueueRef = useRef([]);
  const activeResolvesRef = useRef(0);
  const itemsRef = useRef([]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  // live stats from items
  const officialCount = items.filter((it) => it.verdict === "accepted" || it.verdict === "theme_accepted").length;
  const checkingCount = items.filter(
    (it) => it.verdict === "checking" || it.status === "pending"
  ).length;
  const duplicateCount = items.filter((it) => it.verdict === "duplicate_word").length;
  const rejectedCount = items.filter((it) => it.verdict === "rejected").length;

  let liveCombo = 0;
  let liveBestCombo = 0;
  for (const it of items) {
    if (it.verdict === "accepted" || it.verdict === "theme_accepted") {
      liveCombo += 1;
      if (liveCombo > liveBestCombo) liveBestCombo = liveCombo;
    } else {
      liveCombo = 0;
    }
  }

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    };
  }, []);

  useMobileGameViewport();

  const focusInput = () => {
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const resetState = () => {
    sessionRef.current = null;
    setRemaining(DURATION_SECONDS);
    setInput("");
    setItems([]);
    setLastResult(null);
    setResultData(null);
    setErrorMsg(null);
    endedRef.current = false;
    finishAttemptRef.current = 0;
    resolveQueueRef.current = [];
    activeResolvesRef.current = 0;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
  };

  const handleStart = () => {
    resetState();
    clientStartIdRef.current = generateClientId("wrs-cli");
    setPhase("countdown");
    setCountdown(COUNTDOWN_FROM);
    countdownTimerRef.current = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
          beginPlay();
          return 0;
        }
        return c - 1;
      });
    }, 1000);
  };

  const beginPlay = async () => {
    setPhase("starting");
    setErrorMsg(null);
    try {
      const res = await startWordRushSession({
        client_start_id: clientStartIdRef.current,
        theme,
        difficulty,
        language: "korean",
      });
      if (!res || res.ok === false) {
        setErrorMsg(res?.error || "start_failed");
        setPhase("error");
        return;
      }
      sessionRef.current = res;
      playStartedAtRef.current = Date.parse(res.started_at) || Date.now();
      lastSubmitAtRef.current = playStartedAtRef.current;
      endedRef.current = false;
      setRemaining(DURATION_SECONDS);
      setPhase("playing");
      focusInput();
      timerRef.current = setInterval(() => {
        const end = playStartedAtRef.current + DURATION_SECONDS * 1000;
        const rem = Math.max(0, end - Date.now());
        setRemaining(Math.ceil(rem / 1000));
        if (rem <= 0) finishGame();
      }, 200);
    } catch {
      setErrorMsg("start_failed");
      setPhase("error");
    }
  };

  const finishGame = async () => {
    if (endedRef.current) return;
    endedRef.current = true;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setPhase("finishing");
    // 진행 중인 사전 요청이 끝날 때까지 최대 5초 대기
    await waitForResolves();
    finishAttemptRef.current = 0;
    await attemptFinish();
  };

  const waitForResolves = () => {
    const start = Date.now();
    return new Promise((resolve) => {
      const check = () => {
        if (activeResolvesRef.current <= 0 || Date.now() - start >= RESOLVE_WAIT_MAX_MS) {
          resolve();
          return;
        }
        setTimeout(check, 200);
      };
      check();
    });
  };

  const attemptFinish = async () => {
    const sid = sessionRef.current?.session_id;
    if (!sid) {
      setErrorMsg("finish_failed");
      setPhase("result_error");
      return;
    }
    try {
      const res = await finishWordRushSession({ session_id: sid });
      if (res && res.ok !== false) {
        setResultData(res);
        setPhase("result");
        return;
      }
      if (res && res.error === "session_still_active" && finishAttemptRef.current < FINISH_MAX_RETRIES - 1) {
        finishAttemptRef.current += 1;
        const wait = Number(res.retry_after_ms) || 1500;
        setTimeout(() => attemptFinish(), Math.min(wait, 3000));
        return;
      }
      setErrorMsg(res?.error || "finish_failed");
      setPhase("result_error");
    } catch {
      setErrorMsg("finish_failed");
      setPhase("result_error");
    }
  };

  const retryFinish = () => {
    setErrorMsg(null);
    setPhase("finishing");
    finishAttemptRef.current = 0;
    attemptFinish();
  };

  // ===== 제출(비동기, 입력칸 잠금 없음) =====

  const handleSubmit = (e) => {
    e?.preventDefault?.();
    if (phase !== "playing" || endedRef.current) return;
    const word = input.trim();
    if (!word) return;
    const submitAt = Date.now();
    const responseTimeMs = Math.max(0, submitAt - (lastSubmitAtRef.current || submitAt));
    const submissionId = generateClientId("wrs-sub");
    lastSubmitAtRef.current = submitAt;
    // 입력칸 즉시 초기화 + 포커스 유지(판정 대기 없이 다음 단어 입력 가능)
    setInput("");
    focusInput();
    doSubmit(submissionId, word, responseTimeMs);
  };

  const doSubmit = async (submissionId, word, responseTimeMs) => {
    const sid = sessionRef.current?.session_id;
    if (!sid) return;
    let res;
    try {
      res = await submitWordRushWord({
        session_id: sid,
        submission_id: submissionId,
        user_word: word,
        response_time_ms: responseTimeMs,
      });
    } catch {
      return; // 입력은 이미 초기화됨 — 조용히 무시
    }
    if (!res || res.ok === false) return;
    const verdict = res.verdict;
    if (verdict === "time_expired" || verdict === "session_closed") {
      finishGame();
      return;
    }
    const entryId = res.entry_id || "";
    setItems((prev) => [
      ...prev,
      {
        entry_id: entryId,
        submission_id: submissionId,
        word,
        verdict,
        status: res.status || "",
      },
    ]);
    setLastResult({ type: verdictToType(verdict), word });
    if (verdict === "checking" && entryId) {
      enqueueResolve(entryId, submissionId);
    }
  };

  // ===== 사전 판정 백그라운드(최대 3 동시, 대기열, 1회 재시도) =====

  const enqueueResolve = (entryId, submissionId) => {
    resolveQueueRef.current.push({ entry_id: entryId, submission_id: submissionId });
    pumpResolves();
  };

  const pumpResolves = () => {
    while (activeResolvesRef.current < MAX_CONCURRENT_RESOLVES && resolveQueueRef.current.length > 0) {
      const task = resolveQueueRef.current.shift();
      activeResolvesRef.current += 1;
      runResolve(task).finally(() => {
        activeResolvesRef.current -= 1;
        pumpResolves();
      });
    }
  };

  const runResolve = async (task) => {
    const sid = sessionRef.current?.session_id;
    if (!sid) return;
    for (let attempt = 0; attempt < RESOLVE_RETRY_MAX; attempt++) {
      try {
        const res = await resolveWordRushEntry({
          session_id: sid,
          entry_id: task.entry_id,
          submission_id: task.submission_id,
        });
        if (res && res.ok !== false) {
          updateItemVerdict(task.entry_id, res);
          return;
        }
      } catch {
        // 재시도 1회
      }
    }
    // 실패 시 항목은 checking 유지 — finish에서 unresolved로 분류
  };

  const updateItemVerdict = (entryId, res) => {
    if (!entryId || !res || !res.verdict) return;
    setItems((prev) =>
      prev.map((it) =>
        it.entry_id === entryId
          ? {
              ...it,
              verdict: res.verdict,
              status: res.status || it.status,
            }
          : it
      )
    );
    const found = itemsRef.current.find((it) => it.entry_id === entryId);
    setLastResult({ type: verdictToType(res.verdict), word: found?.word || "" });
  };

  // ===== 렌더 =====

  if (phase === "result") {
    return (
      <WordRushResultScreen
        result={resultData}
        onRetry={handleStart}
        onExit={() => {
          resetState();
          setPhase("intro");
        }}
      />
    );
  }

  if (phase === "result_error") {
    return (
      <div className="min-h-screen overflow-x-hidden bg-slate-50">
        <div className="mx-auto max-w-2xl px-4 py-10 md:py-16">
          <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center">
            <AlertCircle className="mx-auto h-10 w-10 text-red-500" />
            <h1 className="mt-4 text-xl font-bold text-slate-800">결과를 불러오지 못했습니다</h1>
            <p className="mt-2 text-sm text-slate-600">
              서버에서 최종 결과를 확인하는 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요.
            </p>
            <div className="mt-6 flex justify-center gap-2">
              <Button className="rounded-xl bg-blue-600 hover:bg-blue-700" onClick={retryFinish}>
                <Loader2 className="mr-2 h-4 w-4" />
                결과 다시 불러오기
              </Button>
              <Link to="/games/start/word_rush">
                <Button variant="outline" className="rounded-xl">
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  나가기
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className="min-h-screen overflow-x-hidden bg-slate-50">
        <div className="mx-auto max-w-2xl px-4 py-10 md:py-16">
          <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center">
            <AlertCircle className="mx-auto h-10 w-10 text-red-500" />
            <h1 className="mt-4 text-xl font-bold text-slate-800">게임을 시작할 수 없습니다</h1>
            <p className="mt-2 text-sm text-slate-600">
              {errorMsg === "no_active_batch"
                ? "음식과 요리 테마 교재가 아직 활성화되지 않았습니다. 관리자가 CSV를 업로드·활성화한 뒤 이용할 수 있습니다."
                : errorMsg === "no_theme_words"
                ? "해당 테마의 단어가 아직 없습니다. 관리자가 음식과 요리 단어를 활성화해야 합니다."
                : "잠시 후 다시 시도해 주세요."}
            </p>
            <div className="mt-6 flex justify-center gap-2">
              <Button variant="outline" className="rounded-xl" onClick={() => setPhase("intro")}>
                다시 시도
              </Button>
              <Link to="/games/start/word_rush">
                <Button variant="outline" className="rounded-xl">
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  나가기
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "countdown" || phase === "starting" || phase === "finishing") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          {phase === "starting" || phase === "finishing" ? (
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-blue-600" />
          ) : (
            <Zap className="mx-auto h-10 w-10 text-blue-600" />
          )}
          <p className="mt-4 text-4xl font-bold text-slate-800">
            {phase === "starting"
              ? "준비 중"
              : phase === "finishing"
              ? "남은 단어를 확인하고 있습니다"
              : countdown > 0
              ? countdown
              : "시작!"}
          </p>
          <p className="mt-2 text-sm text-slate-500">
            {phase === "finishing"
              ? "사전 확인이 끝나는 대로 결과를 표시합니다."
              : "잠시 후 90초 게임이 시작됩니다."}
          </p>
        </div>
      </div>
    );
  }

  if (phase === "playing") {
    const remainingPct = Math.max(0, Math.min(100, (remaining / DURATION_SECONDS) * 100));
    return (
    <GameStageShell
      className="game-viewport-shell"
      variant="frame"
      gameCode="word_rush"
      gameName={GAME_DISPLAY_LABELS.word_rush}
    >
        <div className="game-mobile-content mx-auto max-w-2xl px-4 py-6 md:py-8">
          <div className="game-mobile-meta flex items-center justify-between">
            <Link to={backTo}>
              <Button variant="outline" className="rounded-xl">
                <ArrowLeft className="mr-2 h-4 w-4" />
                나가기
              </Button>
            </Link>
            <span className="text-sm font-medium text-slate-500">단어 폭주 · 음식과 요리 · 초급자</span>
          </div>

          {/* 통계 */}
          <div className="mt-5 grid grid-cols-3 gap-2 md:grid-cols-6">
            <MiniStat label="남은 시간" value={`${remaining}초`} highlight />
            <MiniStat label="공식 기록" value={officialCount} tone="emerald" />
            <MiniStat label="사전 확인 중" value={checkingCount} tone="blue" />
            <MiniStat label="중복" value={duplicateCount} tone="amber" />
            <MiniStat label="입력 오류" value={rejectedCount} tone="red" />
            <MiniStat label="최고 콤보" value={`${liveBestCombo}`} />
          </div>

          {/* 타이머 바 */}
          <div className="game-mobile-secondary mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className={`h-full rounded-full transition-all ${remaining <= 10 ? "bg-red-500" : "bg-blue-500"}`}
              style={{ width: `${remainingPct}%` }}
            />
          </div>

          {/* 입력 — 판정 중에도 잠기지 않음 */}
          <form onSubmit={handleSubmit} className="game-mobile-input mt-5">
            <label className="text-xs font-medium text-slate-500">한국어 단어 입력 후 Enter</label>
            <div className="mt-2 flex gap-2">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={remaining <= 0}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                className="h-12 flex-1 rounded-xl border border-slate-200 bg-white px-4 text-lg text-slate-800 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:opacity-60"
                placeholder="단어를 입력하세요"
              />
              <Button
                type="submit"
                disabled={remaining <= 0 || !input.trim()}
                className="h-12 rounded-xl bg-blue-600 hover:bg-blue-700"
              >
                입력
              </Button>
            </div>
          </form>

          {/* 최근 결과 */}
          <div className="mt-4 min-h-[3.5rem]">
            {lastResult && <LastResultBanner result={lastResult} />}
          </div>

          {/* 입력한 단어 칩(최신순, 색상별) */}
          {items.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {[...items].reverse().map((it) => (
                <ItemChip key={it.submission_id} item={it} />
              ))}
            </div>
          )}

          <p className="mt-4 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-medium text-blue-700">
            등록되지 않은 단어는 국어사전과 테마를 자동 확인합니다. 확인 중에도 계속 입력할 수 있습니다. 관리자 테스트용이며 학습 이력에 저장되지 않습니다.
          </p>
        </div>
    </GameStageShell>
    );
  }

  // intro
  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <div className="mx-auto max-w-2xl px-4 py-8 md:py-12">
        <div className="flex items-center justify-between">
          <Link to={backTo}>
            <Button variant="outline" className="rounded-xl">
              <ArrowLeft className="mr-2 h-4 w-4" />
              나가기
            </Button>
          </Link>
          <span className="text-sm font-medium text-slate-500">단어 폭주</span>
        </div>

        <div className="mt-6 rounded-2xl border-2 border-blue-100 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-blue-100">
            <Zap className="h-8 w-8 text-blue-600" />
          </div>
          <h1 className="mt-5 text-2xl font-bold text-slate-800">단어 폭주 시작</h1>
          <p className="mt-3 break-keep text-sm text-slate-600">
            90초 동안 선택한 테마에 맞는 한국어 단어를 최대한 많이 입력합니다.
          </p>

          <dl className="mt-6 grid grid-cols-3 gap-2 text-center">
            <InfoItem label="테마" value="음식과 요리" />
            <InfoItem label="난이도" value="초급자" />
            <InfoItem label="제한시간" value="1분 30초" />
          </dl>

          <Button onClick={handleStart} className="mt-7 w-full rounded-xl bg-blue-600 py-4 text-base font-bold hover:bg-blue-700">
            <Zap className="mr-2 h-5 w-5" />
            게임 시작
          </Button>
          <p className="mt-3 text-xs text-slate-400">시작 버튼을 누르면 3초 카운트다운 후 90초 타이머가 시작됩니다.</p>
        </div>

        <p className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-center text-xs font-medium text-amber-700">
          현재 단어 폭주는 테스트 버전이며 학습 이력에는 저장되지 않습니다.
        </p>
      </div>
    </div>
  );
}

function verdictToType(verdict) {
  if (verdict === "accepted") return "accepted";
  if (verdict === "theme_accepted") return "theme_accepted";
  if (verdict === "duplicate_word") return "duplicate";
  if (verdict === "rejected") return "rejected";
  if (verdict === "checking") return "checking";
  if (verdict === "theme_rejected") return "theme_rejected";
  if (verdict === "theme_uncertain") return "theme_uncertain";
  if (verdict === "dictionary_not_found") return "not_found";
  if (verdict === "check_failed") return "check_failed";
  return "rejected";
}

function ItemChip({ item }) {
  const map = {
    accepted: "bg-emerald-100 text-emerald-700",
    theme_accepted: "bg-emerald-100 text-emerald-700",
    checking: "bg-blue-100 text-blue-700",
    theme_rejected: "bg-slate-200 text-slate-600",
    theme_uncertain: "bg-blue-100 text-blue-700",
    dictionary_not_found: "bg-red-100 text-red-700",
    duplicate_word: "bg-amber-100 text-amber-700",
    rejected: "bg-red-100 text-red-700",
    check_failed: "bg-slate-200 text-slate-500",
  };
  const cls = map[item.verdict] || map.rejected;
  const showSpinner = item.verdict === "checking" || item.status === "pending";
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${cls}`}>
      {showSpinner && <Loader2 className="h-3 w-3 animate-spin" />}
      {item.word}
    </span>
  );
}

function MiniStat({ label, value, highlight, tone }) {
  const base = highlight
    ? "border-blue-200 bg-blue-50"
    : tone === "emerald"
    ? "border-emerald-100 bg-emerald-50/60"
    : tone === "blue"
    ? "border-blue-100 bg-blue-50/60"
    : tone === "red"
    ? "border-red-100 bg-red-50/60"
    : tone === "amber"
    ? "border-amber-100 bg-amber-50/60"
    : "border-slate-200 bg-white";
  const text = tone === "red"
    ? "text-red-700"
    : tone === "amber"
    ? "text-amber-700"
    : tone === "emerald"
    ? "text-emerald-700"
    : tone === "blue"
    ? "text-blue-700"
    : highlight
    ? "text-blue-700"
    : "text-slate-800";
  return (
    <div className={`rounded-xl border p-2 text-center ${base}`}>
      <p className={`text-base font-bold ${text}`}>{value}</p>
      <p className="text-[10px] text-slate-500">{label}</p>
    </div>
  );
}

function InfoItem({ label, value }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-sm font-bold text-slate-800">{value}</p>
    </div>
  );
}

function LastResultBanner({ result }) {
  const T = {
    accepted: { cls: "bg-emerald-100 text-emerald-700", icon: Check, label: "인정" },
    theme_accepted: { cls: "bg-emerald-100 text-emerald-700", icon: Check, label: "인정" },
    duplicate: { cls: "bg-amber-100 text-amber-700", icon: AlertTriangle, label: "이미 입력한 단어" },
    rejected: { cls: "bg-red-100 text-red-700", icon: X, label: "잘못된 입력" },
    checking: { cls: "bg-blue-100 text-blue-700", icon: Loader2, label: "사전 확인 중", spin: true },
    theme_rejected: { cls: "bg-slate-200 text-slate-600", icon: X, label: "다른 테마의 단어" },
    theme_uncertain: { cls: "bg-blue-100 text-blue-700", icon: HelpCircle, label: "추가 확인이 필요한 단어" },
    not_found: { cls: "bg-red-100 text-red-700", icon: X, label: "사전에서 확인되지 않은 단어" },
    check_failed: { cls: "bg-slate-200 text-slate-500", icon: WifiOff, label: "사전 연결 문제로 확인하지 못했습니다" },
  };
  const t = T[result.type] || T.rejected;
  const Icon = t.icon;
  return (
    <div className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-bold ${t.cls}`}>
      <Icon className={`h-5 w-5 ${t.spin ? "animate-spin" : ""}`} />
      {t.label} · {result.word}
    </div>
  );
}