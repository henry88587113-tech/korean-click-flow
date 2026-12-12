/**
 * 듣기 학습 누적 통계 재계산 규칙 테스트.
 * - 교재별 누적값은 "세션 원본 합계"의 파생 데이터여야 한다.
 * - 같은 세션의 checkpoint/재전송은 멱등(중복 집계 금지).
 * - 동시 저장으로 계산이 뒤처져도 누적값이 줄지 않는다.
 * - 관리자 기간은 KST 달력일 경계여야 한다(롤링 24시간 아님).
 */
import { describe, it, expect } from "vitest";

const {
  mergeSessionCounters,
  sumSessionMetrics,
  mergeDerivedTotals,
  kstPeriodStartMs,
  sessionActivityTsMs,
  kstDateString,
} = await import(/* @vite-ignore */ "../../base44/shared/listenRepeatLearning.ts");

const session = (over = {}) => ({
  owner_user_id: "u1",
  client_session_id: "s",
  book_id: "b1",
  source_type: "official_book",
  listened_seconds: 0,
  sentence_play_count: 0,
  completed_play_count: 0,
  unique_sentence_count: 0,
  started_at: "2026-10-28T01:00:00.000Z",
  ended_at: "2026-10-28T01:10:00.000Z",
  ...over,
});

describe("교재별 누적 = 세션 원본 합계", () => {
  it("서로 다른 세션 3개를 학습하면 3개 합계가 누적된다", () => {
    const sessions = [
      session({ client_session_id: "a", listened_seconds: 100, sentence_play_count: 10 }),
      session({ client_session_id: "b", listened_seconds: 200, sentence_play_count: 20 }),
      session({ client_session_id: "c", listened_seconds: 300, sentence_play_count: 30 }),
    ];
    expect(sumSessionMetrics(sessions)).toEqual({
      listened_seconds: 600,
      sentence_play_count: 60,
    });
  });

  it("같은 세션의 checkpoint 3회는 세션 1건 값으로만 집계된다(중복 없음)", () => {
    let stored = session({ listened_seconds: 0, sentence_play_count: 0 });
    // checkpoint 마다 누적값이 커진다
    for (const [sec, plays] of [[10, 1], [25, 3], [40, 5]]) {
      const merged = mergeSessionCounters(stored, {
        listened_seconds: sec,
        sentence_play_count: plays,
        completed_play_count: plays,
        unique_sentence_count: plays,
      });
      stored = { ...stored, ...merged };
    }
    expect(stored.listened_seconds).toBe(40);
    expect(stored.sentence_play_count).toBe(5);
    expect(sumSessionMetrics([stored])).toEqual({ listened_seconds: 40, sentence_play_count: 5 });
  });

  it("동일 요청 재시도(재전송)는 멱등이다", () => {
    const once = mergeSessionCounters(session({ listened_seconds: 30 }), {
      listened_seconds: 30,
      sentence_play_count: 4,
      completed_play_count: 4,
      unique_sentence_count: 4,
    });
    const twice = mergeSessionCounters({ ...session(), ...once }, {
      listened_seconds: 30,
      sentence_play_count: 4,
      completed_play_count: 4,
      unique_sentence_count: 4,
    });
    expect(twice).toEqual(once);
  });

  it("클라이언트가 값을 줄여 보내도 카운터는 감소하지 않는다", () => {
    const merged = mergeSessionCounters(session({ listened_seconds: 60, sentence_play_count: 8 }), {
      listened_seconds: 3,
      sentence_play_count: 1,
      completed_play_count: 1,
      unique_sentence_count: 1,
    });
    expect(merged.listened_seconds).toBe(60);
    expect(merged.sentence_play_count).toBe(8);
  });
});

describe("동시 저장 경합", () => {
  it("늦게 도착한 계산이 뒤처져도 누적값이 깎이지 않는다", () => {
    const sessionA = session({ client_session_id: "a", listened_seconds: 100, sentence_play_count: 10 });
    const sessionB = session({ client_session_id: "b", listened_seconds: 50, sentence_play_count: 5 });

    // A가 먼저 저장(자기 세션만 보임) → 100
    const storedAfterA = mergeDerivedTotals({ listened_seconds: 0 }, sumSessionMetrics([sessionA]));
    expect(storedAfterA.listened_seconds).toBe(100);

    // B가 A의 저장을 보지 못한 시점 계산(자기 세션만) → 저장값과 병합해도 손실 없음
    const staleFromB = mergeDerivedTotals(storedAfterA, sumSessionMetrics([sessionB]));
    expect(staleFromB.listened_seconds).toBe(100);

    // 다음 저장에서 두 세션이 모두 보이면 정확한 합계로 수렴
    const converged = mergeDerivedTotals(staleFromB, sumSessionMetrics([sessionA, sessionB]));
    expect(converged).toEqual({ listened_seconds: 150, sentence_play_count: 15 });
  });
});

