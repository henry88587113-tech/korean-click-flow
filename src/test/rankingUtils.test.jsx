import { describe, it, expect } from "vitest";
import {
  getRankingKey,
  filterRankingEligibleSessions,
  compareRankingRecords,
  computePersonalBestRecords,
  computeComprehensiveScore,
  computeGlobalRanking,
  computePerGameRankings,
  findUserRank,
} from "@/lib/rankingUtils";

function makeSession(overrides = {}) {
  return {
    game_types: ["typing"],
    difficulty: "beginner",
    ranking_points: 800,
    accuracy_percent: 80,
    active_duration_seconds: 36,
    ended_at: "2026-07-29T10:00:00.000Z",
    created_date: "2026-07-29T10:00:00.000Z",
    completion_status: "completed",
    ranking_eligible: true,
    created_by_id: "user1",
    ...overrides,
  };
}

describe("owner_user_id 전환 (B-3B) — legacy/new 혼합 집계", () => {
  it("computeGlobalRanking: legacy(created_by_id)와 new(owner_user_id) 기록이 동일 사용자로 합산", () => {
    const sessions = [
      makeSession({ created_by_id: "u1", ranking_points: 500, ended_at: "2026-07-28T10:00:00.000Z" }),
      makeSession({
        created_by_id: "service_abc",
        owner_user_id: "u1",
        ranking_points: 700,
        ended_at: "2026-07-29T10:00:00.000Z",
      }),
    ];
    const ranking = computeGlobalRanking(sessions);
    expect(ranking).toHaveLength(1);
    expect(ranking[0].userId).toBe("u1");
  });

  it("computePerGameRankings: owner_user_id 기록도 동일 사용자로 그룹핑", () => {
    const sessions = [
      makeSession({ created_by_id: "u1", ranking_points: 800, correct_count: 8, total_questions: 10 }),
      makeSession({
        created_by_id: "service_abc",
        owner_user_id: "u1",
        ranking_points: 900,
        correct_count: 9,
        total_questions: 10,
        ended_at: "2026-07-30T10:00:00.000Z",
      }),
    ];
    const rankings = computePerGameRankings(sessions);
    const entries = rankings.get("typing|beginner") || [];
    expect(entries).toHaveLength(1);
    expect(entries[0].userId).toBe("u1");
  });
});

describe("getRankingKey", () => {
  it("게임타입+난이도 조합 키 반환", () => {
    expect(getRankingKey(makeSession({ game_types: ["typing"], difficulty: "beginner" }))).toBe("typing|beginner");
  });

  it("game_types가 비어있으면 null", () => {
    expect(getRankingKey(makeSession({ game_types: [] }))).toBeNull();
  });

  it("difficulty가 없으면 null", () => {
    expect(getRankingKey(makeSession({ difficulty: undefined }))).toBeNull();
  });
});

describe("filterRankingEligibleSessions", () => {
  it("완료 + ranking_eligible=true만 필터링", () => {
    const sessions = [
      makeSession({ id: "1", completion_status: "completed", ranking_eligible: true }),
      makeSession({ id: "2", completion_status: "quit", ranking_eligible: true }),
      makeSession({ id: "3", completion_status: "completed", ranking_eligible: false }),
      makeSession({ id: "4", completion_status: "timeout", ranking_eligible: true }),
    ];
    const result = filterRankingEligibleSessions(sessions);
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe("1");
  });

  it("빈 배열 입력 시 빈 배열", () => {
    expect(filterRankingEligibleSessions([])).toEqual([]);
  });
});

describe("compareRankingRecords", () => {
  it("점수가 높으면 상위", () => {
    const a = makeSession({ ranking_points: 900 });
    const b = makeSession({ ranking_points: 800 });
    expect(compareRankingRecords(a, b)).toBeLessThan(0);
  });

  it("같은 점수면 정확도가 높으면 상위", () => {
    const a = makeSession({ ranking_points: 800, accuracy_percent: 90 });
    const b = makeSession({ ranking_points: 800, accuracy_percent: 80 });
    expect(compareRankingRecords(a, b)).toBeLessThan(0);
  });

  it("같은 점수·정확도면 시간이 짧으면 상위", () => {
    const a = makeSession({ ranking_points: 800, accuracy_percent: 80, active_duration_seconds: 30 });
    const b = makeSession({ ranking_points: 800, accuracy_percent: 80, active_duration_seconds: 36 });
    expect(compareRankingRecords(a, b)).toBeLessThan(0);
  });

  it("모두 같으면 먼저 달성한 기록이 상위", () => {
    const a = makeSession({ ranking_points: 800, accuracy_percent: 80, elapsed_duration_seconds: 36, ended_at: "2026-07-28T10:00:00.000Z" });
    const b = makeSession({ ranking_points: 800, accuracy_percent: 80, elapsed_duration_seconds: 36, ended_at: "2026-07-29T10:00:00.000Z" });
    expect(compareRankingRecords(a, b)).toBeLessThan(0);
  });
});

