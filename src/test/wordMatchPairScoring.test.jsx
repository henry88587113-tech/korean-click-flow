import { describe, it, expect } from "vitest";
import {
  buildWordMatchPayloads,
  parseWordMatchQuestion,
  rejudgeWordMatchRecords,
  WORD_MATCH_PAIR_COUNT,
} from "@shared/wordMatchJudge";
import {
  getMaxScoreForGameType,
  getRankingPointsForGameType,
  buildGameSessionPayload,
  buildLearningSessionPayload,
  isWordMatchGameType,
} from "@/lib/gameResultPayloadUtils";

// ── fixture: 5 pair 문제 (buildWordMatchPayloads → parseWordMatchQuestion) ──
const PAIRS = [
  { english: "apple", korean: "사과" },
  { english: "wake up", korean: "일어나다" },
  { english: "book", korean: "책" },
  { english: "run", korean: "달리다" },
  { english: "milk", korean: "우유" },
];

function makeParsed() {
  const built = buildWordMatchPayloads(PAIRS, "기본 단어");
  expect(built).not.toBeNull();
  const parsed = parseWordMatchQuestion(built.publicPayload, built.secretPayload);
  expect(parsed).not.toBeNull();
  return parsed;
}

const parsed = makeParsed();

// n개의 pair를 정확히 맞힌 사용자 답변(정답 조합) 생성
function answerWithMatchedPairs(n) {
  const leftIds = parsed.leftItems.map((item) => item.id);
  return JSON.stringify({
    pairs: leftIds.slice(0, n).map((leftId) => [leftId, parsed.pairMap[leftId]]),
    mistakes: 0,
  });
}

function makeRecord({ matched, answerStatus = "answered" }) {
  return {
    questionCode: "wm_test_0001",
    answerStatus,
    userAnswer: answerWithMatchedPairs(matched),
  };
}

function rejudge(records) {
  return rejudgeWordMatchRecords(records, { wm_test_0001: parsed });
}

// ── A. pair 단위 부분점수 0~5/5 ──────────────────────────────
describe("word_match pair 부분점수 (서버 재판정)", () => {
  it.each([
    [0, 0],
    [1, 1],
    [2, 2],
    [3, 3],
    [4, 4],
    [5, 5],
  ])("%d/5 매칭 → %d점", (matched, expected) => {
    const res = rejudge([makeRecord({ matched })]);
    expect(res.ok).toBe(true);
    expect(res.records[0].points).toBe(expected);
    expect(res.records[0].maxPoints).toBe(WORD_MATCH_PAIR_COUNT);
    expect(res.totalMatchedPairs).toBe(expected);
  });

  it("5/5만 isCorrect=true, 0~4/5는 false", () => {
    expect(rejudge([makeRecord({ matched: 5 })]).records[0].isCorrect).toBe(true);
    for (const matched of [0, 1, 2, 3, 4]) {
      expect(rejudge([makeRecord({ matched })]).records[0].isCorrect).toBe(false);
    }
  });

  it("시간 종료 3/5 → 맞힌 3쌍 점수 유지", () => {
    const res = rejudge([makeRecord({ matched: 3, answerStatus: "timeout" })]);
    expect(res.ok).toBe(true);
    expect(res.records[0].points).toBe(3);
    expect(res.records[0].isCorrect).toBe(false);
    expect(res.records[0].errorType).toBe("timeout");
  });

  it("시간 종료 5/5는 isCorrect=false 취급이라도 점수 5 유지", () => {
    const res = rejudge([makeRecord({ matched: 5, answerStatus: "timeout" })]);
    expect(res.records[0].points).toBe(5);
    expect(res.records[0].isCorrect).toBe(false);
  });

  it("잘못 연결한 pair는 점수로 인정하지 않는다", () => {
    const leftIds = parsed.leftItems.map((item) => item.id);
    const rightIds = parsed.rightItems.map((item) => item.id);
    // l1을 정답이 아닌 오른쪽 카드와 연결한 기록
    const wrongRight = rightIds.find((r) => r !== parsed.pairMap[leftIds[0]]);
    const record = {
      questionCode: "wm_test_0001",
      answerStatus: "answered",
      userAnswer: JSON.stringify({ pairs: [[leftIds[0], wrongRight]], mistakes: 1 }),
    };
    const res = rejudge([record]);
    expect(res.records[0].points).toBe(0);
    expect(res.records[0].isCorrect).toBe(false);
    expect(res.records[0].errorType).toBe("wrong_choice");
  });

  it("10문제 집계 — 실제 점수는 총 맞힌 pair 합(0~50)", () => {
    // 예: 문제별 5,4,3,2,1,0,5,4,3,2 = 29쌍
    const counts = [5, 4, 3, 2, 1, 0, 5, 4, 3, 2];
    const records = counts.map((matched) => ({
      questionCode: "wm_test_0001",
      answerStatus: "answered",
      userAnswer: answerWithMatchedPairs(matched),
    }));
    const res = rejudge(records);
    expect(res.totalMatchedPairs).toBe(29);
    expect(res.totalPairs).toBe(50);
  });
});

