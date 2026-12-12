import { describe, it, expect, beforeEach, vi } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { useMyLearningHistory } from "@/hooks/useMyLearningHistory";
import { base44 } from "@/api/base44Client";

vi.mock("@/api/base44Client", () => ({
  base44: {
    entities: {
      LearningSession: { filter: vi.fn() },
      TextbookStudySession: { filter: vi.fn() },
      ListenRepeatLearningSession: { filter: vi.fn() },
      ExamAttempt: { filter: vi.fn() },
      Textbook: { filter: vi.fn() },
    },
  },
}));

vi.mock("@/lib/AuthContext", () => ({ useAuth: vi.fn() }));

import { useAuth } from "@/lib/AuthContext";

const MINUTE = 60 * 1000;
const BASE = Date.parse("2026-11-01T00:00:00Z");

function makeGameSessions(count) {
  return Array.from({ length: count }, (_, i) => ({
    id: `ls-${i}`,
    owner_user_id: "u1",
    completion_status: "completed",
    ended_at: new Date(BASE - i * MINUTE).toISOString(),
    created_date: new Date(BASE - i * MINUTE).toISOString(),
    game_types: ["typing"],
    session_mode: "single",
    total_questions: 10,
    correct_count: 8,
  }));
}

/**
 * 커서/오프셋 두 호출 형태를 모두 지원하는 filter 목.
 * 커서는 마지막으로 받은 레코드 id를 쓰는 안정 커서(서버 커서와 동일한 성질)로 흉내낸다.
 */
function pagedFilter(rows) {
  return vi.fn(async (_query, options, limit, skip = 0) => {
    if (options && typeof options === "object") {
      const size = options.limit ?? 30;
      let start = 0;
      if (options.cursor) {
        const idx = rows.findIndex((r) => r.id === options.cursor);
        start = idx < 0 ? rows.length : idx + 1;
      }
      const items = rows.slice(start, start + size);
      return {
        items,
        next_cursor: items.length > 0 ? items[items.length - 1].id : null,
        has_more: start + items.length < rows.length,
      };
    }
    return rows.slice(skip, skip + limit);
  });
}

const emptyFilter = () => vi.fn(async () => []);

beforeEach(() => {
  useAuth.mockReturnValue({ user: { id: "u1" } });
  base44.entities.LearningSession.filter.mockReset();
  base44.entities.TextbookStudySession.filter.mockReset();
  base44.entities.ListenRepeatLearningSession.filter.mockReset();
  base44.entities.ExamAttempt.filter.mockReset();
  base44.entities.Textbook.filter.mockReset();
  base44.entities.Textbook.filter.mockImplementation(async () => []);
  base44.entities.TextbookStudySession.filter.mockImplementation(emptyFilter());
  base44.entities.ListenRepeatLearningSession.filter.mockImplementation(emptyFilter());
  base44.entities.ExamAttempt.filter.mockImplementation(emptyFilter());
});

async function drain(result, maxCalls = 60) {
  for (let i = 0; i < maxCalls; i++) {
    if (!result.current.hasMore) break;
    await act(async () => {
      await result.current.loadMore();
    });
  }
}