describe("computePersonalBestRecords", () => {
  it("첫 기록 800점 → 개인 최고점 800점", () => {
    const sessions = [makeSession({ ranking_points: 800 })];
    const best = computePersonalBestRecords(sessions);
    expect(best.size).toBe(1);
    expect(best.get("typing|beginner").ranking_points).toBe(800);
  });

  it("재도전 600점 → 최고점 800점 유지", () => {
    const sessions = [
      makeSession({ ranking_points: 800, ended_at: "2026-07-28T10:00:00.000Z" }),
      makeSession({ ranking_points: 600, ended_at: "2026-07-29T10:00:00.000Z" }),
    ];
    const best = computePersonalBestRecords(sessions);
    expect(best.get("typing|beginner").ranking_points).toBe(800);
  });

  it("재도전 1000점 → 최고점 1000점 갱신", () => {
    const sessions = [
      makeSession({ ranking_points: 800, ended_at: "2026-07-28T10:00:00.000Z" }),
      makeSession({ ranking_points: 1000, ended_at: "2026-07-29T10:00:00.000Z" }),
    ];
    const best = computePersonalBestRecords(sessions);
    expect(best.get("typing|beginner").ranking_points).toBe(1000);
  });

  it("게임·난이도별로 별도 최고 기록", () => {
    const sessions = [
      makeSession({ game_types: ["typing"], difficulty: "beginner", ranking_points: 800 }),
      makeSession({ game_types: ["typing"], difficulty: "intermediate", ranking_points: 700 }),
      makeSession({ game_types: ["verb_typing"], difficulty: "beginner", ranking_points: 900 }),
    ];
    const best = computePersonalBestRecords(sessions);
    expect(best.size).toBe(3);
    expect(best.get("typing|beginner").ranking_points).toBe(800);
    expect(best.get("typing|intermediate").ranking_points).toBe(700);
    expect(best.get("verb_typing|beginner").ranking_points).toBe(900);
  });

  it("미완료 게임은 랭킹에서 제외", () => {
    const sessions = [
      makeSession({ ranking_points: 800, completion_status: "completed" }),
      makeSession({ ranking_points: 1000, completion_status: "quit" }),
    ];
    const best = computePersonalBestRecords(sessions);
    expect(best.get("typing|beginner").ranking_points).toBe(800);
  });

  it("ranking_eligible=false는 랭킹에서 제외", () => {
    const sessions = [
      makeSession({ ranking_points: 800, ranking_eligible: true }),
      makeSession({ ranking_points: 1000, ranking_eligible: false }),
    ];
    const best = computePersonalBestRecords(sessions);
    expect(best.get("typing|beginner").ranking_points).toBe(800);
  });
});

describe("computeComprehensiveScore", () => {
  it("게임·난이도별 최고점 합산", () => {
    const sessions = [
      makeSession({ game_types: ["typing"], difficulty: "beginner", ranking_points: 800 }),
      makeSession({ game_types: ["typing"], difficulty: "intermediate", ranking_points: 700 }),
      makeSession({ game_types: ["verb_typing"], difficulty: "beginner", ranking_points: 900 }),
    ];
    const best = computePersonalBestRecords(sessions);
    expect(computeComprehensiveScore(best)).toBe(240);
  });

  it("같은 게임 반복해도 최고점 1개만 합산", () => {
    const sessions = [
      makeSession({ ranking_points: 800, ended_at: "2026-07-28T10:00:00.000Z" }),
      makeSession({ ranking_points: 600, ended_at: "2026-07-29T10:00:00.000Z" }),
      makeSession({ ranking_points: 700, ended_at: "2026-07-30T10:00:00.000Z" }),
    ];
    const best = computePersonalBestRecords(sessions);
    expect(computeComprehensiveScore(best)).toBe(80);
  });

  it("빈 Map이면 0", () => {
    expect(computeComprehensiveScore(new Map())).toBe(0);
  });
});

