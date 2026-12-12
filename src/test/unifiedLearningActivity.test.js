import { describe, it, expect } from "vitest";
import {
  buildUnifiedActivity,
  summarizeUnifiedActivity,
  buildUnifiedStudentRows,
  compareListenActivity,
  filterRowsBySource,
  rowsInPeriod,
  kstDayKey,
  kstWindowStartIso,
  SOURCE_GAME,
  SOURCE_LISTEN,
} from "@/lib/unifiedLearningActivity";

const gameSession = {
  id: "g1",
  created_by_id: "u1",
  owner_user_id: "u1",
  started_at: "2026-10-30T15:20:00.000Z",
  // UTC 15:30 = KST 2026-10-31 00:30 (자정 경계)
  ended_at: "2026-10-30T15:30:00.000Z",
  active_duration_seconds: 600,
  total_questions: 10,
  correct_count: 8,
  accuracy_percent: 80,
  completion_status: "completed",
  game_types: ["typing"],
  session_mode: "single",
  difficulty: "beginner",
  client_learning_session_id: "c1",
};

const listenSession = {
  id: "l1",
  owner_user_id: "u1",
  started_at: "2026-10-30T15:50:00.000Z",
  ended_at: "2026-10-30T16:00:00.000Z",
  listened_seconds: 120,
  sentence_play_count: 5,
  completed_play_count: 5,
  source_type: "official_book",
  book_id: "b1",
  book_title: "한국어 초급 1권",
  page_numbers: [2, 3],
};

const listenOnlySession = {
  id: "l2",
  owner_user_id: "u2",
  ended_at: "2026-10-30T10:00:00.000Z",
  listened_seconds: 60,
  sentence_play_count: 3,
  source_type: "official_book",
  book_title: "듣기교재",
  page_numbers: [3],
};

describe("unifiedLearningActivity", () => {
  it("KST 자정 경계를 넘는 세션을 KST 날짜로 귀속한다", () => {
    expect(kstDayKey("2026-10-30T15:30:00.000Z")).toBe("2026-10-31");
    expect(kstDayKey("2026-10-30T14:30:00.000Z")).toBe("2026-10-30");
  });

  it("게임과 듣기를 소스 구분과 함께 통합한다(중복 키 제거)", () => {
    const rows = buildUnifiedActivity({ gameSessions: [gameSession], listenSessions: [listenSession] });
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.key).sort()).toEqual(["game:g1", "listen:l1"]);
    expect(rows.find((r) => r.source === SOURCE_GAME).dateKey).toBe("2026-10-31");
    expect(rows.find((r) => r.source === SOURCE_LISTEN).dateKey).toBe("2026-10-31");
    // 같은 세션이 두 번 들어와도 중복 집계하지 않는다
    const dup = buildUnifiedActivity({ gameSessions: [gameSession, gameSession], listenSessions: [] });
    expect(dup).toHaveLength(1);
  });

  it("전체 학습 회원은 게임·듣기 합집합으로 계산한다", () => {
    const rows = buildUnifiedActivity({
      gameSessions: [gameSession],
      listenSessions: [listenSession, listenOnlySession],
    });
    const s = summarizeUnifiedActivity(rows, { now: new Date("2026-10-31T03:00:00.000Z") });
    expect(s.totalMembers).toBe(2); // u1 + u2
    expect(s.gameMembers).toBe(1);
    expect(s.listenMembers).toBe(2);
    expect(s.gameSeconds).toBe(600);
    expect(s.listenSeconds).toBe(180);
    expect(s.totalSeconds).toBe(780);
    expect(s.gameSessions).toBe(1);
    expect(s.listenSessions).toBe(2);
    expect(s.recentMembers).toBe(2);
  });

  it("게임 정확도에는 듣기 데이터가 섞이지 않는다", () => {
    const rows = buildUnifiedActivity({
      gameSessions: [gameSession],
      listenSessions: [listenSession],
    });
    const students = buildUnifiedStudentRows(rows, {
      now: new Date("2026-10-31T03:00:00.000Z"),
    });
    const u1 = students.find((r) => r.userId === "u1");
    expect(u1.avgAccuracy).toBe(80);
    expect(u1.totalQuestions).toBe(10);
    expect(u1.gameSeconds).toBe(600);
    expect(u1.listenSeconds).toBe(120);
    expect(u1.listenPlays).toBe(5);
    expect(u1.totalSeconds).toBe(720);
  });

  it("듣기 학습 증가는 듣기 지표만으로 계산한다", () => {
    const rows = buildUnifiedActivity({
      gameSessions: [gameSession],
      listenSessions: [listenSession],
    });
    const period = {
      currentStart: "2026-10-31",
      currentEnd: "2026-10-31",
      prevStart: "2026-10-24",
      prevEnd: "2026-10-30",
      days: 7,
    };
    const growth = compareListenActivity(rows, period);
    expect(growth.currentSeconds).toBe(120);
    expect(growth.prevSeconds).toBe(0);
    expect(growth.isNew).toBe(true);
    expect(growth.currentSessions).toBe(1);
  });

  it("소스·기간 필터가 정확히 동작한다", () => {
    const rows = buildUnifiedActivity({
      gameSessions: [gameSession],
      listenSessions: [listenSession],
    });
    expect(filterRowsBySource(rows, "listen")).toHaveLength(1);
    expect(filterRowsBySource(rows, "game")).toHaveLength(1);
    expect(filterRowsBySource(rows, "all")).toHaveLength(2);
    const period = { currentStart: "2026-10-31", currentEnd: "2026-10-31" };
    expect(rowsInPeriod(rows, period)).toHaveLength(2);
    expect(rowsInPeriod(rows, { currentStart: "2026-10-01", currentEnd: "2026-10-30" })).toHaveLength(0);
  });

  it("KST 조회 시작 시각은 한국 자정(00:00 KST)이다", () => {
    const iso = kstWindowStartIso(1, new Date("2026-10-31T03:00:00.000Z"));
    expect(iso).toBe("2026-10-30T15:00:00.000Z");
  });
});