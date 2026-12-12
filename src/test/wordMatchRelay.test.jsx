/**
 * word_match 릴레이 계약 테스트.
 *
 * 검수에서 확정된 오류(cla: relay_game_result_invalid 100% 재현)의 최소 수정 범위를 검증한다.
 * - RelayPracticeRunner.validateRelayGameResult: word_match 전용 계약(0~50/50) PASS, 기존 8종 계약 유지.
 * - relayRunnerContract.aggregateRelayResults: word_match는 전체 합산 시에만 ×2 환산(0~100),
 *   game_results raw 값(0~50/50)은 그대로 유지. 이중 환산 없음 확인.
 * - saveRelayResult 페이로드(클라이언트 → 서버)가 서버 검증 규약(entry.ts)을 통과하는지 미러링 검증.
 * - 실제 컴포넌트 흐름: word_match 완료 → 다음 게임 이동 / 마지막 게임 → 결과 화면 + 한글 라벨.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { I18nProvider } from "@/i18n/I18nContext";

import { validateRelayGameResult } from "@/components/relay/RelayPracticeRunner";
import { aggregateRelayResults } from "@/lib/relayRunnerContract";
import { saveRelayResult } from "@/services/relayResultSaveService";

vi.mock("@/api/base44Client", () => ({
  base44: {
    functions: {
      invoke: vi.fn(async (_name, _payload) => ({
        data: { ok: true, duplicate: false, learningSessionId: "ls_word_match_relay_test" },
      })),
    },
  },
}));

vi.mock("@/services/relayPracticeService", () => ({
  fetchRelayPracticePlan: vi.fn(async () => ({ ok: true, plan: makeRelayPlan() })),
}));

// 러너 스텁 — 마운트 즉시 완료하면 진행 화면이 waitFor 폴링 사이에 지나가므로
// 클릭 시점에 결과를 전달하도록 결정적으로 구현한다.
vi.mock("@/components/games/TypingGameRunner", async () => {
  const ReactModule = await import("react");
  return {
    default: function MockTypingRunner({ onRelayComplete }) {
      return ReactModule.createElement(
        "button",
        {
          "data-testid": "runner-typing",
          onClick: () => onRelayComplete(makeTypingResult()),
        },
        "complete-typing"
      );
    },
  };
});

vi.mock("@/components/games/WordMatchGameRunner", async () => {
  const ReactModule = await import("react");
  return {
    default: function MockWordMatchRunner({ onRelayComplete }) {
      return ReactModule.createElement(
        "button",
        {
          "data-testid": "runner-word-match",
          onClick: () => onRelayComplete(makeWordMatchResult(25)),
        },
        "complete-word-match"
      );
    },
  };
});

import RelayPracticeRunner from "@/components/relay/RelayPracticeRunner";
import { base44 } from "@/api/base44Client";

// ===== fixtures =====

function makeAnswers(count, correctCount, gameType) {
  return Array.from({ length: count }, (_, i) => ({
    question_code: `${gameType}_q${i + 1}`,
    question_index: i + 1,
    user_answer: gameType === "word_match" ? '{"pairs":[],"mistakes":1}' : "정답",
    correct_answer: "",
    is_correct: i < correctCount,
    points_earned: 0,
    response_time_ms: 1000,
    public_question_snapshot: { question_code: `${gameType}_q${i + 1}`, category: "음식" },
    explanation: "",
  }));
}

// word_match: raw pair 점수 0~50, max 50. correct_count는 5/5 완전 매칭 문제 수(예시 산출).
function makeWordMatchResult(rawScore) {
  const correct = Math.min(10, Math.floor(rawScore / 5));
  return {
    game_type: "word_match",
    question_count: 10,
    correct_count: correct,
    wrong_count: 10 - correct,
    score: rawScore,
    max_score: 50,
    accuracy: Math.round((correct / 10) * 100),
    started_at: "2026-10-03T03:00:00.000Z",
    ended_at: "2026-10-03T03:05:00.000Z",
    duration_ms: 300000,
    answers: makeAnswers(10, correct, "word_match"),
  };
}

// 기존 공통 계약: score = correct × 10, max 100
function makeTypingResult() {
  return {
    game_type: "typing",
    question_count: 10,
    correct_count: 8,
    wrong_count: 2,
    score: 80,
    max_score: 100,
    accuracy: 80,
    started_at: "2026-10-03T03:00:00.000Z",
    ended_at: "2026-10-03T03:05:00.000Z",
    duration_ms: 300000,
    answers: makeAnswers(10, 8, "typing"),
  };
}

function makeRelayPlan() {
  const ten = () => Array.from({ length: 10 }, (_, i) => ({ question_code: `q${i}` }));
  return {
    ok: true,
    session_mode: "relay",
    language: "korean",
    difficulty: "intermediate",
    total_questions: 20,
    max_score: 200,
    selected_games: ["typing", "word_match"],
    allocations: [
      { game_type: "typing", question_count: 10, questions: ten() },
      { game_type: "word_match", question_count: 10, questions: ten() },
    ],
  };
}

const RELAY_SUPPORTED_GAMES = [
  "typing",
  "fill_blank",
  "sentence_order",
  "tikitaka",
  "listening",
  "listening_dictation",
  "verb_typing",
  "wrong_sentence",
  "word_match",
];

/**
 * saveRelayResult(base44/functions/saveRelayResult/entry.ts)의 검증 규약을
 * 테스트에서 미러링한다. 서버 파일은 수정하지 않고, 클라이언트 페이로드가
 * 서버 계약을 통과하는지 수치로만 검증한다.
 * 반환: null = PASS(저장 진행), 문자열 = 서버가 반환할 error 코드.
 */
