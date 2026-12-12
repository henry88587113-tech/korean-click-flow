/**
 * 교재 학습관리 공통 로직 테스트(base44/shared/textbookLearning.ts).
 * - heartbeat cap 규칙, session_key 검증, progress DTO, 완료율 계산.
 * - 핵심 정책: page 정보가 없으면 progress_percent를 절대 만들지 않는다(가짜 진행률 금지).
 */
import { describe, it, expect } from "vitest";

const {
  MAX_HEARTBEAT_DELTA_SECONDS,
  STUDY_HEARTBEAT_INTERVAL_SECONDS,
  clampHeartbeatDelta,
  computeHeartbeatDeltaSeconds,
  isValidSessionKey,
  buildProgressKey,
  buildSessionUniqueKey,
  buildProgressDto,
  computeCompletionRate,
  maskEmail,
} = await import(/* @vite-ignore */ "../../base44/shared/textbookLearning.ts");

describe("heartbeat cap 규칙", () => {
  it("권장 주기 상수는 30초, cap은 90초(주기 30초 대비 3배)", () => {
    expect(STUDY_HEARTBEAT_INTERVAL_SECONDS).toBe(30);
    expect(MAX_HEARTBEAT_DELTA_SECONDS).toBe(90);
  });

  it("정상 범위 gap은 그대로 인정된다", () => {
    expect(clampHeartbeatDelta(30)).toBe(30);
    expect(clampHeartbeatDelta(90)).toBe(90);
  });

  it("비정상적으로 긴 gap(수분/수십분)은 cap으로 제한된다", () => {
    expect(clampHeartbeatDelta(600)).toBe(90); // 10분 → cap
    expect(clampHeartbeatDelta(3600)).toBe(90); // 1시간 → cap
  });

  it("음수·비정상 값은 0으로 처리한다", () => {
    expect(clampHeartbeatDelta(-5)).toBe(0);
    expect(clampHeartbeatDelta(NaN)).toBe(0);
    expect(clampHeartbeatDelta(Infinity)).toBe(90);
  });

  it("timestamp 차이 계산에 cap이 적용된다", () => {
    const now = new Date("2026-10-11T12:00:00Z");
    expect(computeHeartbeatDeltaSeconds(new Date(now.getTime() - 30 * 1000), now)).toBe(30);
    // 10분 gap → cap 90초만 인정
    expect(computeHeartbeatDeltaSeconds(new Date(now.getTime() - 10 * 60 * 1000), now)).toBe(90);
    // 잘못된 timestamp → 0
    expect(computeHeartbeatDeltaSeconds("not-a-date", now)).toBe(0);
  });
});

describe("session_key 멱등 처리", () => {
  it("8~64자 session_key만 유효하다", () => {
    expect(isValidSessionKey("tss_12345678")).toBe(true);
    expect(isValidSessionKey("short")).toBe(false);
    expect(isValidSessionKey("")).toBe(false);
    expect(isValidSessionKey("x".repeat(65))).toBe(false);
    expect(isValidSessionKey("x".repeat(64))).toBe(true);
  });

  it("progress/session 논리 키는 owner+textbook(+session)으로 결합된다", () => {
    expect(buildProgressKey("u1", "tb1")).toBe("u1|tb1");
    expect(buildSessionUniqueKey("u1", "tb1", "sk1")).toBe("u1|tb1|sk1");
    // 다른 사용자의 session_key 조작은 다른 키가 된다.
    expect(buildSessionUniqueKey("u2", "tb1", "sk1")).not.toBe(buildSessionUniqueKey("u1", "tb1", "sk1"));
  });
});

describe("progress DTO — 가짜 진행률 금지", () => {
  it("page 정보가 없으면 last_page/page_count/progress_percent는 null로 유지된다", () => {
    const dto = buildProgressDto({
      status: "in_progress",
      open_count: 3,
      total_active_seconds: 120,
      progress_source: "unavailable",
    });
    expect(dto.last_page).toBeNull();
    expect(dto.page_count).toBeNull();
    expect(dto.progress_percent).toBeNull();
    expect(dto.progress_source).toBe("unavailable");
  });

  it("공식 page event 기반 값이 있으면 그대로 전달된다", () => {
    const dto = buildProgressDto({
      status: "in_progress",
      last_page: 18,
      page_count: 48,
      progress_percent: 38,
      progress_source: "heyzine_event",
    });
    expect(dto.last_page).toBe(18);
    expect(dto.page_count).toBe(48);
    expect(dto.progress_percent).toBe(38);
  });

  it("알 수 없는 status/source는 안전 값으로 치환한다", () => {
    const dto = buildProgressDto({ status: "weird", progress_source: "hack" });
    expect(dto.status).toBe("in_progress");
    expect(dto.progress_source).toBe("unavailable");
  });

  it("null 레코드는 null을 반환한다", () => {
    expect(buildProgressDto(null)).toBeNull();
  });
});

describe("관리자 완료율", () => {
  it("completed / started * 100 (반올림)", () => {
    expect(computeCompletionRate(2, 4)).toBe(50);
    expect(computeCompletionRate(2, 3)).toBe(67);
  });

  it("started 교재가 0이면 null(UI에서 '-' 처리)", () => {
    expect(computeCompletionRate(0, 0)).toBeNull();
    expect(computeCompletionRate(0, 0)).not.toBe(0);
  });
});

describe("개인정보 마스킹", () => {
  it("이메일은 로컬 파트 앞 2자리만 노출한다", () => {
    expect(maskEmail("student@example.com")).toBe("st***@example.com");
    expect(maskEmail("")).toBe("");
  });
});