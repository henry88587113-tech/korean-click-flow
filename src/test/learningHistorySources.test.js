import { describe, it, expect } from "vitest";
import {
  HISTORY_SOURCE,
  HISTORY_SOURCE_OPTIONS,
  HISTORY_SOURCE_SORT,
  examKindLabel,
  examStatusLabel,
  hasRemainingHistory,
  isHistoryHeadReady,
  normalizeExamRow,
  normalizeGameRow,
  normalizeListenRow,
  normalizeTextbookRow,
  pickNextHistoryRow,
  recordWatermarkMs,
  sortPendingRows,
} from "@/lib/learningHistorySources";

describe("학습이력 소스 정의", () => {
  it("필터는 전체/게임/교재/듣기/시험 5종이다", () => {
    expect(HISTORY_SOURCE_OPTIONS.map((o) => o.value)).toEqual([
      "all",
      "game",
      "textbook",
      "listen",
      "exam",
    ]);
  });
});

describe("행 정규화", () => {
  it("게임 행은 ended_at 기준 시각과 중복 키를 만든다", () => {
    const row = normalizeGameRow({
      id: "ls1",
      client_learning_session_id: "c1",
      ended_at: "2026-11-10T01:00:00Z",
    });
    expect(row.kind).toBe(HISTORY_SOURCE.game);
    expect(row.key).toBe("game:c1");
    expect(row.at).toBe(Date.parse("2026-11-10T01:00:00Z"));
  });

  it("교재 행은 교재명을 snapshot → 교재 목록 순으로 해석하고 종료가 없으면 heartbeat를 쓴다", () => {
    const row = normalizeTextbookRow(
      {
        id: "tb1",
        textbook_slug: "korean-beginner-a1-2",
        active_seconds: 208,
        started_at: "2026-11-10T04:25:13Z",
        last_heartbeat_at: "2026-11-10T04:28:45Z",
        ended_at: null,
      },
      { "korean-beginner-a1-2": "한국어 초보 A1-2" }
    );
    expect(row.title).toBe("한국어 초보 A1-2");
    expect(row.iso).toBe("2026-11-10T04:28:45Z");
    expect(row.data.active_seconds).toBe(208);
  });

  it("듣기 행은 재생수·페이지를 보존하고 학습시간을 게임과 섞지 않는다", () => {
    const row = normalizeListenRow({
      id: "li1",
      listened_seconds: 300,
      sentence_play_count: 4,
      page_numbers: [1, 2],
      ended_at: "2026-11-09T10:00:00Z",
    });
    expect(row.kind).toBe(HISTORY_SOURCE.listen);
    expect(row.data.listened_seconds).toBe(300);
    expect(row.data.page_numbers).toHaveLength(2);
  });

  it("관리자 테스트 응시(is_test_attempt)는 이력에서 제외한다", () => {
    expect(normalizeExamRow({ id: "e1", is_test_attempt: true })).toBeNull();
    const row = normalizeExamRow({
      id: "e2",
      exam_title: "말문클릭 한국어 시험",
      status: "graded",
      score_percent: 80,
      submitted_at: "2026-11-08T10:00:00Z",
    });
    expect(row.kind).toBe(HISTORY_SOURCE.exam);
    expect(row.isLevelTest).toBe(false);
  });

  it("레벨테스트 응시는 레벨테스트로 구분한다", () => {
    const row = normalizeExamRow({ id: "e3", is_level_test: true, status: "graded" });
    expect(row.isLevelTest).toBe(true);
    expect(examKindLabel(row)).toBe("레벨테스트");
    expect(examStatusLabel("graded")).toBe("채점 완료");
  });
});