function serverContractCheck(payload) {
  if (payload.selectedGames.length < 2 || payload.selectedGames.length > 5) return "invalid_game_count";
  for (const g of payload.selectedGames) {
    if (!RELAY_SUPPORTED_GAMES.includes(g)) return "unsupported_game";
  }
  if (new Set(payload.selectedGames).size !== payload.selectedGames.length) return "duplicate_game";
  if (payload.totalGames !== payload.selectedGames.length) return "game_count_mismatch";
  const expectedTotalQuestions = payload.selectedGames.length * 10;
  const expectedMaxScore = payload.selectedGames.length * 100;
  if (payload.totalQuestions !== expectedTotalQuestions) return "invalid_total_questions";
  if (payload.maxScore !== expectedMaxScore) return "invalid_max_score";
  if (payload.correctCount + payload.wrongCount !== payload.totalQuestions) return "answer_count_mismatch";
  const expectedAggregatedScore = payload.gameResults.reduce((sum, gr) => {
    if (gr.game_type === "word_match") return sum + Math.max(0, Math.round(Number(gr.score) || 0)) * 2;
    return sum + (Number(gr.correct_count) || 0) * 10;
  }, 0);
  if (payload.score !== expectedAggregatedScore) return "score_mismatch";
  if (payload.answers.length !== payload.totalQuestions) return "answer_length_mismatch";
  if (payload.gameResults.length !== payload.totalGames) return "game_count_mismatch";
  for (let i = 0; i < payload.gameResults.length; i++) {
    const gr = payload.gameResults[i];
    if (gr.game_type !== payload.selectedGames[i]) return "game_result_invalid";
    if (Number(gr.question_count) !== 10) return "game_result_invalid";
    if (Number(gr.correct_count) + Number(gr.wrong_count) !== 10) return "game_result_invalid";
    if (gr.game_type === "word_match") {
      if (Number(gr.max_score) !== 50) return "game_result_invalid";
      const s = Number(gr.score);
      if (!Number.isInteger(s) || s < 0 || s > 50) return "game_result_invalid";
    } else {
      if (Number(gr.max_score) !== 100) return "game_result_invalid";
      if (Number(gr.score) !== Number(gr.correct_count) * 10) return "game_result_invalid";
    }
    if (!Array.isArray(gr.answers) || gr.answers.length !== 10) return "game_result_invalid";
  }
  return null; // PASS
}

