import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import WordMatchExitModal from "@/components/games/WordMatchExitModal";
import { useGameAccessGate } from "@/hooks/useGameAccessGate";
import { useGameResultSave } from "@/hooks/useGameResultSave";
import { useMobileGameViewport } from "@/hooks/useMobileGameViewport";
import {
  fetchWordPuzzle,
  judgeWordPuzzleWord,
  revealWordPuzzleWord,
  fetchWordPuzzleAnswerKeys,
  WORD_PUZZLE_TOTAL_WORDS,
  WORD_PUZZLE_POINTS_PER_WORD,
  WORD_PUZZLE_MAX_SCORE,
  WORD_PUZZLE_TOTAL_SECONDS,
} from "@/services/wordPuzzleService";
import GameStageShell from "@/components/games/GameStageShell";
import { useGameTutorial } from "@/hooks/useGameTutorial";
import WordPuzzleResultScreen from "@/components/games/WordPuzzleResultScreen";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eraser,
  Loader2,
  Timer,
  XCircle,
} from "lucide-react";
import { GAME_DISPLAY_LABELS } from "@/lib/wrongAnswerNotebook";
import { getLevelLabel } from "@/lib/levelLabels";

const SOLVED_FEEDBACK_MS = 900;
const WRONG_FLASH_MS = 650; // 오답 후 재입력 가능까지의 대기 (600~800ms)
const REVEAL_FEEDBACK_MS = 1500; // 패스·3회 오답 정답 공개 표시 시간 (1~1.5초)