describe("날짜순 병합", () => {
  it("각 소스의 최신 미표시 행 중 가장 최근 행을 고른다", () => {
    const buffers = {
      game: { rows: [{ key: "g1", at: 300 }, { key: "g2", at: 100 }], emitted: 0 },
      textbook: { rows: [{ key: "t1", at: 200 }], emitted: 0 },
      listen: { rows: [{ key: "l1", at: 250 }], emitted: 0 },
      exam: { rows: [{ key: "e1", at: 50 }], emitted: 0 },
    };
    const sources = ["game", "textbook", "listen", "exam"];
    expect(pickNextHistoryRow(buffers, sources).row.key).toBe("g1");
    buffers.game.emitted = 1;
    expect(pickNextHistoryRow(buffers, sources).row.key).toBe("l1");
    buffers.listen.emitted = 1;
    expect(pickNextHistoryRow(buffers, sources).row.key).toBe("t1");
  });

  it("활성 소스만 후보가 된다", () => {
    const buffers = {
      game: { rows: [{ key: "g1", at: 300 }], emitted: 0 },
      textbook: { rows: [{ key: "t1", at: 200 }], emitted: 0 },
    };
    expect(pickNextHistoryRow(buffers, ["textbook"]).row.key).toBe("t1");
  });

  it("남은 행 또는 서버 잔여가 있으면 더 보기가 가능하다", () => {
    const buffers = {
      game: { rows: [{ key: "g1", at: 1 }], emitted: 1, hasMore: true },
      textbook: { rows: [], emitted: 0, hasMore: false },
    };
    expect(hasRemainingHistory(buffers, ["game", "textbook"])).toBe(true);
    buffers.game.hasMore = false;
    expect(hasRemainingHistory(buffers, ["game", "textbook"])).toBe(false);
  });
});

describe("서버 정렬 필드", () => {
  it("게임·듣기는 종료시각, 교재·시험은 updated_date로 정렬한다", () => {
    expect(HISTORY_SOURCE_SORT[HISTORY_SOURCE.game]).toBe("-ended_at");
    expect(HISTORY_SOURCE_SORT[HISTORY_SOURCE.listen]).toBe("-ended_at");
    expect(HISTORY_SOURCE_SORT[HISTORY_SOURCE.textbook]).toBe("-updated_date");
    expect(HISTORY_SOURCE_SORT[HISTORY_SOURCE.exam]).toBe("-updated_date");
  });

  it("워터마크는 저장 시 함께 갱신되는 필드로 계산하고, 없으면 표시 시각을 쓴다", () => {
    const row = { at: Date.parse("2026-11-05T07:51:00Z") };
    expect(
      recordWatermarkMs(
        HISTORY_SOURCE.exam,
        { updated_date: "2026-11-09T10:36:36Z" },
        row
      )
    ).toBe(Date.parse("2026-11-09T10:36:36Z"));
    // updated_date가 없으면 표시 시각을 그대로 상한으로 쓴다(과도한 대기 방지)
    expect(recordWatermarkMs(HISTORY_SOURCE.exam, {}, row)).toBe(row.at);
  });
});

describe("버퍼 정렬과 확정 가능 판정", () => {
  it("이미 표시한 행은 그대로 두고 남은 행만 최신순으로 정렬한다", () => {
    const buffer = {
      rows: [
        { key: "a", at: 300 },
        { key: "b", at: 100 },
        { key: "c", at: 400 },
        { key: "d", at: 200 },
      ],
      emitted: 1,
    };
    sortPendingRows(buffer);
    expect(buffer.rows.map((r) => r.key)).toEqual(["a", "c", "d", "b"]);
  });

  it("다음 페이지에 더 최근 행이 남아 있을 수 있으면 선두 행을 확정하지 않는다", () => {
    const buffer = { rows: [{ key: "t-old", at: 100 }], emitted: 0, hasMore: true, watermark: 200 };
    expect(isHistoryHeadReady(buffer)).toBe(false);

    // 워터마크가 선두 이하로 내려오면 확정 가능
    buffer.watermark = 90;
    expect(isHistoryHeadReady(buffer)).toBe(true);

    // 더 받을 페이지가 없으면 바로 확정
    buffer.watermark = 200;
    buffer.hasMore = false;
    expect(isHistoryHeadReady(buffer)).toBe(true);
  });
});