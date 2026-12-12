import { describe, it, expect } from "vitest";
import {
  computePersonalBestRecords,
  computeComprehensiveStats,
  computeGlobalRanking,
} from "@/lib/rankingUtils";

function makeSession(overrides = {}) {
  return {
    game_types: ["typing"],
    difficulty: "beginner",
    ranking_points: 800,
    accuracy_percent: 80,
    correct_count: 8,
    total_questions: 10,
    active_duration_seconds: 36,
    ended_at: "2026-07-29T10:00:00.000Z",
    created_date: "2026-07-29T10:00:00.000Z",
    completion_status: "completed",
    ranking_eligible: true,
    created_by_id: "user1",
    ...overrides,
  };
}

// ── 종합 랭킹 집산 ──────────────────────────────────────────
describe("종합 랭킹 집산", () => {
  it("1. 게임+난이도별 최고 기록 1개만 종합점수에 합산", () => {
    const sessions = [
      makeSession({ created_by_id: "u1", ranking_points: 800, ended_at: "2026-07-28T10:00:00.000Z" }),
      makeSession({ created_by_id: "u1", ranking_points: 600, ended_at: "2026-07-29T10:00:00.000Z" }),
    ];
    const best = computePersonalBestRecords(sessions);
    const stats = computeComprehensiveStats(best);
    expect(stats.comprehensiveScore).toBe(80);
  });

  it("2. 낮은 재도전 기록은 종합점수에 추가되지 않음", () => {
    const sessions = [
      makeSession({ created_by_id: "u1", ranking_points: 900, active_duration_seconds: 30, ended_at: "2026-07-28T10:00:00.000Z" }),
      makeSession({ created_by_id: "u1", ranking_points: 500, active_duration_seconds: 50, ended_at: "2026-07-29T10:00:00.000Z" }),
    ];
    const best = computePersonalBestRecords(sessions);
    const stats = computeComprehensiveStats(best);
    expect(stats.comprehensiveScore).toBe(90);
    expect(stats.comprehensiveActiveDurationSeconds).toBe(30);
  });

  it("3. 더 높은 최고 기록은 기존 최고 기록을 교체", () => {
    const sessions = [
      makeSession({ created_by_id: "u1", ranking_points: 800, ended_at: "2026-07-28T10:00:00.000Z" }),
      makeSession({ created_by_id: "u1", ranking_points: 1000, ended_at: "2026-07-29T10:00:00.000Z" }),
    ];
    const best = computePersonalBestRecords(sessions);
    const stats = computeComprehensiveStats(best);
    expect(stats.comprehensiveScore).toBe(100);
  });

  it("4. 종합 정확도는 총 정답/총 문제의 가중 계산", () => {
    const sessions = [
      makeSession({ created_by_id: "u1", game_types: ["typing"], difficulty: "beginner", correct_count: 9, total_questions: 10, ranking_points: 900 }),
      makeSession({ created_by_id: "u1", game_types: ["verb_typing"], difficulty: "beginner", correct_count: 18, total_questions: 20, ranking_points: 800 }),
    ];
    const best = computePersonalBestRecords(sessions);
    const stats = computeComprehensiveStats(best);
    expect(stats.comprehensiveAccuracy).toBeCloseTo(90, 5);
  });

  it("5. 종합 active 시간은 최고 기록들의 active 시간 합계", () => {
    const sessions = [
      makeSession({ created_by_id: "u1", game_types: ["typing"], difficulty: "beginner", active_duration_seconds: 40, ranking_points: 900 }),
      makeSession({ created_by_id: "u1", game_types: ["verb_typing"], difficulty: "beginner", active_duration_seconds: 50, ranking_points: 800 }),
    ];
    const best = computePersonalBestRecords(sessions);
    const stats = computeComprehensiveStats(best);
    expect(stats.comprehensiveActiveDurationSeconds).toBe(90);
  });

  it("종합 달성일은 포함된 최고 기록 중 가장 늦은 ended_at", () => {
    const sessions = [
      makeSession({ created_by_id: "u1", game_types: ["typing"], difficulty: "beginner", ranking_points: 900, ended_at: "2026-07-28T10:00:00.000Z" }),
      makeSession({ created_by_id: "u1", game_types: ["verb_typing"], difficulty: "beginner", ranking_points: 800, ended_at: "2026-07-30T10:00:00.000Z" }),
    ];
    const best = computePersonalBestRecords(sessions);
    const stats = computeComprehensiveStats(best);
    expect(stats.comprehensiveAchievedAt).toBe("2026-07-30T10:00:00.000Z");
  });
});