function makeId() {
  try {
    return `wp_${crypto.randomUUID()}`;
  } catch {
    return `wp_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  }
}

function clientShuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function directionLabel(direction) {
  return direction === "across" ? "가로" : "세로";
}

/**
 * 릴레이(단어 DTO 10개) / 단판(퍼즐판 DTO 1개)을 공통 내부 모델로 정규화한다.
 * secret(answer_map)은 DTO에 절대 포함되지 않는다.
 */
export function normalizeWordPuzzleModel(questions) {
  const list = Array.isArray(questions) ? questions.filter(Boolean) : [];
  if (list.length === 0) return null;
  // 단판 — 퍼즐판 DTO 1개(words 배열 포함)
  if (Array.isArray(list[0].words) && list[0].words.length > 0) {
    const p = list[0];
    return {
      questionCode: String(p.question_code || ""),
      sourceBatchCode: String(p.source_batch_code || ""),
      puzzleId: String(p.puzzle_id || ""),
      category: String(p.category || ""),
      level: String(p.level || ""),
      gridRows: Number(p.grid_rows) || 0,
      gridCols: Number(p.grid_cols) || 0,
      blockedCells: Array.isArray(p.blocked_cells) ? p.blocked_cells : [],
      words: p.words.map((w) => ({
        word_no: Number(w.word_no),
        direction: String(w.direction),
        start_row: Number(w.start_row),
        start_col: Number(w.start_col),
        length: Number(w.length),
        clue: String(w.clue || ""),
        tile_pool: Array.isArray(w.tile_pool) ? w.tile_pool : null,
      })),
    };
  }
  // 릴레이 — 동일 퍼즐의 word DTO 10개
  const first = list[0];
  return {
    questionCode: String(first.question_code || ""),
    sourceBatchCode: String(first.source_batch_code || ""),
    puzzleId: String(first.puzzle_id || ""),
    category: String(first.category || ""),
    level: String(first.level || ""),
    gridRows: Number(first.grid_rows) || 0,
    gridCols: Number(first.grid_cols) || 0,
    blockedCells: Array.isArray(first.blocked_cells) ? first.blocked_cells : [],
    words: list
      .map((d) => ({
        word_no: Number(d.word_no),
        direction: String(d.direction),
        start_row: Number(d.start_row),
        start_col: Number(d.start_col),
        length: Number(d.length),
        clue: String(d.clue || ""),
        tile_pool: Array.isArray(d.tile_pool) ? d.tile_pool : null,
      }))
      .sort((a, b) => a.word_no - b.word_no),
  };
}

/** grid cell 모델 — key "r,c" → { row, col, wordNos, startNos } */
export function buildWordPuzzleGrid(model) {
  const cells = new Map();
  const starts = new Set();
  for (const w of model.words) {
    const startKey = `${w.start_row},${w.start_col}`;
    starts.add(startKey);
    for (let i = 0; i < w.length; i++) {
      const row = w.direction === "down" ? w.start_row + i : w.start_row;
      const col = w.direction === "across" ? w.start_col + i : w.start_col;
      const key = `${row},${col}`;
      if (!cells.has(key)) cells.set(key, { row, col, wordNos: [] });
      cells.get(key).wordNos.push(w.word_no);
    }
  }
  const wordCells = {};
  for (const w of model.words) {
    const keys = [];
    for (let i = 0; i < w.length; i++) {
      const row = w.direction === "down" ? w.start_row + i : w.start_row;
      const col = w.direction === "across" ? w.start_col + i : w.start_col;
      keys.push(`${row},${col}`);
    }
    wordCells[w.word_no] = keys;
  }
  return { cells, starts, wordCells };
}

/**
 * 낱말 퍼즐(word_puzzle) 게임 러너.
 * - 1게임 = 퍼즐판 1개, 10단어. 단어당 10점, 최대 100점.
 * - beginner: 글자 조각 선택/탭/드래그로 빈칸 채우기. 모두 채우면 자동 판정.
 * - intermediate_advanced: 번호·힌트 클릭 → 직접 타이핑.
 * - 맞으면 초록 O(글자 공개) / 틀리면 빨간 X(초기화).
 * - 전체 타이머(300초) — 시간 종료 시 미완료 단어는 timeout 기록.
 * - 판정은 judgeWordPuzzleAnswer Backend Function(서버 권위)만 사용한다.
 * - 릴레이 모드: questionsOverride(계획의 word DTO 10개)로 실행하고 완료 시 onRelayComplete 호출.
 */
export default function WordPuzzleGameRunner({
  difficulty = "beginner",
  executionMode = "single",
  questionsOverride = null,
  onRelayComplete,
}) {
  const isRelay = executionMode === "relay";
  const isBeginner = difficulty === "beginner";
  const navigate = useNavigate();
  const gate = useGameAccessGate("word_puzzle");
  const { isAuthenticated, saveState, saveResult } = useGameResultSave();
  // 모바일 키보드 감지(visualViewport 기반) — 집중 입력 모드 전환용
  const mobileViewport = useMobileGameViewport();

  // 이탈 확인 모달 — null | "back" | "quit"
  const [exitModal, setExitModal] = useState(null);

  const [phase, setPhase] = useState(isRelay ? "loading" : "gate"); // gate | loading | blocked | error | playing | result
  const [errorDetail, setErrorDetail] = useState("");
  const [model, setModel] = useState(null);
  // 🎮 인터랙티브 튜토리얼 — 퍼즐이 뜨고 있을 때(playing && model) 처음 1번 자동 표시 · [?] 다시보기
  const tutorial = useGameTutorial("word_puzzle", { ready: phase === "playing" && Boolean(model) });
  const [solvedWordNos, setSolvedWordNos] = useState([]);
  const [revealedLetters, setRevealedLetters] = useState({}); // key "r,c" → 글자
  const [activeWordNo, setActiveWordNo] = useState(null);
  const [cellInput, setCellInput] = useState({}); // 활성 단어의 key → 글자 (beginner)
  const [typedAnswer, setTypedAnswer] = useState(""); // 활성 단어 입력값 (중·고급)
  const [mistakes, setMistakes] = useState(0);
  const [judging, setJudging] = useState(false);
  const [feedback, setFeedback] = useState(null); // { type: "solved" | "wrong" | "judge_error" | "timeout", wordNo, judgeError } | null
  const [timeLeft, setTimeLeft] = useState(WORD_PUZZLE_TOTAL_SECONDS);
  const [answerKey, setAnswerKey] = useState(null);
  const [answerKeyLoading, setAnswerKeyLoading] = useState(false);
  const [revealedWords, setRevealedWords] = useState({}); // word_no → 공개된 정답 (패스·3회 오답)

  const recordsRef = useRef([]);
  const mistakesByWordRef = useRef({}); // word_no → 실수 횟수
  const wordStartRef = useRef({}); // word_no → 시작 시각
  const startedAtRef = useRef(null);
  const savedRef = useRef(false);
  const timerRef = useRef(null);
  const feedbackTimerRef = useRef(null);
  const sessionIdRef = useRef(makeId());
  const lastSavePayloadRef = useRef(null);
  const finishingRef = useRef(false);
  const judgingRef = useRef(false); // 서버 판정 동기 잠금 — 중복 판정 호출 차단
  const autoMoveTimerRef = useRef(null); // 정답 후 자동 이동 타이머 — 사용자 명시 선택 시 취소된다
  const solvedWordNosRef = useRef([]); // 완료 단어 동기 집합 — 완료 단어 재판정 차단
  const revealedWordsRef = useRef({}); // 패스·3회 오답으로 공개·잠긴 단어 — word_no → 정답
  const inputRef = useRef(null); // 중·고급 정답 입력 자동 포커스용

  const solvedCount = solvedWordNos.length;
  // 모바일 중·고급 집중 입력 모드 — 키보드 열림 시 퍼즐판+현재 문제+입력창 동시 표시
  const compactTyping =
    !isBeginner && phase === "playing" && mobileViewport.keyboardOpen;
  const revealedCount = Object.keys(revealedWords).length;
  const doneCount = solvedCount + revealedCount;
  const activeWord = useMemo(
    () => (model && activeWordNo ? model.words.find((w) => w.word_no === activeWordNo) : null),
    [model, activeWordNo]
  );

  // ===== 타이머 =====
  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // ===== 단어 기록 build =====
  const buildRecord = useCallback(
    (word, { answerStatus, userAnswer, isCorrect, explanationExtra }) => {
      const timeSpentSeconds = Math.max(0, (Date.now() - (wordStartRef.current[word.word_no] || Date.now())) / 1000);
      return {
        questionIndex: word.word_no - 1,
        prompt: `${directionLabel(word.direction)} ${word.word_no}번 · ${word.clue}`,
        userAnswer: userAnswer || "",
        correctAnswer: "", // 정답은 서버 재판정이 secret answer_map으로 채운다
        isCorrect,
        answerStatus,
        errorType: isCorrect ? "none" : answerStatus === "timeout" ? "timeout" : "wrong_answer",
        explanation:
          explanationExtra ||
          (isCorrect
            ? `${directionLabel(word.direction)} ${word.word_no}번 정답 · 오답 시도 ${mistakesByWordRef.current[word.word_no] || 0}회`
            : answerStatus === "timeout"
            ? `${directionLabel(word.direction)} ${word.word_no}번 미완료 · 시간 종료`
            : `${directionLabel(word.direction)} ${word.word_no}번 오답 · 오답 시도 ${mistakesByWordRef.current[word.word_no] || 0}회`),
        points: isCorrect ? WORD_PUZZLE_POINTS_PER_WORD : 0,
        maxPoints: WORD_PUZZLE_POINTS_PER_WORD,
        timeSpentSeconds,
        answeredAt: new Date().toISOString(),
        questionCode: model?.questionCode || "",
        sourceBatchCode: model?.sourceBatchCode || "",
        wordNo: word.word_no,
        category: model?.category || "",
        mistakes: mistakesByWordRef.current[word.word_no] || 0,
      };
    },
    [model]
  );

  // ===== 게임 종료 =====
  const finishGame = useCallback(
    (finalRecords) => {
      if (finishingRef.current) return;
      finishingRef.current = true;
      stopTimer();
      const solved = finalRecords.filter((r) => r.isCorrect).length;
      const score = solved * WORD_PUZZLE_POINTS_PER_WORD;
      if (isRelay) {
        // 릴레이 — 공통 계약: 문제당 10점(correct×10), 최대 100점. word_puzzle은 별도 환산이 없다.
        const relayAnswers = finalRecords.map((r, i) => ({
          question_code: r.questionCode,
          question_index: i + 1,
          user_answer: r.userAnswer,
          correct_answer: "", // 정답은 결과 화면용 answer key에서만 제공
          is_correct: r.isCorrect,
          points_earned: r.points,
          response_time_ms: Math.round((r.timeSpentSeconds || 0) * 1000),
          explanation: r.explanation,
          public_question_snapshot: {
            question_code: r.questionCode,
            category: r.category,
            word_no: r.wordNo,
            direction: null,
            clue: r.prompt,
            length: null,
          },
        }));
        onRelayComplete?.({
          game_type: "word_puzzle",
          question_count: finalRecords.length,
          correct_count: solved,
          wrong_count: finalRecords.length - solved,
          score,
          max_score: WORD_PUZZLE_MAX_SCORE,
          duration_ms: Math.max(
            0,
            new Date().getTime() - new Date(startedAtRef.current || new Date()).getTime()
          ),
          answers: relayAnswers,
        });
        return;
      }
      lastSavePayloadRef.current = {
        gameType: "word_puzzle",
        difficulty,
        language: "korean",
        totalQuestions: WORD_PUZZLE_TOTAL_WORDS,
        score,
        correctCount: solved,
        wrongCount: WORD_PUZZLE_TOTAL_WORDS - solved,
        startedAt: startedAtRef.current,
        endedAt: new Date().toISOString(),
        clientSessionId: sessionIdRef.current,
        clientLearningSessionId: sessionIdRef.current,
        answerRecords: finalRecords,
      };
      if (!savedRef.current && isAuthenticated) {
        savedRef.current = true;
        saveResult(lastSavePayloadRef.current);
      }
      // 결과 화면용 정답 key 로드 (게임 종료 후에만)
      setAnswerKeyLoading(true);
      fetchWordPuzzleAnswerKeys(
        Array.from(new Set(finalRecords.map((r) => r.questionCode).filter(Boolean)))
      )
        .then((res) => {
          if (res.ok) setAnswerKey(res.answers);
        })
        .catch(() => {})
        .finally(() => setAnswerKeyLoading(false));
      setPhase("result");
    },
    [difficulty, isRelay, isAuthenticated, onRelayComplete, saveResult, stopTimer]
  );

  // 시간 종료 — 미완료 단어 timeout 기록 후 종료
  useEffect(() => {
    if (phase !== "playing" || !model) return;
    if (timeLeft > 0 || timerRef.current) return;
    // timerRef가 null이고 timeLeft 0 — 종료 처리
    const recordedWordNos = new Set(recordsRef.current.map((r) => r.wordNo));
    const remaining = model.words.filter((w) => !recordedWordNos.has(w.word_no));
    const timeoutRecords = remaining.map((w) =>
      buildRecord(w, { answerStatus: "timeout", userAnswer: "", isCorrect: false })
    );
    const finalRecords = [...recordsRef.current, ...timeoutRecords].sort(
      (a, b) => (a.wordNo || 0) - (b.wordNo || 0)
    );
    recordsRef.current = finalRecords;
    setFeedback({ type: "timeout" });
    setTimeout(() => {
      setFeedback(null);
      finishGame(finalRecords);
    }, 1200);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, phase]);

  // ===== 문제 진입 =====
  const beginPlay = useCallback(
    (puzzleModel) => {
      setModel(puzzleModel);
      setSolvedWordNos([]);
      setRevealedLetters({});
      setActiveWordNo(puzzleModel.words[0]?.word_no || null);
      setCellInput({});
      setTypedAnswer("");
      setMistakes(0);
      setRevealedWords({});
      revealedWordsRef.current = {};
      mistakesByWordRef.current = {};
      wordStartRef.current = {};
      judgingRef.current = false;
      solvedWordNosRef.current = [];
      if (autoMoveTimerRef.current) {
        clearTimeout(autoMoveTimerRef.current);
        autoMoveTimerRef.current = null;
      }
      const now = Date.now();
      puzzleModel.words.forEach((w) => {
        mistakesByWordRef.current[w.word_no] = 0;
        wordStartRef.current[w.word_no] = now;
      });
      recordsRef.current = [];
      finishingRef.current = false;
      savedRef.current = false;
      sessionIdRef.current = makeId();
      startedAtRef.current = new Date().toISOString();
      setAnswerKey(null);
      setFeedback(null);
      setTimeLeft(WORD_PUZZLE_TOTAL_SECONDS);
      setPhase("playing");
      // 전체 타이머 시작
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        // 🎮 튜토리얼이 열린 동안 전체 타이머 일시정지(남은 시간 그대로 유지)
        if (tutorial.isOpenRef.current) return;
        setTimeLeft((v) => {
          if (v <= 1) {
            stopTimer();
            return 0;
          }
          return v - 1;
        });
      }, 1000);
    },
    [stopTimer, tutorial.isOpenRef]
  );

  const loadPuzzle = useCallback(async () => {
    setPhase("loading");
    setErrorDetail("");
    try {
      const res = await fetchWordPuzzle(difficulty);
      if (!res.ok || !res.puzzle) {
        setErrorDetail(res.error || "insufficient");
        setPhase("error");
        return;
      }
      beginPlay(normalizeWordPuzzleModel([res.puzzle]));
    } catch {
      setErrorDetail("fetch_network_error");
      setPhase("error");
    }
  }, [difficulty, beginPlay]);

  const startWithRelayQuestions = useCallback(() => {
    const puzzleModel = normalizeWordPuzzleModel(questionsOverride);
    if (!puzzleModel || puzzleModel.words.length !== WORD_PUZZLE_TOTAL_WORDS) {
      setPhase("error");
      setErrorDetail("relay_questions_invalid");
      return;
    }
    beginPlay(puzzleModel);
  }, [questionsOverride, beginPlay]);

  // 접근 게이트 — 게스트는 회원 전용 안내, 미완성 프로필 회원은 프로필 완성 안내.
  useEffect(() => {
    if (isRelay) {
      startWithRelayQuestions();
      return;
    }
    if (gate.profileLoading) return;
    let cancelled = false;
    gate.requestStart(() => {
      if (!cancelled) {
        gate.clearBlock();
        loadPuzzle();
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRelay, gate.profileLoading]);

  // 게이트 차단 시 안내 화면 전환
  useEffect(() => {
    if (!isRelay && gate.blockReason && phase !== "blocked" && phase !== "result") {
      setPhase("blocked");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gate.blockReason]);

  // 언마운트 정리
  useEffect(() => {
    return () => {
      stopTimer();
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = null;
      }
      if (autoMoveTimerRef.current) {
        clearTimeout(autoMoveTimerRef.current);
        autoMoveTimerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ===== 이탈 보호(단판 전용) =====
  useEffect(() => {
    if (isRelay || phase !== "playing") return undefined;
    const handlePopState = () => setExitModal("back");
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("popstate", handlePopState);
    window.addEventListener("beforeunload", handleBeforeUnload);
    window.history.pushState({ word_puzzle_guard: true }, "");
    return () => {
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [isRelay, phase]);

  // 중간 종료 — 아무 기록도 저장하지 않고 지정 경로로 이동한다.
  const exitGame = useCallback(
    (path) => {
      setExitModal(null);
      stopTimer();
      navigate(path);
    },
    [navigate, stopTimer]
  );

  const cancelExitBack = () => {
    setExitModal(null);
    window.history.pushState({ word_puzzle_guard: true }, "");
  };

  // ===== beginner — 퍼즐판 cell 모델 (판정 함수보다 먼저 선언) =====
  const grid = useMemo(
    () => (model ? buildWordPuzzleGrid(model) : null),
    [model]
  );

  // 패스·3회 오답으로 공개된(빨간) 단어 글자 — cell key → 공개 글자.
  // 공개 교차칸도 정답 처리된 초록 교차칸과 동일하게 "확정 글자"로 취급한다.
  const revealedRedMap = useMemo(() => {
    const map = {};
    if (!model) return map;
    for (const w of model.words) {
      const ans = revealedWords[w.word_no];
      if (ans === undefined) continue;
      for (let i = 0; i < w.length; i++) {
        const row = w.direction === "down" ? w.start_row + i : w.start_row;
        const col = w.direction === "across" ? w.start_col + i : w.start_col;
        const letter = String(ans[i] || "");
        if (letter) map[`${row},${col}`] = letter;
      }
    }
    return map;
  }, [model, revealedWords]);

  // ===== 중·고급 입력 자동 포커스 =====
  // ref + rAF(+짧은 setTimeout 후속)로 렌더 타이밍 문제 없이 안정 포커스.
  const focusActiveInput = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    const doFocus = () => {
      try {
        el.focus({ preventScroll: true });
      } catch {
        el.focus();
      }
      try {
        el.scrollIntoView({ block: "nearest", behavior: "smooth" });
      } catch {
        /* scrollIntoView 미지원 환경 무시 */
      }
    };
    requestAnimationFrame(() => {
      doFocus();
      setTimeout(doFocus, 80);
    });
  }, []);

  // 활성 단어 변경(게임 시작·정답 후 다음 단어·정답 공개 후 이동) 시 입력창 자동 포커스
  useEffect(() => {
    if (phase !== "playing" || isBeginner || !activeWordNo) return;
    focusActiveInput();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWordNo, phase]);

  // 사용자의 명시적 단어 선택 — 대기 중인 자동 이동 타이머를 취소한다.
  // (정답 피드백이 끝난 직후 자동 이동이 학생의 힌트 선택을 덮어쓰는 경합 방지)
  const cancelPendingAutoMove = useCallback(() => {
    if (autoMoveTimerRef.current) {
      clearTimeout(autoMoveTimerRef.current);
      autoMoveTimerRef.current = null;
    }
  }, []);

  // 집중 입력 모드 — 현재 문제 카드의 이전/다음 이동 (미완료 단어만 대상)
  const moveCompactWord = useCallback(
    (dir) => {
      if (!model || !activeWord || judgingRef.current) return;
      cancelPendingAutoMove();
      const doneSet = new Set([
        ...solvedWordNosRef.current,
        ...Object.keys(revealedWordsRef.current).map(Number),
      ]);
      const idx = model.words.findIndex((w) => w.word_no === activeWord.word_no);
      for (let i = idx + dir; i >= 0 && i < model.words.length; i += dir) {
        if (!doneSet.has(model.words[i].word_no)) {
          cancelPendingAutoMove();
          setActiveWordNo(model.words[i].word_no);
          setCellInput({});
          setTypedAnswer("");
          setTimeout(() => focusActiveInput(), 30);
          return;
        }
      }
    },
    [model, activeWord, focusActiveInput]
  );

  // ===== 패스·3회 오답 — 단어 잠금 + 정답 공개(빨간 표시) + 다음 미완료 단어 자동 이동 =====
  const lockWordWithAnswer = useCallback(
    (word, answerText, record) => {
      if (!model) return;
      revealedWordsRef.current = { ...revealedWordsRef.current, [word.word_no]: answerText };
      setRevealedWords(revealedWordsRef.current);
      recordsRef.current = [...recordsRef.current, record];
      setCellInput({});
      setTypedAnswer("");
      setFeedback({ type: "revealed", wordNo: word.word_no, answer: answerText });
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = setTimeout(() => setFeedback(null), REVEAL_FEEDBACK_MS);
      const doneSet = new Set([
        ...solvedWordNosRef.current,
        ...Object.keys(revealedWordsRef.current).map(Number),
      ]);
      const remainingWords = model.words.filter((w) => !doneSet.has(w.word_no));
      if (remainingWords.length === 0) {
        feedbackTimerRef.current = setTimeout(() => {
          setFeedback(null);
          const finalRecords = [...recordsRef.current].sort((a, b) => (a.wordNo || 0) - (b.wordNo || 0));
          finishGame(finalRecords);
        }, REVEAL_FEEDBACK_MS);
      } else {
        autoMoveTimerRef.current = setTimeout(
          () => setActiveWordNo(remainingWords[0].word_no),
          REVEAL_FEEDBACK_MS
        );
      }
    },
    [model, finishGame]
  );

  // ===== 판정 =====
  // submitCurrentWord — 초보자 자동판정·정답 확인 버튼·중·고급 타이핑 제출이 모두 사용하는
  // 단일 판정 경로. judgingRef(동기 잠금)로 더블탭·드래그+클릭·자동판정+확인버튼 동시 실행에서도
  // judgeWordPuzzleAnswer가 정확히 1회만 호출된다.
  const submitCurrentWord = useCallback(
    async (inputState, explicitAnswer = null) => {
      if (!model || !activeWord) return;
      if (judgingRef.current) return; // 판정 중 — 중복 호출 차단
      if (solvedWordNosRef.current.includes(activeWord.word_no)) return; // 완료 단어 재판정 차단
      if (revealedWordsRef.current[activeWord.word_no] !== undefined) return; // 공개·잠금 단어 재판정 차단
      const keys = grid?.wordCells[activeWord.word_no] || [];
      // user_answer는 항상 단어 방향 순서로 조립 — 이미 확정된 교차 글자는 공개된 값을 사용한다.
      const answer =
        explicitAnswer !== null
          ? explicitAnswer
          : keys
              .map((k) => inputState?.[k] ?? revealedLetters[k] ?? revealedRedMap[k] ?? "")
              .join("");
      if (!answer) return;
      judgingRef.current = true;
      setJudging(true);
      const res = await judgeWordPuzzleWord({
        questionCode: model.questionCode,
        wordNo: activeWord.word_no,
        userAnswer: answer,
        level: isRelay ? undefined : model.level,
      });
      judgingRef.current = false;
      setJudging(false);

      if (!res.ok) {
        setFeedback({ type: "judge_error", wordNo: activeWord.word_no });
        if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = setTimeout(() => setFeedback(null), 1200);
        return;
      }

      if (res.isCorrect) {
        // 정답 — 퍼즐판에 글자 공개(초록), 확정 교차 글자 유지
        const letters = {};
        for (let i = 0; i < activeWord.length; i++) {
          const row = activeWord.direction === "down" ? activeWord.start_row + i : activeWord.start_row;
          const col = activeWord.direction === "across" ? activeWord.start_col + i : activeWord.start_col;
          letters[`${row},${col}`] = answer[i] || "";
        }
        setRevealedLetters((prev) => ({ ...prev, ...letters }));
        const record = buildRecord(activeWord, {
          answerStatus: "answered",
          userAnswer: answer,
          isCorrect: true,
        });
        recordsRef.current = [...recordsRef.current, record];
        const nextSolved = [...solvedWordNosRef.current, activeWord.word_no];
        solvedWordNosRef.current = nextSolved;
        setSolvedWordNos(nextSolved);
        setCellInput({});
        setTypedAnswer("");
        setFeedback({ type: "solved", wordNo: activeWord.word_no });
        if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = setTimeout(() => setFeedback(null), SOLVED_FEEDBACK_MS);
        // 다음 미완료 단어로 이동 / 전부 완료(정답+공개) 시 종료
        const doneSet = new Set([
          ...nextSolved,
          ...Object.keys(revealedWordsRef.current).map(Number),
        ]);
        const remainingWords = model.words.filter((w) => !doneSet.has(w.word_no));
        if (remainingWords.length === 0) {
          if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
          feedbackTimerRef.current = setTimeout(() => {
            setFeedback(null);
            const finalRecords = [...recordsRef.current].sort((a, b) => (a.wordNo || 0) - (b.wordNo || 0));
            finishGame(finalRecords);
          }, SOLVED_FEEDBACK_MS);
        } else {
          autoMoveTimerRef.current = setTimeout(
            () => setActiveWordNo(remainingWords[0].word_no),
            SOLVED_FEEDBACK_MS
          );
        }
      } else {
        // 오답 — 빨간 X, 입력 초기화(확정 교차 글자 유지), 실수 카운트
        const wordNo = activeWord.word_no;
        const nextMistakes = (mistakesByWordRef.current[wordNo] || 0) + 1;
        mistakesByWordRef.current[wordNo] = nextMistakes;
        setMistakes((m) => m + 1);
        setCellInput({});
        setTypedAnswer("");
        if (nextMistakes >= 3) {
          // 3회 오답 — 해당 단어만 서버에서 정답 공개 후 잠금(0점), 다음 미완료 단어로 자동 이동
          judgingRef.current = true;
          setJudging(true);
          const revealRes = await revealWordPuzzleWord({
            questionCode: model.questionCode,
            wordNo,
            level: isRelay ? undefined : model.level,
          });
          judgingRef.current = false;
          setJudging(false);
          if (!revealRes.ok || !revealRes.answer) {
            // 공개 실패 시에도 게임은 중단하지 않는다 — 재시도 가능 상태로 복귀
            setFeedback({ type: "judge_error", wordNo });
            if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
            feedbackTimerRef.current = setTimeout(() => setFeedback(null), 1200);
            return;
          }
          const revealRecord = buildRecord(activeWord, {
            answerStatus: "incomplete",
            userAnswer: "",
            isCorrect: false,
            explanationExtra: "3회 오답 · 정답 공개",
          });
          lockWordWithAnswer(activeWord, revealRes.answer, revealRecord);
        } else {
          setFeedback({ type: "wrong", wordNo });
          if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
          feedbackTimerRef.current = setTimeout(() => setFeedback(null), WRONG_FLASH_MS);
          // 중·고급 — 1~2회 오답 후 같은 입력창 자동 포커스(피드백 종료와 함께 재입력 가능)
          if (!isBeginner) {
            setTimeout(() => focusActiveInput(), WRONG_FLASH_MS + 30);
          }
        }
      }
    },
    [model, activeWord, grid, revealedLetters, revealedRedMap, buildRecord, finishGame, isRelay, focusActiveInput, lockWordWithAnswer]
  );

  // ===== 패스 — 현재 단어 0점 처리 후 정답 공개·잠금, 다음 미완료 단어로 자동 이동 =====
  const handlePass = useCallback(
    async () => {
      if (!model || !activeWord || judgingRef.current || feedback) return;
      const wordNo = activeWord.word_no;
      if (
        solvedWordNosRef.current.includes(wordNo) ||
        revealedWordsRef.current[wordNo] !== undefined
      )
        return;
      judgingRef.current = true;
      setJudging(true);
      const revealRes = await revealWordPuzzleWord({
        questionCode: model.questionCode,
        wordNo,
        level: isRelay ? undefined : model.level,
      });
      judgingRef.current = false;
      setJudging(false);
      if (!revealRes.ok || !revealRes.answer) {
        // 공개 실패 시에도 게임은 중단하지 않는다 — 현재 단어에서 계속 진행 가능
        setFeedback({ type: "judge_error", wordNo });
        if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = setTimeout(() => setFeedback(null), 1200);
        return;
      }
      const record = buildRecord(activeWord, {
        answerStatus: "skipped",
        userAnswer: "",
        isCorrect: false,
        explanationExtra: `패스 · 오답 시도 ${mistakesByWordRef.current[wordNo] || 0}회`,
      });
      lockWordWithAnswer(activeWord, revealRes.answer, record);
    },
    [model, activeWord, feedback, buildRecord, isRelay, lockWordWithAnswer]
  );

  // ===== beginner — 글자 조각 입력 =====
  const activeTilePool = useMemo(() => {
    if (!isBeginner || !activeWord || !Array.isArray(activeWord.tile_pool)) return [];
    return activeWord.tile_pool;
  }, [isBeginner, activeWord]);

  // 활성 단어 조각 사용 현황 — cellInput에 쓰인 조각을 제외한 남은 조각.
  // 동일 음절 타일(예: 기다리다의 다×2)은 개별 타일로 관리한다 — 값 기반 제거 시
  // 중복 타일이 함께 사라져 두 번째 글자를 배치할 수 없으므로 multiset 차집합으로 계산.
  const remainingTiles = useMemo(() => {
    if (!isBeginner) return [];
    const usedCount = {};
    for (const v of Object.values(cellInput)) usedCount[v] = (usedCount[v] || 0) + 1;
    const consumedCount = {};
    return activeTilePool
      .map((tile, index) => ({ tile, index }))
      .filter(({ tile }) => {
        if ((consumedCount[tile] || 0) < (usedCount[tile] || 0)) {
          consumedCount[tile] = (consumedCount[tile] || 0) + 1;
          return false;
        }
        return true;
      });
  }, [isBeginner, activeTilePool, cellInput]);

  // 초보자 정답 확인 버튼 — 다른 단어로 확정된 교차 글자를 제외한 입력 칸이 모두 채워졌을 때만 활성
  const activeInputKeys = useMemo(() => {
    if (!isBeginner || !activeWord || !grid) return [];
    return (grid.wordCells[activeWord.word_no] || []).filter(
      (k) => revealedLetters[k] === undefined && revealedRedMap[k] === undefined
    );
  }, [isBeginner, activeWord, grid, revealedLetters, revealedRedMap]);
  const beginnerCanSubmit = useMemo(
    () =>
      !!activeWord &&
      !solvedWordNos.includes(activeWord.word_no) &&
      revealedWords[activeWord.word_no] === undefined &&
      (activeInputKeys.length === 0 || activeInputKeys.every((k) => cellInput[k])),
    [activeWord, solvedWordNos, revealedWords, activeInputKeys, cellInput]
  );

  const placeTile = useCallback(
    (tile, cellKey = null) => {
      if (
        !activeWord ||
        judgingRef.current ||
        feedback ||
        solvedWordNosRef.current.includes(activeWord.word_no)
      )
        return;
      const keys = grid?.wordCells[activeWord.word_no] || [];
      // 다른 단어로 확정된 교차 글자(초록 정답·빨간 공개 모두)가 있는 칸은 입력 대상에서 제외한다.
      const inputKeys = keys.filter(
        (k) => revealedLetters[k] === undefined && revealedRedMap[k] === undefined
      );
      let targetKey = cellKey;
      if (
        !targetKey ||
        cellInput[targetKey] ||
        revealedLetters[targetKey] !== undefined ||
        revealedRedMap[targetKey] !== undefined
      ) {
        targetKey = inputKeys.find((k) => !cellInput[k]);
      }
      if (!targetKey) return;
      // 방금 입력된 글자까지 포함한 next state 기준으로 완성 여부를 판단한다.
      const next = { ...cellInput, [targetKey]: tile };
      setCellInput(next);
      // 입력 대상 칸(확정 교차 글자 제외)이 모두 채워지면 즉시 자동 판정
      if (inputKeys.every((k) => next[k])) {
        submitCurrentWord(next);
      }
    },
    [activeWord, feedback, grid, cellInput, revealedLetters, revealedRedMap, submitCurrentWord]
  );

  const clearCell = (cellKey) => {
    if (!activeWord || judging) return;
    const next = { ...cellInput };
    delete next[cellKey];
    setCellInput(next);
  };

  const clearActiveInput = () => {
    setCellInput({});
    setTypedAnswer("");
  };

  // ===== beginner 드래그 — 조각 pointerdown → cell pointerup =====
  const dragTileRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!dragging) return;
    const clearDrag = () => {
      dragTileRef.current = null;
      setDragging(false);
    };
    const onPointerUp = (e) => {
      const tile = dragTileRef.current;
      clearDrag();
      if (!tile) return;
      const target = document.elementFromPoint(e.clientX, e.clientY);
      const cell = target && typeof target.closest === "function" ? target.closest("[data-wp-cell]") : null;
      if (!cell) return;
      const cellKey = cell.getAttribute("data-wp-cell");
      if (!cellKey) return;
      // 활성 단어의 cell에만 배치 허용
      const keys = grid?.wordCells[activeWord?.word_no] || [];
      if (!keys.includes(cellKey)) return;
      placeTile(tile, cellKey);
    };
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", clearDrag);
    return () => {
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", clearDrag);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragging, grid, activeWord, placeTile]);

  // ===== 단판 렌더 =====
  if (!isRelay && (phase === "gate" || phase === "loading")) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
      </div>
    );
  }

  if (!isRelay && phase === "blocked") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white px-4">
        <div className="max-w-md rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-amber-500" />
          <h2 className="mt-3 text-lg font-bold text-slate-800">지금은 게임을 시작할 수 없어요</h2>
          <p className="mt-2 text-sm text-slate-600">
            {gate.blockReason === "GUEST_LIMIT" || gate.blockReason === "GUEST_NOT_ALLOWED"
              ? "낱말 퍼즐은 회원 전용 게임이에요. 로그인하고 도전해 보세요!"
              : gate.blockReason === "PROFILE_INCOMPLETE"
              ? "학습 기록 저장을 위해 프로필을 먼저 완성해 주세요."
              : "게임 접근 조건을 확인하는 중이에요. 잠시 후 다시 시도해 주세요."}
          </p>
          <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
            <Link to="/login">
              <Button className="w-full bg-blue-600 hover:bg-blue-700 sm:w-auto">로그인</Button>
            </Link>
            <Link to="/games">
              <Button variant="outline" className="w-full sm:w-auto">게임 목록</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white px-4">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-slate-400" />
          <h2 className="mt-3 text-lg font-bold text-slate-800">문제를 불러올 수 없어요</h2>
          <p className="mt-2 text-sm text-slate-600">
            {errorDetail === "insufficient_content" || errorDetail === "insufficient"
              ? !isBeginner
                ? "낱말 퍼즐 문제 준비 중입니다."
                : "지금 준비된 퍼즐이 없어요. 관리자가 퍼즐을 추가하면 바로 도전할 수 있어요."
              : "일시적인 오류가 발생했어요. 잠시 후 다시 시도해 주세요."}
          </p>
          <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
            <Button className="bg-blue-600 hover:bg-blue-700" onClick={isRelay ? () => window.location.reload() : loadPuzzle}>
              다시 시도
            </Button>
            <Link to="/games">
              <Button variant="outline">게임 목록</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!isRelay && phase === "result") {
    return (
      <WordPuzzleResultScreen
        records={recordsRef.current}
        answerKey={answerKey}
        answerKeyLoading={answerKeyLoading}
        saveState={saveState}
        onRetrySave={() => lastSavePayloadRef.current && saveResult(lastSavePayloadRef.current)}
        difficulty={difficulty}
        onReplay={loadPuzzle}
      />
    );
  }

  // ===== 플레이 화면 =====
  if (phase === "playing" && model && grid) {
    const isSolvedFeedback = feedback?.type === "solved";
    const isWrongFeedback = feedback?.type === "wrong";
    const isJudgeError = feedback?.type === "judge_error";
    const isTimeoutFeedback = feedback?.type === "timeout";
    const timeRatio = Math.max(0, Math.min(1, timeLeft / WORD_PUZZLE_TOTAL_SECONDS));
    const isDanger = timeLeft <= 30;

    const renderCell = (key, cell) => {
      const { row, col, wordNos } = cell;
      const isBlocked = model.blockedCells.some((b) => b.row === row && b.col === col);
      const isWordCell = wordNos.length > 0;
      const isActive = !!(activeWord && wordNos.includes(activeWord.word_no));
      const isSolvedCell = revealedLetters[key] !== undefined;
      const isWrongFlash = isWrongFeedback && activeWord && wordNos.includes(feedback.wordNo);
      const solvedWrongWord = false;
      // 패스·3회 오답으로 공개된 단어 — 해당 셀에 빨간 글자 표시(확정 교차 글자는 초록 유지)
      const revealedRed = !isSolvedCell ? revealedRedMap[key] || null : null;
      const startNo = model.words.find(
        (w) => w.start_row === row && w.start_col === col && grid.starts.has(key)
      );
      if (isBlocked || !isWordCell) {
        return (
          <div
            key={key}
            className={
              "aspect-square rounded-[4px] " +
              (isBlocked ? "bg-muted-foreground/70" : "bg-slate-100")
            }
          />
        );
      }
      return (
        <div
          key={key}
          data-wp-cell={isActive ? key : undefined}
          onClick={() => {
            if (isBeginner && isActive && cellInput[key]) clearCell(key);
          }}
          className={
            "relative flex aspect-square min-w-0 items-center justify-center rounded-[4px] border pt-1.5 text-sm font-bold md:pt-1 md:text-xl " +
            (isSolvedCell
              ? "border-emerald-300 bg-emerald-100 text-emerald-700"
              : isWrongFlash
              ? "border-red-400 bg-red-100 text-red-600"
              : revealedRed
              ? "border-red-400 bg-red-50 text-red-600"
              : solvedWrongWord
              ? ""
              : isActive && startNo
              ? "border-blue-700 bg-blue-200 ring-2 ring-inset ring-blue-600"
              : isActive
              ? "border-blue-600 bg-blue-100 ring-1 ring-inset ring-blue-500"
              : "border-foreground/40 bg-card")
          }
        >
          {startNo && (
            <span className="absolute left-0.5 top-0 text-[9px] font-bold leading-none text-foreground md:left-1 md:top-1 md:text-xs">
              {model.words.find((w) => w.start_row === row && w.start_col === col)?.word_no}
            </span>
          )}
          {isSolvedCell ? (
            <CheckCircle2 className="absolute right-0.5 top-0.5 hidden h-2.5 w-2.5 text-emerald-500 md:block" />
          ) : null}
          <span
            className={
              isSolvedCell ? "text-emerald-700" : revealedRed ? "text-red-600" : "text-slate-800"
            }
          >
            {isSolvedCell ? revealedLetters[key] : revealedRed ? revealedRed : cellInput[key] || ""}
          </span>
        </div>
      );
    };

    // 15x15 전체 바둑판을 그대로 렌더링 — blocked 셀은 어두운 회색, 단어 셀만 흰색으로 표시한다.
    const gridCells = [];
    for (let r = 0; r < model.gridRows; r++) {
      for (let c = 0; c < model.gridCols; c++) {
        const key = `${r},${c}`;
        const cell = grid.cells.get(key);
        gridCells.push(cell ? renderCell(key, cell) : (
          <div key={key} className="aspect-square rounded-[4px] bg-muted-foreground/70" />
        ));
      }
    }

    return (
      <GameStageShell
        variant="frame"
        gameCode="word_puzzle"
        gameName={GAME_DISPLAY_LABELS.word_puzzle}
        levelLabel={getLevelLabel(difficulty)}
        backTo="/games/word-puzzle"
        tutorial={tutorial}
      >
      <div
        className={
          "game-viewport-shell flex min-h-screen flex-col bg-white" +
          (compactTyping ? " wp-compact-shell" : "")
        }
      >
        <div
          className={
            "word-puzzle-content game-viewport-inner mx-auto flex w-full max-w-6xl flex-1 flex-col px-2 py-5 sm:px-4" +
            (compactTyping ? " wp-compact-inner" : "")
          }
        >
          {/* 헤더 */}
          <div className="game-compact-header flex items-center justify-between gap-2">
            {!isRelay ? (
              <button
                type="button"
                onClick={() => setExitModal("back")}
                aria-label="뒤로가기"
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-full px-2.5 text-sm font-bold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline">뒤로</span>
              </button>
            ) : (
              <span className="w-2 shrink-0" aria-hidden="true" />
            )}
            <div className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 text-sm font-bold text-slate-800">
                {doneCount}/10 단어
              </span>
              <span className="hidden min-w-0 truncate rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 sm:inline">
                {model.category || "낱말 퍼즐"}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1 text-sm font-bold sm:gap-2">
              <Timer className={`h-4 w-4 ${isDanger ? "text-red-500" : "text-blue-600"}`} />
              <span className={isDanger ? "text-red-600" : "text-slate-700"}>{timeLeft}초</span>
              {!isRelay && (
                <button
                  type="button"
                  onClick={() => setExitModal("quit")}
                  aria-label="게임 끝내기"
                  className="ml-1 inline-flex min-h-[44px] items-center rounded-full px-2.5 text-sm font-bold text-slate-500 transition-colors hover:bg-slate-100 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                >
                  <span className="hidden sm:inline">게임 끝내기</span>
                  <span className="sm:hidden">종료</span>
                </button>
              )}
            </div>
          </div>

          {/* 진행 표시 */}
          <div className="game-progress mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-blue-500 transition-all duration-1000 ease-linear"
              style={{ width: `${timeRatio * 100}%` }}
            />
          </div>

          {/* 문제 프레임 */}
          <div
            className={
              "word-puzzle-frame game-problem-frame mt-4 flex flex-1 flex-col rounded-2xl border border-slate-100 bg-white p-2 shadow-sm sm:p-4" +
              (compactTyping ? " wp-compact-frame" : "")
            }
          >
            <p
              className={
                "game-instruction text-xs font-medium text-slate-500" +
                (compactTyping ? " hidden" : "")
              }
            >
              {isBeginner
                ? "글자 조각을 선택해 활성 단어의 빈칸을 채우세요. (탭 또는 드래그)"
                : "번호·힌트를 클릭하고 정답을 입력하세요."}
            </p>

            <div
              className={
                "mt-3 flex flex-1 flex-col gap-4 lg:flex-row" +
                (compactTyping ? " wp-compact-row" : "")
              }
            >
              {/* 퍼즐판 */}
              <div
                className={
                  compactTyping
                    ? "wp-compact-board-stage"
                    : "game-image-stage flex min-w-0 flex-1 items-center justify-center lg:self-start"
                }
              >
                <div
                  className={
                    compactTyping ? "wp-compact-board grid gap-0.5" : "grid w-full gap-0.5"
                  }
                  data-tutorial="wp-board"
                  style={{
                    gridTemplateColumns: `repeat(${model.gridCols}, minmax(0, 1fr))`,
                    maxWidth: compactTyping ? undefined : 720,
                  }}
                >
                  {gridCells}
                </div>
              </div>

              {/* 힌트 패널 */}
              <div
                className={
                  "game-text-problem max-h-[320px] min-w-0 flex-col overflow-y-auto rounded-xl border border-slate-100 bg-slate-50/60 p-2 lg:max-h-[720px] lg:w-[260px] lg:shrink-0 " +
                  (compactTyping ? "hidden" : "flex")
                }
                data-tutorial="wp-clue"
              >
                {model.words.map((w) => {
                  const solved = solvedWordNos.includes(w.word_no);
                  const revealed = revealedWords[w.word_no] !== undefined;
                  const active = activeWordNo === w.word_no;
                  return (
                    <button
                      key={w.word_no}
                      type="button"
                      onClick={() => {
                        if (solved || revealed || judging || feedback) return;
                        if (isBeginner && active) return;
                        cancelPendingAutoMove();
                        setActiveWordNo(w.word_no);
                        setCellInput({});
                        setTypedAnswer("");
                        // 중·고급 — 번호/힌트 선택 즉시 입력창 자동 포커스
                        if (!isBeginner) focusActiveInput();
                      }}
                      className={
                        "flex items-start gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium transition-colors " +
                        (solved
                          ? "bg-emerald-50 text-emerald-600"
                          : revealed
                          ? "bg-red-50 text-red-600"
                          : active
                          ? "bg-blue-100 text-blue-700"
                          : "text-slate-600 hover:bg-slate-100")
                      }
                    >
                      <span
                        className={
                          "shrink-0 font-bold " +
                          (solved ? "text-emerald-600" : revealed ? "text-red-500" : "text-blue-600")
                        }
                      >
                        {w.word_no}.
                      </span>
                      <span className="shrink-0 rounded bg-white px-1 text-[10px] font-bold text-slate-400">
                        {directionLabel(w.direction)}
                      </span>
                      <span className="min-w-0 flex-1 break-keep">{w.clue}</span>
                      <span className="shrink-0 text-[10px] text-slate-400">({w.length}자)</span>
                      {solved && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />}
                      {revealed && <XCircle className="h-3.5 w-3.5 shrink-0 text-red-500" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 모바일 집중 입력 모드 — 전체 힌트 목록 대신 현재 문제 카드 1개 */}
            {compactTyping && activeWord && (
              <div className="wp-compact-clue mt-3 rounded-xl border border-blue-200 bg-blue-50 p-2" data-tutorial="wp-clue">
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 text-sm font-bold text-slate-800">
                    <span className="text-blue-700">{activeWord.word_no}</span>
                    <span className="ml-1.5 rounded bg-white px-1 text-[10px] font-bold text-slate-500">
                      {directionLabel(activeWord.direction)}
                    </span>
                    <span className="ml-1 text-[10px] font-semibold text-slate-400">
                      ({activeWord.length}자)
                    </span>
                  </p>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveCompactWord(-1)}
                      disabled={judging}
                      className="min-h-[36px] rounded-full border border-slate-200 px-2.5 text-xs font-bold text-slate-600 disabled:opacity-40"
                    >
                      이전
                    </button>
                    <button
                      type="button"
                      onClick={() => moveCompactWord(1)}
                      disabled={judging}
                      className="min-h-[36px] rounded-full border border-slate-200 px-2.5 text-xs font-bold text-slate-600 disabled:opacity-40"
                    >
                      다음
                    </button>
                  </div>
                </div>
                <p className="mt-1 break-keep text-sm leading-snug text-slate-700">
                  {activeWord.clue}
                </p>
              </div>
            )}

            {/* 입력 영역 */}
            {isBeginner ? (
              <div className="game-input-dock mt-3" data-tutorial="wp-input">
                {/* 글자 조각 */}
                {activeWord &&
                !solvedWordNos.includes(activeWord.word_no) &&
                revealedWords[activeWord.word_no] === undefined ? (
                  <div className="rounded-xl border border-slate-100 bg-white p-2">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-bold text-slate-500">
                        {activeWord.word_no}번 {directionLabel(activeWord.direction)} · {activeWord.clue}
                      </p>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={handlePass}
                          disabled={judging || !!feedback}
                          className="inline-flex min-h-[36px] items-center rounded-full border border-red-200 px-3 text-xs font-bold text-red-500 transition-colors hover:bg-red-50 disabled:opacity-50"
                        >
                          패스
                        </button>
                        <button
                          type="button"
                          onClick={clearActiveInput}
                          disabled={judging || !!feedback}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-full px-2 text-xs font-bold text-slate-500 hover:bg-slate-100"
                        >
                          <Eraser className="h-3.5 w-3.5" /> 지우기
                        </button>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {remainingTiles.map(({ tile, index }) => (
                        <button
                          key={`${tile}-${index}`}
                          type="button"
                          onPointerDown={() => {
                            dragTileRef.current = tile;
                            setDragging(true);
                          }}
                          onClick={() => placeTile(tile)}
                          disabled={judging || !!feedback}
                          className="min-h-[44px] min-w-[44px] select-none rounded-lg border border-blue-200 bg-blue-50 text-lg font-bold text-blue-700 transition-colors hover:border-blue-400 hover:bg-blue-100 active:scale-95"
                        >
                          {tile}
                        </button>
                      ))}
                    </div>
                    {/* 정답 확인 버튼 — 자동판정과 동일한 submitCurrentWord 경로를 사용한다. */}
                    <div className="mt-2 flex justify-end">
                      <Button
                        type="button"
                        onClick={() => submitCurrentWord(cellInput)}
                        disabled={!beginnerCanSubmit || judging || !!feedback}
                        className="min-h-[44px] rounded-xl bg-blue-600 px-5 text-sm font-bold hover:bg-blue-700"
                      >
                        정답 확인
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className={"game-input-dock mt-3" + (compactTyping ? " wp-compact-input" : "")} data-tutorial="wp-input">
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (typedAnswer.trim() && !judging && !feedback && activeWord) {
                      submitCurrentWord(null, typedAnswer);
                    }
                  }}
                >
                  <input
                    ref={inputRef}
                    type="text"
                    value={typedAnswer}
                    onChange={(e) => setTypedAnswer(e.target.value)}
                    disabled={judging || !!feedback || !activeWord}
                    placeholder={`${activeWord ? `${activeWord.word_no}번 ${directionLabel(activeWord.direction)}` : ""} 정답 입력 (${activeWord?.length || 0}자)`}
                    maxLength={20}
                    className="min-h-[44px] flex-1 rounded-xl border border-slate-200 px-3 text-base text-slate-800 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handlePass}
                    disabled={judging || !!feedback || !activeWord}
                    className="min-h-[44px] shrink-0 rounded-xl border-red-200 px-3 font-bold text-red-500 hover:bg-red-50 hover:text-red-600"
                  >
                    패스
                  </Button>
                  {compactTyping && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={clearActiveInput}
                      disabled={judging || !!feedback}
                      className="min-h-[44px] shrink-0 rounded-xl px-3 font-bold text-slate-600 hover:bg-slate-100"
                    >
                      지우기
                    </Button>
                  )}
                  <Button
                    type="submit"
                    disabled={judging || !!feedback || !typedAnswer.trim()}
                    className="min-h-[44px] rounded-xl bg-blue-600 px-4 font-bold hover:bg-blue-700"
                  >
                    확인
                  </Button>
                </form>
              </div>
            )}

            {/* 피드백 */}
            <div className={"game-feedback mt-3 min-h-[44px]" + (compactTyping ? " wp-compact-feedback" : "")}>
              {judging && <p className="text-center text-sm font-medium text-slate-400">판정 중...</p>}
              {isSolvedFeedback && (
                <p className="flex items-center justify-center gap-2 text-center text-sm font-bold text-emerald-600">
                  <CheckCircle2 className="h-5 w-5" /> 맞았어요! +10점
                </p>
              )}
              {isWrongFeedback && (
                <p className="flex items-center justify-center gap-2 text-center text-sm font-bold text-red-600">
                  <XCircle className="h-5 w-5" /> 틀렸어요. 다시 해보세요.
                </p>
              )}
              {feedback?.type === "revealed" && (
                <p className="flex items-center justify-center gap-2 text-center text-sm font-bold text-red-600">
                  <XCircle className="h-5 w-5" /> 정답: {feedback.answer}
                </p>
              )}
              {isJudgeError && (
                <p className="text-center text-sm font-medium text-amber-600">
                  일시적 판정 오류 — 다시 시도해 주세요.
                </p>
              )}
              {isTimeoutFeedback && (
                <p className="flex items-center justify-center gap-2 text-center text-sm font-bold text-red-600">
                  <AlertCircle className="h-5 w-5" /> 시간 종료 — 결과를 확인하세요.
                </p>
              )}
              {!feedback && !judging && (
                <p className="text-center text-xs font-medium text-slate-400">
                  실수 {mistakes}회 · 맞힌 단어 {solvedCount}/10
                </p>
              )}
            </div>
          </div>
        </div>

        {/* 이탈 확인 모달 — 뒤로가기 / 게임 끝내기 */}
        {!isRelay && (
          <>
            <WordMatchExitModal
              open={exitModal === "back"}
              title="게임을 나가시겠어요?"
              description="현재 진행 중인 게임 기록은 저장되지 않습니다."
              cancelLabel="계속하기"
              confirmLabel="나가기"
              onCancel={cancelExitBack}
              onConfirm={() => exitGame("/games/word-puzzle")}
            />
            <WordMatchExitModal
              open={exitModal === "quit"}
              title="게임을 끝낼까요?"
              description="아직 게임이 완료되지 않았습니다. 중간에 종료하면 이번 점수는 저장되지 않습니다."
              cancelLabel="계속 게임하기"
              confirmLabel="게임학습으로 이동"
              onCancel={() => setExitModal(null)}
              onConfirm={() => exitGame("/games")}
            />
          </>
        )}
      </div>
      </GameStageShell>
    );
  }

  // 릴레이에서 위 상태에 해당하지 않으면(로딩 등) 기본 로딩
  return (
    <div className="flex min-h-screen items-center justify-center bg-white">
      <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
    </div>
  );
}