describe("useMyLearningHistory — 서버 페이지네이션", () => {
  it("50건을 넘는 과거 게임 기록을 끝까지 조회한다(173건)", async () => {
    const sessions = makeGameSessions(173);
    base44.entities.LearningSession.filter.mockImplementation(pagedFilter(sessions));

    const { result } = renderHook(() =>
      useMyLearningHistory({ enabled: true, filter: "all", initialCount: 10, pageSize: 10 })
    );

    await waitFor(() => expect(result.current.rows).toHaveLength(10));
    await drain(result);

    expect(result.current.rows).toHaveLength(173);
    expect(result.current.error).toBe(false);

    // 마지막(가장 오래된) 기록까지 도달
    const oldest = sessions[sessions.length - 1];
    expect(result.current.rows[result.current.rows.length - 1].id).toBe(oldest.id);

    // 중복 없음
    const keys = result.current.rows.map((r) => r.key);
    expect(new Set(keys).size).toBe(keys.length);

    // 날짜 내림차순 유지
    const times = result.current.rows.map((r) => r.at);
    expect([...times].sort((a, b) => b - a)).toEqual(times);
  });

  it("본인 기록만 서버에서 조회한다(레거시 created_by_id 포함)", async () => {
    base44.entities.LearningSession.filter.mockImplementation(pagedFilter(makeGameSessions(3)));

    const { result } = renderHook(() =>
      useMyLearningHistory({ enabled: true, filter: "all", initialCount: 10, pageSize: 10 })
    );
    await waitFor(() => expect(result.current.rows.length).toBe(3));

    const [query] = base44.entities.LearningSession.filter.mock.calls[0];
    expect(query).toEqual({
      $or: [{ owner_user_id: "u1" }, { created_by_id: "u1" }],
    });
  });

  it("교재/듣기/시험 기록을 날짜순으로 병합한다", async () => {
    base44.entities.LearningSession.filter.mockImplementation(pagedFilter(makeGameSessions(2)));
    base44.entities.TextbookStudySession.filter.mockImplementation(
      pagedFilter([
        {
          id: "tb-1",
          owner_user_id: "u1",
          textbook_slug: "korean-beginner-a1-2",
          started_at: new Date(BASE - 5 * MINUTE).toISOString(),
        },
      ])
    );
    base44.entities.ListenRepeatLearningSession.filter.mockImplementation(
      pagedFilter([
        {
          id: "li-1",
          owner_user_id: "u1",
          listened_seconds: 120,
          sentence_play_count: 2,
          ended_at: new Date(BASE - 1 * MINUTE).toISOString(),
        },
      ])
    );
    base44.entities.ExamAttempt.filter.mockImplementation(
      pagedFilter([
        {
          id: "ex-1",
          owner_user_id: "u1",
          exam_title: "말문클릭 한국어 시험",
          status: "graded",
          is_level_test: false,
          submitted_at: new Date(BASE - 3 * MINUTE).toISOString(),
        },
        {
          id: "ex-admin",
          owner_user_id: "u1",
          is_test_attempt: true,
          submitted_at: new Date(BASE).toISOString(),
        },
        {
          id: "ex-level",
          owner_user_id: "u1",
          is_level_test: true,
          status: "graded",
          submitted_at: new Date(BASE - 10 * MINUTE).toISOString(),
        },
      ])
    );

    const { result } = renderHook(() =>
      useMyLearningHistory({ enabled: true, filter: "all", initialCount: 10, pageSize: 10 })
    );
    await waitFor(() => expect(result.current.rows.length).toBe(6));

    expect(result.current.rows.map((r) => r.kind)).toEqual([
      "game",
      "listen",
      "game",
      "exam",
      "textbook",
      "exam",
    ]);
    // 관리자 테스트 응시는 제외되고 레벨테스트는 시험으로 포함된다
    const examIds = result.current.rows.filter((r) => r.kind === "exam").map((r) => r.id);
    expect(examIds).toEqual(["ex-1", "ex-level"]);
  });

  it("학습 종류 필터는 해당 소스만 조회한다", async () => {
    base44.entities.TextbookStudySession.filter.mockImplementation(
      pagedFilter([
        {
          id: "tb-1",
          owner_user_id: "u1",
          textbook_slug: "korean-beginner-a1-1",
          started_at: new Date(BASE).toISOString(),
        },
      ])
    );

    const { result } = renderHook(() =>
      useMyLearningHistory({ enabled: true, filter: "textbook", initialCount: 10, pageSize: 10 })
    );
    await waitFor(() => expect(result.current.rows.length).toBe(1));

    expect(base44.entities.LearningSession.filter).not.toHaveBeenCalled();
    expect(base44.entities.ListenRepeatLearningSession.filter).not.toHaveBeenCalled();
    expect(base44.entities.ExamAttempt.filter).not.toHaveBeenCalled();
    expect(result.current.rows[0].kind).toBe("textbook");
  });

  it("기록 0건은 오류가 아니다", async () => {
    base44.entities.LearningSession.filter.mockImplementation(emptyFilter());
    const { result } = renderHook(() =>
      useMyLearningHistory({ enabled: true, filter: "all", initialCount: 10, pageSize: 10 })
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.rows).toHaveLength(0);
    expect(result.current.error).toBe(false);
    expect(result.current.hasMore).toBe(false);
  });

  it("조회 실패는 오류로 노출하고 재시도로 복구한다", async () => {
    base44.entities.LearningSession.filter.mockImplementation(async () => {
      throw new Error("network");
    });

    const { result } = renderHook(() =>
      useMyLearningHistory({ enabled: true, filter: "all", initialCount: 10, pageSize: 10 })
    );
    await waitFor(() => expect(result.current.error).toBe(true));
    expect(result.current.rows).toHaveLength(0);

    base44.entities.LearningSession.filter.mockImplementation(pagedFilter(makeGameSessions(2)));
    await act(async () => {
      await result.current.retry();
    });
    await waitFor(() => expect(result.current.rows.length).toBe(2));
    expect(result.current.error).toBe(false);
  });
});