describe("관리자 기간 = KST 달력일 경계", () => {
  // 2026-10-28 23:17 KST = 2026-10-28T14:17Z
  const now = Date.parse("2026-10-28T14:17:00.000Z");

  it("오늘은 KST 00:00부터다(롤링 24시간이 아님)", () => {
    // KST 2026-10-28 00:00 = 2026-10-27T15:00Z
    expect(kstPeriodStartMs(now, "today")).toBe(Date.parse("2026-10-27T15:00:00.000Z"));
  });

  it("최근 7일은 오늘 포함 KST 달력일 7일이다", () => {
    // KST 2026-10-22 00:00 = 2026-10-21T15:00Z
    expect(kstPeriodStartMs(now, "7d")).toBe(Date.parse("2026-10-21T15:00:00.000Z"));
  });

  it("최근 30일은 오늘 포함 KST 달력일 30일이다", () => {
    // KST 2026-09-29 00:00 = 2026-09-28T15:00Z
    expect(kstPeriodStartMs(now, "30d")).toBe(Date.parse("2026-09-28T15:00:00.000Z"));
  });

  it("전체는 기간 제한이 없다", () => {
    expect(kstPeriodStartMs(now, "all")).toBe(0);
  });

  it("자정 직후에는 오늘 시작이 당일 00:00으로 이동한다", () => {
    const justAfterMidnight = Date.parse("2026-10-28T15:05:00.000Z"); // KST 10-29 00:05
    expect(kstPeriodStartMs(justAfterMidnight, "today")).toBe(
      Date.parse("2026-10-28T15:00:00.000Z")
    );
    expect(kstDateString(justAfterMidnight)).toBe("2026-10-29");
  });
});

describe("세션 귀속", () => {
  it("마지막 활동(ended_at) 기준이며 날짜별로 분할하지 않는다", () => {
    const long = session({
      started_at: "2026-10-25T14:41:38.583Z",
      ended_at: "2026-10-27T01:15:19.261Z",
      listened_seconds: 60,
    });
    expect(sessionActivityTsMs(long)).toBe(Date.parse("2026-10-27T01:15:19.261Z"));
    expect(kstDateString(sessionActivityTsMs(long))).toBe("2026-10-27");
    // 시간은 1일치로만 집계된다(임의 배분 없음)
    expect(sumSessionMetrics([long]).listened_seconds).toBe(60);
  });

  it("ended_at이 없으면 started_at으로 귀속한다", () => {
    expect(sessionActivityTsMs({ started_at: "2026-10-28T01:00:00.000Z" })).toBe(
      Date.parse("2026-10-28T01:00:00.000Z")
    );
  });
});

describe("합계 일치", () => {
  it("회원별 합계의 합은 전체 합계와 같다", () => {
    const sessions = [
      session({ owner_user_id: "u1", listened_seconds: 100, sentence_play_count: 10 }),
      session({ owner_user_id: "u1", listened_seconds: 50, sentence_play_count: 5 }),
      session({ owner_user_id: "u2", listened_seconds: 30, sentence_play_count: 3 }),
      session({ owner_user_id: "u3", listened_seconds: 0, sentence_play_count: 0 }),
    ];
    const total = sumSessionMetrics(sessions);
    const byOwner = new Map();
    for (const s of sessions) {
      if (!byOwner.has(s.owner_user_id)) byOwner.set(s.owner_user_id, []);
      byOwner.get(s.owner_user_id).push(s);
    }
    const perOwner = [...byOwner.values()].map(sumSessionMetrics);
    expect(perOwner.reduce((a, r) => a + r.listened_seconds, 0)).toBe(total.listened_seconds);
    expect(perOwner.reduce((a, r) => a + r.sentence_play_count, 0)).toBe(total.sentence_play_count);
    expect(total).toEqual({ listened_seconds: 180, sentence_play_count: 18 });
  });
});