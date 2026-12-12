import { describe, it, expect } from "vitest";
import {
  buildExtraLearningRows,
  summarizeExtraLearning,
  extraRowsInPeriod,
  examActivityAt,
  isCountedExamAttempt,
  isCountedTextbookSession,
  buildLastActivityMap,
  mergeLastActivityIntoAllTime,
  SOURCE_TEXTBOOK,
  SOURCE_EXAM,
} from "@/lib/adminExtraLearningSources";
import {
  buildUnifiedActivity,
  summarizeUnifiedActivity,
  buildUnifiedStudentRows,
} from "@/lib/unifiedLearningActivity";

const TZ = "Asia/Seoul";

// KST 2026-11-11 16:00
const textbookSession = {
  id: "t1",
  owner_user_id: "u1",
  textbook_slug: "a1",
  started_at: "2026-11-11T06:50:00.000Z",
  ended_at: "2026-11-11T07:00:00.000Z",
  active_seconds: 300,
};

const textbookZero = {
  id: "t2",
  owner_user_id: "u1",
  textbook_slug: "a1",
  ended_at: "2026-11-11T07:10:00.000Z",
  active_seconds: 0,
};

// 채점이 다음 날(11-12)에 이뤄진 응시 — 제출은 11-11.
const examGraded = {
  id: "e1",
  owner_user_id: "u2",
  exam_title: "모의고사",
  status: "graded",
  started_at: "2026-11-11T06:00:00.000Z",
  submitted_at: "2026-11-11T06:25:00.000Z",
  graded_at: "2026-11-12T01:00:00.000Z",
  updated_date: "2026-11-12T01:00:00.000Z",
  score_percent: 80,
  max_score: 100,
};

const examInProgress = {
  id: "e2",
  owner_user_id: "u2",
  status: "in_progress",
  started_at: "2026-11-11T08:00:00.000Z",
  submitted_at: null,
  graded_at: null,
  score_percent: 0,
  max_score: 100,
};

describe("시험 학습 인정 시각", () => {
  it("관리자 채점·수정 시각이 아니라 제출시각을 쓴다", () => {
    expect(examActivityAt(examGraded)).toBe(examGraded.submitted_at);
  });

  it("제출 전 응시는 시작시각을 쓴다", () => {
    expect(examActivityAt(examInProgress)).toBe(examInProgress.started_at);
  });

  it("중단·관리자 테스트 응시는 학습으로 인정하지 않는다", () => {
    expect(isCountedExamAttempt({ ...examGraded, status: "abandoned" })).toBe(false);
    expect(isCountedExamAttempt({ ...examGraded, is_test_attempt: true })).toBe(false);
    expect(isCountedExamAttempt(examGraded)).toBe(true);
    expect(isCountedExamAttempt(examInProgress)).toBe(true);
  });

  it("채점 시각이 다음 날이어도 학습일은 제출일(11-11)로 계산한다", () => {
    const { examRows } = buildExtraLearningRows({ examAttempts: [examGraded], timezone: TZ });
    expect(examRows).toHaveLength(1);
    expect(examRows[0].dateKey).toBe("2026-11-11");
    expect(examRows[0].source).toBe(SOURCE_EXAM);
    expect(examRows[0].score).toBe(80);
  });
});

describe("교재 읽기 학습 세션", () => {
  it("0초 세션은 학습 기록으로 세지 않는다", () => {
    expect(isCountedTextbookSession(textbookSession)).toBe(true);
    expect(isCountedTextbookSession(textbookZero)).toBe(false);
  });

  it("ended_at이 없으면 마지막 하트비트를 활동 시각으로 쓴다", () => {
    const { textbookRows } = buildExtraLearningRows({
      textbookSessions: [
        { id: "t9", owner_user_id: "u3", last_heartbeat_at: "2026-11-09T12:00:00.000Z", active_seconds: 120 },
      ],
      timezone: TZ,
    });
    expect(textbookRows[0].atIso).toBe("2026-11-09T12:00:00.000Z");
    expect(textbookRows[0].dateKey).toBe("2026-11-09");
    expect(textbookRows[0].seconds).toBe(120);
  });

  it("중복 세션은 한 번만 집계한다", () => {
    const { rows } = buildExtraLearningRows({
      textbookSessions: [textbookSession, textbookSession],
      timezone: TZ,
    });
    expect(rows).toHaveLength(1);
  });
});