const WM_ALLOCATION = { game_type: "word_match", question_count: 10 };

// ===== 1~3. word_match 결과 검증 PASS =====
describe("validateRelayGameResult — word_match 전용 계약", () => {
  it.each([
    ["0/50", 0],
    ["25/50", 25],
    ["50/50", 50],
  ])("word_match %s → PASS", (_label, raw) => {
    expect(validateRelayGameResult(makeWordMatchResult(raw), WM_ALLOCATION)).toBe(true);
  });

  it("word_match max_score 100(공통 규칙)은 거부한다", () => {
    const bad = { ...makeWordMatchResult(25), max_score: 100 };
    expect(validateRelayGameResult(bad, WM_ALLOCATION)).toBe(false);
  });

  it("word_match score가 0~50 범위를 벗어나면 거부한다", () => {
    expect(validateRelayGameResult(makeWordMatchResult(51), WM_ALLOCATION)).toBe(false);
  });

  it("word_match 정답 수 불일치는 거부한다", () => {
    const bad = makeWordMatchResult(25);
    bad.answers = bad.answers.slice(0, 9);
    expect(validateRelayGameResult(bad, WM_ALLOCATION)).toBe(false);
  });
});

// ===== 기존 정상 릴레이 8종 회귀 — 공통 계약 유지 =====
describe("validateRelayGameResult — 기존 공통 계약(regression)", () => {
  const TYPING_ALLOCATION = { game_type: "typing", question_count: 10 };

  it("typing 80/100(8정답) → PASS", () => {
    expect(validateRelayGameResult(makeTypingResult(), TYPING_ALLOCATION)).toBe(true);
  });

  it("typing에서 score ≠ correct×10이면 거부", () => {
    const bad = { ...makeTypingResult(), score: 70 };
    expect(validateRelayGameResult(bad, TYPING_ALLOCATION)).toBe(false);
  });

  it("typing에서 max_score ≠ 100이면 거부", () => {
    const bad = { ...makeTypingResult(), max_score: 50 };
    expect(validateRelayGameResult(bad, TYPING_ALLOCATION)).toBe(false);
  });
});