describe("computeGlobalRanking", () => {
  it("여러 사용자 종합 점수순 정렬 및 순위 부여", () => {
    const allSessions = [
      // user1: 800 + 700 = 1500
      makeSession({ created_by_id: "user1", game_types: ["typing"], difficulty: "beginner", ranking_points: 800 }),
      makeSession({ created_by_id: "user1", game_types: ["typing"], difficulty: "intermediate", ranking_points: 700 }),
      // user2: 900 + 800 = 1700
      makeSession({ created_by_id: "user2", game_types: ["typing"], difficulty: "beginner", ranking_points: 900 }),
      makeSession({ created_by_id: "user2", game_types: ["verb_typing"], difficulty: "beginner", ranking_points: 800 }),
    ];
    const ranking = computeGlobalRanking(allSessions);
    expect(ranking).toHaveLength(2);
    expect(ranking[0].userId).toBe("user2");
    expect(ranking[0].comprehensiveScore).toBe(170);
    expect(ranking[0].rank).toBe(1);
    expect(ranking[1].userId).toBe("user1");
    expect(ranking[1].comprehensiveScore).toBe(150);
    expect(ranking[1].rank).toBe(2);
  });

  it("같은 종합 점수는 같은 순위", () => {
    const allSessions = [
      makeSession({ created_by_id: "user1", ranking_points: 800 }),
      makeSession({ created_by_id: "user2", game_types: ["verb_typing"], ranking_points: 800 }),
    ];
    const ranking = computeGlobalRanking(allSessions);
    expect(ranking[0].rank).toBe(1);
    expect(ranking[1].rank).toBe(1);
  });

  it("미완료 기록은 랭킹에서 제외", () => {
    const allSessions = [
      makeSession({ created_by_id: "user1", ranking_points: 800, completion_status: "completed" }),
      makeSession({ created_by_id: "user2", ranking_points: 1000, completion_status: "quit" }),
    ];
    const ranking = computeGlobalRanking(allSessions);
    expect(ranking).toHaveLength(1);
    expect(ranking[0].userId).toBe("user1");
  });
});

describe("computePerGameRankings", () => {
  it("게임·난이도별 랭킹 계산", () => {
    const allSessions = [
      makeSession({ created_by_id: "user1", game_types: ["typing"], difficulty: "beginner", ranking_points: 800 }),
      makeSession({ created_by_id: "user2", game_types: ["typing"], difficulty: "beginner", ranking_points: 900 }),
      makeSession({ created_by_id: "user1", game_types: ["verb_typing"], difficulty: "beginner", ranking_points: 700 }),
    ];
    const perGame = computePerGameRankings(allSessions);
    expect(perGame.size).toBe(2);
    const typingBeginner = perGame.get("typing|beginner");
    expect(typingBeginner[0].userId).toBe("user2");
    expect(typingBeginner[0].rank).toBe(1);
    expect(typingBeginner[1].userId).toBe("user1");
    expect(typingBeginner[1].rank).toBe(2);
  });

  it("같은 게임 반복 시 최고점만 랭킹에 반영", () => {
    const allSessions = [
      makeSession({ created_by_id: "user1", ranking_points: 800, ended_at: "2026-07-28T10:00:00.000Z" }),
      makeSession({ created_by_id: "user1", ranking_points: 600, ended_at: "2026-07-29T10:00:00.000Z" }),
      makeSession({ created_by_id: "user2", ranking_points: 700 }),
    ];
    const perGame = computePerGameRankings(allSessions);
    const typingBeginner = perGame.get("typing|beginner");
    expect(typingBeginner[0].userId).toBe("user1");
    expect(typingBeginner[0].comprehensiveScore).toBe(80);
    expect(typingBeginner[1].userId).toBe("user2");
    expect(typingBeginner[1].comprehensiveScore).toBe(70);
  });
});

describe("findUserRank", () => {
  it("특정 사용자 랭킹 엔트리 찾기", () => {
    const allSessions = [
      makeSession({ created_by_id: "user1", ranking_points: 800 }),
      makeSession({ created_by_id: "user2", ranking_points: 900 }),
    ];
    const ranking = computeGlobalRanking(allSessions);
    const found = findUserRank(ranking, "user1");
    expect(found).not.toBeNull();
    expect(found.userId).toBe("user1");
    expect(found.rank).toBe(2);
  });

  it("없는 사용자는 null", () => {
    const ranking = [];
    expect(findUserRank(ranking, "unknown")).toBeNull();
  });
});