// ── B. 점수 체계 — word_match 0~50, 랭킹 ×2 환산 0~100 ────────
describe("word_match 점수 체계", () => {
  it("최대 점수: word_match 50, 다른 게임 100", () => {
    expect(getMaxScoreForGameType("word_match")).toBe(50);
    expect(getMaxScoreForGameType("typing")).toBe(100);
    expect(getMaxScoreForGameType("")).toBe(100);
  });

  it("랭킹 환산: word_match는 실제 점수 ×2 (0~100)", () => {
    expect(getRankingPointsForGameType("word_match", 0)).toBe(0);
    expect(getRankingPointsForGameType("word_match", 1)).toBe(2);
    expect(getRankingPointsForGameType("word_match", 25)).toBe(50);
    expect(getRankingPointsForGameType("word_match", 49)).toBe(98);
    expect(getRankingPointsForGameType("word_match", 50)).toBe(100);
  });

  it("기존 게임 랭킹 점수는 그대로 1:1 (영향 없음)", () => {
    expect(getRankingPointsForGameType("typing", 37)).toBe(37);
    expect(getRankingPointsForGameType("listening", 100)).toBe(100);
    expect(getRankingPointsForGameType("", 70)).toBe(70);
  });

  it("isWordMatchGameType — word_match만 true", () => {
    expect(isWordMatchGameType("word_match")).toBe(true);
    expect(isWordMatchGameType("typing")).toBe(false);
    expect(isWordMatchGameType(undefined)).toBe(false);
  });
});

// ── C. 저장 payload — pair 기준 집계 ────────────────────────
function makeWordMatchResultData(score) {
  const totalPairs = 50;
  return {
    gameType: "word_match",
    difficulty: "beginner",
    language: "korean",
    totalQuestions: 50,
    score,
    correctCount: score,
    wrongCount: totalPairs - score,
    startedAt: "2026-10-02T00:00:00.000Z",
    endedAt: "2026-10-02T00:05:00.000Z",
    clientSessionId: "cs_word_match",
    clientLearningSessionId: "cls_word_match",
    answerRecords: [],
  };
}

describe("word_match 저장 payload", () => {
  it("GameSession payload — max_score 50, score_percent는 50점 기준", () => {
    const payload = buildGameSessionPayload(makeWordMatchResultData(37));
    expect(payload.max_score).toBe(50);
    expect(payload.raw_score).toBe(37);
    expect(payload.score_percent).toBe(74);
    // answered_count = 정답+오답 pair 수(50)
    expect(payload.answered_count).toBe(50);
  });

  it("LearningSession payload — ranking_points는 실제 점수 ×2", () => {
    const payload = buildLearningSessionPayload(makeWordMatchResultData(37), true);
    expect(payload.total_max_score).toBe(50);
    expect(payload.ranking_points).toBe(74);
    expect(payload.ranking_eligible).toBe(true);
    expect(payload.score_percent).toBe(74);
    expect(payload.result_summary).toContain("37쌍");
  });

  it("만점 50 → ranking_points 100", () => {
    const payload = buildLearningSessionPayload(makeWordMatchResultData(50), true);
    expect(payload.ranking_points).toBe(100);
    expect(payload.total_max_score).toBe(50);
    expect(payload.score_percent).toBe(100);
  });
});