// ===== 4~6. aggregate 환산 =====
describe("aggregateRelayResults — word_match ×2 환산(합산 전용)", () => {
  it("word_match 단독 25/50 → 집계 50/100", () => {
    const agg = aggregateRelayResults({
      relaySessionId: "relay_wm_single",
      difficulty: "intermediate",
      selectedGames: ["word_match"],
      gameResults: [makeWordMatchResult(25)],
      startedAt: "2026-10-03T03:00:00.000Z",
      endedAt: "2026-10-03T03:05:00.000Z",
    });
    expect(agg.score).toBe(50);
    expect(agg.max_score).toBe(100);
    // raw game_result는 그대로 유지
    expect(agg.game_results[0].score).toBe(25);
    expect(agg.game_results[0].max_score).toBe(50);
  });

  it("word_match 0/50 → 집계 0/100, 50/50 → 집계 100/100", () => {
    const agg0 = aggregateRelayResults({
      relaySessionId: "relay_wm_zero",
      difficulty: "intermediate",
      selectedGames: ["word_match"],
      gameResults: [makeWordMatchResult(0)],
      startedAt: "2026-10-03T03:00:00.000Z",
      endedAt: "2026-10-03T03:05:00.000Z",
    });
    expect(agg0.score).toBe(0);
    expect(agg0.max_score).toBe(100);

    const agg50 = aggregateRelayResults({
      relaySessionId: "relay_wm_full",
      difficulty: "intermediate",
      selectedGames: ["word_match"],
      gameResults: [makeWordMatchResult(50)],
      startedAt: "2026-10-03T03:00:00.000Z",
      endedAt: "2026-10-03T03:05:00.000Z",
    });
    expect(agg50.score).toBe(100);
    expect(agg50.max_score).toBe(100);
  });

  it("typing 80/100 + word_match 25/50 → 집계 130/200 (이중 환산 없음)", () => {
    const agg = aggregateRelayResults({
      relaySessionId: "relay_mixed",
      difficulty: "intermediate",
      selectedGames: ["typing", "word_match"],
      gameResults: [makeTypingResult(), makeWordMatchResult(25)],
      startedAt: "2026-10-03T03:00:00.000Z",
      endedAt: "2026-10-03T03:05:00.000Z",
    });
    expect(agg.score).toBe(130);
    expect(agg.max_score).toBe(200);
    expect(agg.total_questions).toBe(20);
    expect(agg.answers.length).toBe(20);
    // game_results raw 유지
    expect(agg.game_results[0].max_score).toBe(100);
    expect(agg.game_results[1].max_score).toBe(50);
    expect(agg.game_results[1].score).toBe(25);
  });

  it("기존 8종 회귀: typing 2게임 → 160/200 그대로", () => {
    const agg = aggregateRelayResults({
      relaySessionId: "relay_two_typing",
      difficulty: "intermediate",
      selectedGames: ["typing", "fill_blank"],
      gameResults: [makeTypingResult(), { ...makeTypingResult(), game_type: "fill_blank" }],
      startedAt: "2026-10-03T03:00:00.000Z",
      endedAt: "2026-10-03T03:05:00.000Z",
    });
    expect(agg.score).toBe(160);
    expect(agg.max_score).toBe(200);
  });
});

// ===== 6~7. saveRelayResult 페이로드 + 서버 계약 PASS =====
describe("saveRelayResult 페이로드 — 서버 계약 미러링", () => {
  beforeEach(() => {
    base44.functions.invoke.mockClear();
  });

  it("typing 80 + word_match 25 → payload score 130 / maxScore 200 / 서버 계약 PASS", async () => {
    const agg = aggregateRelayResults({
      relaySessionId: "relay_save_test",
      difficulty: "intermediate",
      selectedGames: ["typing", "word_match"],
      gameResults: [makeTypingResult(), makeWordMatchResult(25)],
      startedAt: "2026-10-03T03:00:00.000Z",
      endedAt: "2026-10-03T03:05:00.000Z",
    });
    const res = await saveRelayResult(agg);
    expect(res.ok).toBe(true);

    expect(base44.functions.invoke).toHaveBeenCalledTimes(1);
    const [fnName, payload] = base44.functions.invoke.mock.calls[0];
    expect(fnName).toBe("saveRelayResult");
    expect(payload.score).toBe(130);
    expect(payload.maxScore).toBe(200);
    expect(payload.totalQuestions).toBe(20);
    expect(payload.totalGames).toBe(2);
    expect(payload.gameResults[1].score).toBe(25);
    expect(payload.gameResults[1].max_score).toBe(50);
    // 서버 검증 규약(saveRelayResult entry.ts) 미러링 — PASS
    expect(serverContractCheck(payload)).toBeNull();
  });

  it("이중 환산 방지: 집계 점수가 서버 기대값(raw×2 + correct×10)과 정확히 일치", async () => {
    const agg = aggregateRelayResults({
      relaySessionId: "relay_double_check",
      difficulty: "intermediate",
      selectedGames: ["typing", "word_match"],
      gameResults: [makeTypingResult(), makeWordMatchResult(25)],
      startedAt: "2026-10-03T03:00:00.000Z",
      endedAt: "2026-10-03T03:05:00.000Z",
    });
    await saveRelayResult(agg);
    const payload = base44.functions.invoke.mock.calls[0][1];
    const expected = 25 * 2 + 8 * 10; // 서버 expectedAggregatedScore와 동일식
    expect(payload.score).toBe(expected);
    expect(payload.score).not.toBe(expected * 2); // ×2 중복 적용 없음
  });
});