describe("useMyLearningHistory — 정렬 정확성과 페이지 안전성", () => {
  it("정렬 필드가 활동 시각과 달라도(updated_date 드리프트) 전체 최신순을 유지한다", async () => {
    const pages = [
      {
        items: [
          {
            id: "t-old",
            owner_user_id: "u1",
            ended_at: new Date(BASE - 120 * MINUTE).toISOString(),
            // 관리자 수정 등으로 updated_date만 최신인 기록
            updated_date: new Date(BASE).toISOString(),
          },
        ],
        next_cursor: "c1",
        has_more: true,
      },
      {
        items: [
          {
            id: "t-new",
            owner_user_id: "u1",
            ended_at: new Date(BASE - 60 * MINUTE).toISOString(),
            updated_date: new Date(BASE - 60 * MINUTE).toISOString(),
          },
        ],
        next_cursor: null,
        has_more: false,
      },
    ];
    let call = 0;
    base44.entities.TextbookStudySession.filter.mockImplementation(async () => {
      const page = pages[Math.min(call, pages.length - 1)];
      call += 1;
      return page;
    });
    base44.entities.LearningSession.filter.mockImplementation(
      pagedFilter([
        {
          id: "g1",
          owner_user_id: "u1",
          completion_status: "completed",
          ended_at: new Date(BASE - 90 * MINUTE).toISOString(),
        },
      ])
    );

    const { result } = renderHook(() =>
      useMyLearningHistory({ enabled: true, filter: "all", initialCount: 10, pageSize: 10 })
    );
    await waitFor(() => expect(result.current.rows.length).toBe(3));

    expect(result.current.rows.map((r) => r.id)).toEqual(["t-new", "g1", "t-old"]);
    const times = result.current.rows.map((r) => r.at);
    expect([...times].sort((a, b) => b - a)).toEqual(times);
  });

  it("조회 중 새 기록이 저장되어도 페이지 이동 시 중복·누락이 없다", async () => {
    const original = makeGameSessions(40);
    const rows = [...original];
    base44.entities.LearningSession.filter.mockImplementation(pagedFilter(rows));

    const { result } = renderHook(() =>
      useMyLearningHistory({ enabled: true, filter: "all", initialCount: 10, pageSize: 10 })
    );
    await waitFor(() => expect(result.current.rows).toHaveLength(10));

    // 조회 도중 더 최근 기록 2건이 저장됨(가장 앞)
    rows.unshift(
      {
        id: "new-1",
        owner_user_id: "u1",
        completion_status: "completed",
        ended_at: new Date(BASE + 2 * MINUTE).toISOString(),
      },
      {
        id: "new-2",
        owner_user_id: "u1",
        completion_status: "completed",
        ended_at: new Date(BASE + 1 * MINUTE).toISOString(),
      }
    );

    await drain(result);

    const keys = result.current.rows.map((r) => r.key);
    expect(new Set(keys).size).toBe(keys.length);
    // 기존 40건은 하나도 빠지지 않는다
    for (const s of original) expect(keys).toContain(`game:${s.id}`);

    const times = result.current.rows.map((r) => r.at);
    expect([...times].sort((a, b) => b - a)).toEqual(times);
  });
});