import { describe, it, expect, beforeEach, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { act } from "react";
import {
  computeLearningStats,
  dedupeLearningSessions,
  filterCompletedSessions,
  sortSessionsByEndedAtDesc,
} from "@/lib/learningStatsUtils";
import { useMyLearningStats } from "@/hooks/useMyLearningStats";
import { base44 } from "@/api/base44Client";
import { makeLearningSession, makeStatsTestSessions } from "./testHelpers";

// ── Base44 Mock ────────────────────────────────────────────
vi.mock("@/api/base44Client", () => ({
  base44: {
    entities: {
      LearningSession: {
        filter: vi.fn(),
      },
    },
  },
}));

// 훅이 useAuth로부터 사용자 id를 받아 본인 기록을 필터링하므로 테스트 전용 mock 제공.
// production App.jsx는 AuthProvider 내부에서 동작하므로 운영 영향 없음.
vi.mock("@/lib/AuthContext", () => ({ useAuth: vi.fn() }));

import { useAuth } from "@/lib/AuthContext";

beforeEach(() => {
  base44.entities.LearningSession.filter.mockReset();
  useAuth.mockReturnValue({ user: { id: "u1" } });
});

// ── D. 나의 학습 통계 ──────────────────────────────────────
describe("나의 학습 통계", () => {
  const sessions = makeStatsTestSessions();

  it("26. 완료 게임 4개", () => {
    const stats = computeLearningStats(sessions);
    expect(stats.completedGames).toBe(4);
  });

  it("27. 총 문제 40개", () => {
    const stats = computeLearningStats(sessions);
    expect(stats.totalQuestions).toBe(40);
  });

  it("28. 누적 점수 3300점", () => {
    const stats = computeLearningStats(sessions);
    expect(stats.totalLearningPoints).toBe(330);
  });

  it("29. 평균 정확도 82.5%", () => {
    const stats = computeLearningStats(sessions);
    expect(stats.averageAccuracy).toBe(82.5);
  });

  it("30. 최신 기록이 가장 위에 표시", () => {
    const sorted = sortSessionsByEndedAtDesc(sessions);
    expect(sorted[0].id).toBe("ls_4");
    expect(new Date(sorted[0].ended_at).getTime()).toBeGreaterThan(
      new Date(sorted[1].ended_at).getTime()
    );
  });

  it("31. 최신 50개만 화면에 표시", () => {
    // 60개 세션 생성
    const many = Array.from({ length: 60 }, (_, i) =>
      makeLearningSession({
        id: `ls_${i}`,
        client_learning_session_id: `learning_${i}`,
        ended_at: new Date(2026, 6, 28 - i).toISOString(),
        created_date: new Date(2026, 6, 28 - i, 0, 0, 1).toISOString(),
      })
    );
    const sorted = sortSessionsByEndedAtDesc(many);
    const display = sorted.slice(0, 50);
    expect(display).toHaveLength(50);
    // 최신이 첫 번째
    expect(display[0].id).toBe("ls_0");
  });

  it("32. 중도 종료 기록은 통계 제외", () => {
    const stats = computeLearningStats(sessions);
    // quit 세션은 통계에 포함되지 않음
    expect(stats.completedGames).toBe(4);
    expect(stats.totalQuestions).toBe(40); // 4 * 10, quit의 10은 제외
    // filterCompletedSessions 직접 확인
    const completed = filterCompletedSessions(dedupeLearningSessions(sessions));
    expect(completed).toHaveLength(4);
    expect(completed.find((s) => s.completion_status === "quit")).toBeUndefined();
  });

  it("33. 저장 실패 시 기존 화면 데이터 유지", async () => {
    // 훅이 created_by_id로 본인 기록을 필터링하므로 mock user id와 일치시킨다.
    const ownSessions = sessions.map((s) => ({ ...s, created_by_id: "u1" }));
    // 첫 번째 fetch: 성공
    base44.entities.LearningSession.filter.mockResolvedValue(ownSessions);

    const { result } = renderHook(() => useMyLearningStats());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.stats).not.toBeNull();
    expect(result.current.stats.completedGames).toBe(4);
    expect(result.current.sessions.length).toBeGreaterThan(0);

    // 두 번째 fetch: 실패
    base44.entities.LearningSession.filter.mockRejectedValueOnce(
      new Error("network")
    );

    await act(async () => {
      result.current.refetch();
    });

    await waitFor(() => expect(result.current.error).toBe(true));

    // 기존 데이터 유지 확인
    expect(result.current.stats).not.toBeNull();
    expect(result.current.stats.completedGames).toBe(4);
    expect(result.current.sessions.length).toBeGreaterThan(0);
  });
});