describe("통합 요약 — 별도 항목 + 회원 합집합", () => {
  const gameSession = {
    id: "g1",
    owner_user_id: "u1",
    ended_at: "2026-11-11T07:00:00.000Z",
    active_duration_seconds: 600,
    total_questions: 10,
    correct_count: 8,
    accuracy_percent: 80,
    game_types: ["typing"],
    completion_status: "completed",
  };
  const listenSession = {
    id: "l1",
    owner_user_id: "u3",
    started_at: "2026-11-11T05:00:00.000Z",
    ended_at: "2026-11-11T05:05:00.000Z",
    listened_seconds: 120,
    sentence_play_count: 5,
  };

  const baseRows = buildUnifiedActivity({
    gameSessions: [gameSession],
    listenSessions: [listenSession],
    timezone: TZ,
  });

  it("전체 회원은 4종 합집합, 시간·점수는 종류별로 분리한다", () => {
    const extra = buildExtraLearningRows({
      textbookSessions: [textbookSession],
      examAttempts: [examGraded, { ...examGraded, id: "e3", score_percent: 60 }],
      timezone: TZ,
    });
    const s = summarizeUnifiedActivity(baseRows, { extraRows: extra.rows, timezone: TZ });

    expect(s.totalMembers).toBe(3); // u1(게임·교재), u3(듣기), u2(시험)
    expect(s.gameMembers).toBe(1);
    expect(s.listenMembers).toBe(1);
    expect(s.textbookMembers).toBe(1);
    expect(s.examMembers).toBe(1);

    // 기존 정의 유지: 전체 학습시간 = 게임 + 듣기
    expect(s.totalSeconds).toBe(720);
    expect(s.textbookSeconds).toBe(300);
    expect(s.textbookSessions).toBe(1);
    expect(s.examSessions).toBe(2);
    expect(s.examAvgScore).toBe(70);
  });

  it("추가 소스가 없으면 기존 결과와 동일하다", () => {
    const s = summarizeUnifiedActivity(baseRows, { timezone: TZ });
    expect(s.totalMembers).toBe(2);
    expect(s.textbookMembers).toBe(0);
    expect(s.examSessions).toBe(0);
    expect(s.examAvgScore).toBe(null);
  });
});

describe("학생별 최근 학습일 — 게임 없이 교재·시험만 한 회원", () => {
  it("교재만 학습한 회원도 행이 생기고 최근 학습일이 표시된다", () => {
    const extra = buildExtraLearningRows({
      textbookSessions: [textbookSession],
      timezone: TZ,
    });
    const rows = buildUnifiedStudentRows([], {
      timezone: TZ,
      extraRows: extra.rows,
      now: new Date("2026-11-12T00:10:00.000Z"),
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].userId).toBe("u1");
    expect(rows[0].recentLearningKey).toBe("2026-11-11");
    expect(rows[0].textbookSeconds).toBe(300);
    expect(rows[0].gameSessions).toBe(0);
    expect(rows[0].recentLearningAt).toBe("2026-11-11T07:00:00.000Z");
  });

  it("시험만 응시한 회원의 최근 학습일은 제출시각 기준이다(채점 시각 아님)", () => {
    const extra = buildExtraLearningRows({
      examAttempts: [examGraded],
      timezone: TZ,
    });
    const rows = buildUnifiedStudentRows([], {
      timezone: TZ,
      extraRows: extra.rows,
      now: new Date("2026-11-12T00:10:00.000Z"),
    });
    expect(rows[0].recentLearningKey).toBe("2026-11-11");
    expect(rows[0].examCount).toBe(1);
    expect(rows[0].examAvgScore).toBe(80);
  });

  it("네 가지 학습 중 가장 최근 시각을 최근 학습일로 쓴다", () => {
    const game = {
      id: "g1",
      owner_user_id: "u1",
      ended_at: "2026-11-05T07:00:00.000Z",
      active_duration_seconds: 100,
      total_questions: 4,
      correct_count: 3,
      game_types: ["typing"],
    };
    const baseRows = buildUnifiedActivity({ gameSessions: [game], timezone: TZ });
    const extra = buildExtraLearningRows({ textbookSessions: [textbookSession], timezone: TZ });
    const rows = buildUnifiedStudentRows(baseRows, { timezone: TZ, extraRows: extra.rows });
    expect(rows[0].recentLearningKey).toBe("2026-11-11");
  });
});

describe("기간 필터 · 미접속 판정용 마지막 활동 병합", () => {
  it("선택 기간 안의 교재·시험 행만 남긴다", () => {
    const extra = buildExtraLearningRows({
      textbookSessions: [textbookSession],
      examAttempts: [examGraded],
      timezone: TZ,
    });
    const period = { currentStart: "2026-11-11", currentEnd: "2026-11-11" };
    expect(extraRowsInPeriod(extra.rows, period)).toHaveLength(2);
    const other = { currentStart: "2026-11-01", currentEnd: "2026-11-10" };
    expect(extraRowsInPeriod(extra.rows, other)).toHaveLength(0);
  });

  it("게임 누적 시간은 유지하고 마지막 활동일만 최신으로 보정한다", () => {
    const allTime = {
      u1: { seconds: 600, sessions: 1, lastAt: "2026-11-05T00:00:00.000Z" },
    };
    const extra = buildExtraLearningRows({ textbookSessions: [textbookSession], timezone: TZ });
    const merged = mergeLastActivityIntoAllTime(allTime, extra.rows);
    expect(merged.u1.seconds).toBe(600);
    expect(merged.u1.sessions).toBe(1);
    expect(merged.u1.lastAt).toBe("2026-11-11T07:00:00.000Z");
  });

  it("학습 기록이 전혀 없는 회원은 맵에 넣지 않는다", () => {
    expect(buildLastActivityMap([{ ownerUserId: "", atIso: "2026-11-11T07:00:00.000Z" }])).toEqual({});
  });

  it("추가 소스 요약은 점수를 합산하지 않고 평균만 낸다", () => {
    const extra = buildExtraLearningRows({
      textbookSessions: [textbookSession],
      examAttempts: [examGraded, { ...examGraded, id: "e4", score_percent: 60 }],
      timezone: TZ,
    });
    const s = summarizeExtraLearning(extra.rows);
    expect(s.textbookMembers).toBe(1);
    expect(s.textbookSeconds).toBe(300);
    expect(s.examSessions).toBe(2);
    expect(s.examAvgScore).toBe(70);
    expect(s.examMembers).toBe(1);
  });
});