// ===== 8~11. 실제 릴레이 흐름 =====
describe("RelayPracticeRunner — word_match 릴레이 통합 흐름", () => {
  beforeEach(() => {
    base44.functions.invoke.mockClear();
  });
  afterEach(() => {
    cleanup();
  });

  function renderRelay() {
    return render(
      <I18nProvider>
        <RelayPracticeRunner
          selectedGames={["typing", "word_match"]}
          difficulty="intermediate"
          onExit={() => {}}
        />
      </I18nProvider>
    );
  }

  it("word_match 완료 → 다음 게임 이동(9), relay_game_result_invalid 미발생(8), 마지막이면 결과 화면(10)", async () => {
    renderRelay();

    // 게임 1(typing) 실행
    await waitFor(() => expect(screen.getByTestId("runner-typing")).toBeTruthy(), { timeout: 4000 });
    fireEvent.click(screen.getByTestId("runner-typing"));
    // 게임 2(word_match) 실행 — 검증 통과로 정상 이동
    await waitFor(() => expect(screen.getByTestId("runner-word-match")).toBeTruthy(), { timeout: 4000 });
    expect(screen.queryByText("게임 결과가 올바르지 않아 릴레이를 중단했습니다.")).toBeNull();
    // 오류 화면 없음
    expect(screen.queryByText("게임 결과가 올바르지 않아 릴레이를 중단했습니다.")).toBeNull();
    expect(screen.queryByText("릴레이를 계속할 수 없습니다")).toBeNull();

    // 마지막 게임 완료 → 종합 결과 화면 진입
    fireEvent.click(screen.getByTestId("runner-word-match"));
    await waitFor(() => expect(screen.getAllByText(/단어 매칭/).length).toBeGreaterThan(0), {
      timeout: 4000,
    });
  });

  it("결과 화면: 총점 130 / 200 표시 + 저장 payload score 130 / maxScore 200", async () => {
    renderRelay();

    await waitFor(() => expect(screen.getByTestId("runner-typing")).toBeTruthy(), { timeout: 4000 });
    fireEvent.click(screen.getByTestId("runner-typing"));
    await waitFor(() => expect(screen.getByTestId("runner-word-match")).toBeTruthy(), { timeout: 4000 });
    fireEvent.click(screen.getByTestId("runner-word-match"));
    await waitFor(() => expect(screen.getAllByText(/단어 매칭/).length).toBeGreaterThan(0), {
      timeout: 4000,
    });
    // 종합 점수 카드: 130 / 200
    await waitFor(() => expect(screen.getByText("130")).toBeTruthy(), { timeout: 4000 });
    // 저장 완료 → 서버 페이로드 계약
    await waitFor(() => expect(base44.functions.invoke).toHaveBeenCalled(), { timeout: 4000 });
    const payload = base44.functions.invoke.mock.calls[0][1];
    expect(payload.score).toBe(130);
    expect(payload.maxScore).toBe(200);
    expect(serverContractCheck(payload)).toBeNull();
  });

  it("결과 화면: word_match 게임별 점수 '25 / 50 (릴레이 환산 50 / 100)' 표시", async () => {
    renderRelay();
    await waitFor(() => expect(screen.getByTestId("runner-typing")).toBeTruthy(), { timeout: 4000 });
    fireEvent.click(screen.getByTestId("runner-typing"));
    await waitFor(() => expect(screen.getByTestId("runner-word-match")).toBeTruthy(), { timeout: 4000 });
    fireEvent.click(screen.getByTestId("runner-word-match"));
    await waitFor(() => expect(screen.getAllByText(/단어 매칭/).length).toBeGreaterThan(0), {
      timeout: 4000,
    });
    await waitFor(
      () => expect(screen.getByText(/25 \/ 50/).textContent).toContain("릴레이 환산 50 / 100"),
      { timeout: 4000 }
    );
  });
});