// ── 종합 랭킹 정렬 ──────────────────────────────────────────
describe("종합 랭킹 정렬", () => {
  it("6. 종합점수 동점 시 정확도 높은 학생 우선", () => {
    const all = [
      makeSession({ created_by_id: "u1", game_types: ["typing"], difficulty: "beginner", ranking_points: 900, correct_count: 9, total_questions: 10 }),
      makeSession({ created_by_id: "u1", game_types: ["verb_typing"], difficulty: "beginner", ranking_points: 800, correct_count: 8, total_questions: 10 }),
      makeSession({ created_by_id: "u2", game_types: ["typing"], difficulty: "beginner", ranking_points: 900, correct_count: 10, total_questions: 10 }),
      makeSession({ created_by_id: "u2", game_types: ["verb_typing"], difficulty: "beginner", ranking_points: 800, correct_count: 9, total_questions: 10 }),
    ];
    const ranking = computeGlobalRanking(all);
    expect(ranking[0].userId).toBe("u2");
    expect(ranking[0].rank).toBe(1);
    expect(ranking[1].userId).toBe("u1");
    expect(ranking[1].rank).toBe(2);
  });

  it("7. 정확도도 같으면 active 시간이 짧은 학생 우선", () => {
    const all = [
      makeSession({ created_by_id: "u1", game_types: ["typing"], difficulty: "beginner", ranking_points: 900, correct_count: 9, total_questions: 10, active_duration_seconds: 50 }),
      makeSession({ created_by_id: "u1", game_types: ["verb_typing"], difficulty: "beginner", ranking_points: 800, correct_count: 9, total_questions: 10, active_duration_seconds: 50 }),
      makeSession({ created_by_id: "u2", game_types: ["typing"], difficulty: "beginner", ranking_points: 900, correct_count: 9, total_questions: 10, active_duration_seconds: 40 }),
      makeSession({ created_by_id: "u2", game_types: ["verb_typing"], difficulty: "beginner", ranking_points: 800, correct_count: 9, total_questions: 10, active_duration_seconds: 40 }),
    ];
    const ranking = computeGlobalRanking(all);
    expect(ranking[0].userId).toBe("u2");
    expect(ranking[1].userId).toBe("u1");
  });

  it("8. 시간도 같으면 종합 달성일이 빠른 학생 우선", () => {
    const base = { ranking_points: 900, correct_count: 9, total_questions: 10, active_duration_seconds: 50 };
    const all = [
      makeSession({ created_by_id: "u1", game_types: ["typing"], difficulty: "beginner", ...base, ended_at: "2026-07-30T10:00:00.000Z" }),
      makeSession({ created_by_id: "u1", game_types: ["verb_typing"], difficulty: "beginner", ranking_points: 800, correct_count: 9, total_questions: 10, active_duration_seconds: 50, ended_at: "2026-07-30T10:00:00.000Z" }),
      makeSession({ created_by_id: "u2", game_types: ["typing"], difficulty: "beginner", ...base, ended_at: "2026-07-28T10:00:00.000Z" }),
      makeSession({ created_by_id: "u2", game_types: ["verb_typing"], difficulty: "beginner", ranking_points: 800, correct_count: 9, total_questions: 10, active_duration_seconds: 50, ended_at: "2026-07-28T10:00:00.000Z" }),
    ];
    const ranking = computeGlobalRanking(all);
    expect(ranking[0].userId).toBe("u2");
    expect(ranking[1].userId).toBe("u1");
  });

  it("9. 모든 비교값이 같으면 공동 순위", () => {
    const all = [
      makeSession({ created_by_id: "u1", game_types: ["typing"], difficulty: "beginner", ranking_points: 900, correct_count: 9, total_questions: 10, active_duration_seconds: 50, ended_at: "2026-07-29T10:00:00.000Z" }),
      makeSession({ created_by_id: "u2", game_types: ["verb_typing"], difficulty: "beginner", ranking_points: 900, correct_count: 9, total_questions: 10, active_duration_seconds: 50, ended_at: "2026-07-29T10:00:00.000Z" }),
    ];
    const ranking = computeGlobalRanking(all);
    expect(ranking[0].rank).toBe(1);
    expect(ranking[1].rank).toBe(1);
  });

  it("12. 미완료(quit)는 제외, completed는 ranking_eligible 여부와 무관하게 누적(V1)", () => {
    // 신규 누적 정책: completion_status=completed 면 ranking_eligible=false(릴레이 등)도 누적 합산.
    const all = [
      makeSession({ created_by_id: "u1", ranking_points: 900, completion_status: "completed", ranking_eligible: true, client_learning_session_id: "s1" }),
      makeSession({ created_by_id: "u1", ranking_points: 1000, completion_status: "quit", ranking_eligible: true, client_learning_session_id: "s2" }),
      makeSession({ created_by_id: "u1", ranking_points: 1000, completion_status: "completed", ranking_eligible: false, client_learning_session_id: "s3" }),
    ];
    const ranking = computeGlobalRanking(all);
    expect(ranking).toHaveLength(1);
    // 900(→90) + 1000(→100) = 190. quit 1000은 completion_status 필터로 제외.
    expect(ranking[0].comprehensiveScore).toBe(190);
  });

  it("13. 같은 게임 반복 100점도 매번 누적 합산(best-per-game 제한 제거)", () => {
    const all = [
      makeSession({ created_by_id: "u1", ranking_points: 1000, client_learning_session_id: "r1" }),
      makeSession({ created_by_id: "u1", ranking_points: 1000, client_learning_session_id: "r2" }),
      makeSession({ created_by_id: "u1", ranking_points: 800, client_learning_session_id: "r3" }),
    ];
    const ranking = computeGlobalRanking(all);
    expect(ranking[0].comprehensiveScore).toBe(280);
  });

  it("14. 릴레이 세션은 원본 ranking_points를 그대로 누적(단판 100점 정규화 미적용)", () => {
    const all = [
      makeSession({ created_by_id: "u1", session_mode: "relay", game_types: ["typing", "fill_blank"], difficulty: "beginner", ranking_points: 450, correct_count: 45, total_questions: 50, client_learning_session_id: "relay1" }),
      makeSession({ created_by_id: "u1", session_mode: "single", game_types: ["typing"], difficulty: "beginner", ranking_points: 100, correct_count: 10, total_questions: 10, client_learning_session_id: "single1" }),
    ];
    const ranking = computeGlobalRanking(all);
    // relay 450(원본 그대로) + single 100 = 550
    expect(ranking[0].comprehensiveScore).toBe(550);
  });

  it("15. 중복 client_learning_session_id는 1회만 누적(중복 누적 금지)", () => {
    const all = [
      makeSession({ created_by_id: "u1", ranking_points: 1000, client_learning_session_id: "dup1", created_date: "2026-07-28T10:00:00.000Z" }),
      makeSession({ created_by_id: "u1", ranking_points: 1000, client_learning_session_id: "dup1", created_date: "2026-07-29T10:00:00.000Z" }),
    ];
    const ranking = computeGlobalRanking(all);
    expect(ranking[0].comprehensiveScore).toBe(100);
  });
});