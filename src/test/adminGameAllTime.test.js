import { describe, it, expect } from "vitest";
import { mergeGameAllTimeRows } from "@/lib/adminGameAllTime";

describe("mergeGameAllTimeRows — 관리자 게임 누적 집계", () => {
  it("신규(owner_user_id) 기록을 회원별로 합산한다", () => {
    const map = mergeGameAllTimeRows([
      {
        owner_user_id: "u1",
        count: 3,
        sum_active_duration_seconds: 300,
        max_ended_at: "2026-11-10T00:00:00Z",
      },
    ]);
    expect(map.u1).toEqual({ seconds: 300, sessions: 3, lastAt: "2026-11-10T00:00:00Z" });
  });

  it("소유자 필드가 비어 있는 레거시 기록은 created_by_id 회원에게 합산한다", () => {
    const map = mergeGameAllTimeRows(
      [{ owner_user_id: "u1", count: 2, sum_active_duration_seconds: 200, max_ended_at: "2026-11-01T00:00:00Z" }],
      [{ created_by_id: "u1", count: 5, sum_active_duration_seconds: 500, max_ended_at: "2026-10-16T12:54:14Z" }]
    );
    expect(map.u1).toEqual({ seconds: 700, sessions: 7, lastAt: "2026-11-01T00:00:00Z" });
  });

  it("소유자를 알 수 없는 기록은 다른 회원에게 임의 귀속하지 않는다", () => {
    const map = mergeGameAllTimeRows(
      [{ owner_user_id: null, count: 10, sum_active_duration_seconds: 999 }],
      [{ created_by_id: "", count: 4, sum_active_duration_seconds: 111 }]
    );
    expect(Object.keys(map)).toHaveLength(0);
  });
});