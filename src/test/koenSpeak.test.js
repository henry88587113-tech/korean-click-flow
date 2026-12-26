import { describe, it, expect } from "vitest";
import {
  computeKoenTrend,
  diffKoenOriginal,
  filterKoenStudents,
  formatKoenDateTime,
  groupKoenStudents,
  koenLogDiffParts,
  koenModeLabel,
  koenOrgOptions,
  parseKoenCollection,
} from "@/lib/koenSpeak";

const mkLog = (ts, hasError, extra = {}) => ({
  _id: "d" + ts,
  owner_user_id: "u1",
  lid: "l" + ts,
  ts,
  date: "2026-12-26",
  mode: "en",
  original: "I go to school yesterday",
  corrected: "I went to school yesterday",
  hasError,
  tip: "과거형",
  ...extra,
});

describe("한영 입트임 관리자 이력 — 순수 로직", () => {
  it("Firestore REST 문서를 JS 객체로 읽는다 (sound fields · diffParts 배열·중첩)", () => {
    const json = {
      documents: [
        {
          name: "projects/korean-click-flow/databases/(default)/documents/ko_en_speak_logs/abc",
          fields: {
            owner_user_id: { stringValue: "u1" },
            ts: { integerValue: "1798264000000" },
            hasError: { booleanValue: true },
            mode: { stringValue: "en" },
            original: { stringValue: "I go" },
            corrected: { stringValue: "I went" },
            tip: { stringValue: "과거형" },
            diffParts: {
              arrayValue: {
                values: [
                  { mapValue: { fields: { text: { stringValue: "I " }, err: { booleanValue: false } } } },
                  { mapValue: { fields: { text: { stringValue: "go" }, err: { booleanValue: true } } } },
                ],
              },
            },
          },
        },
      ],
    };
    const rows = parseKoenCollection(json);
    expect(rows).toHaveLength(1);
    expect(rows[0]._id).toBe("abc");
    expect(rows[0].ts).toBe(1798264000000);
    expect(rows[0].hasError).toBe(true);
    expect(rows[0].diffParts).toEqual([{ text: "I ", err: false }, { text: "go", err: true }]);
    expect(parseKoenCollection({})).toEqual([]);
    expect(parseKoenCollection(null)).toEqual([]);
  });

  it("오답률 변화 — 이전 절반 vs 최근 절반 (내려가면 ↑ 향상)", () => {
    // 이전: 4건 중 3건 오답(75%) → 최근: 4건 중 1건 오답(25%) : -50%p
    const logs = [
      mkLog(1, true), mkLog(2, true), mkLog(3, true), mkLog(4, false),
      mkLog(5, true), mkLog(6, false), mkLog(7, false), mkLog(8, false),
    ];
    const t = computeKoenTrend(logs);
    expect(t.total).toBe(8);
    expect(t.errors).toBe(4);
    expect(t.rate).toBe(50);
    expect(t.prevRate).toBe(75);
    expect(t.recentRate).toBe(25);
    expect(t.delta).toBe(-50);
    expect(t.dir).toBe("better");
    expect(t.label).toBe("↑ 향상");
    expect(t.detail).toContain("이전 75% → 최근 25%");
  });

  it("오답률 변화 — 올라가면 ↓ 보완 필요, 비슷하면 → 유지", () => {
    const worse = computeKoenTrend([mkLog(1, false), mkLog(2, false), mkLog(3, true), mkLog(4, true)]);
    expect(worse.dir).toBe("worse");
    expect(worse.label).toBe("↓ 보완 필요");
    const same = computeKoenTrend([mkLog(1, true), mkLog(2, false), mkLog(3, false), mkLog(4, true)]);
    expect(same.dir).toBe("same");
    expect(same.label).toBe("→ 유지");
  });

  it("기록이 4건 미만이면 향상도는 기록 부족", () => {
    const t = computeKoenTrend([mkLog(1, true), mkLog(2, false), mkLog(3, true)]);
    expect(t.total).toBe(3);
    expect(t.dir).toBe("none");
    expect(t.label).toBe("기록 부족");
    expect(t.delta).toBeNull();
    expect(computeKoenTrend([]).total).toBe(0);
  });

  it("학생별 묶기 — 사용자 문서 + 기록 문서, 최근 연습일 순 정렬", () => {
    const users = [
      { _id: "u1", owner_user_id: "u1", name: "성헌", org: "코리언클릭", email: "a@test.com", updated_at: 10 },
      { _id: "u2", owner_user_id: "u2", name: "민아", org: "개인", email: "b@test.com", updated_at: 20 },
    ];
    const logs = [
      mkLog(100, true), mkLog(200, false), mkLog(300, true), mkLog(400, false),
      mkLog(500, false, { owner_user_id: "u2" }),
    ];
    const rows = groupKoenStudents(users, logs);
    expect(rows).toHaveLength(2);
    expect(rows[0].uid).toBe("u2"); // 최근 연습(500)이 더 최신
    expect(rows[0].total).toBe(1);
    const u1 = rows.find((r) => r.uid === "u1");
    expect(u1.name).toBe("성헌");
    expect(u1.org).toBe("코리언클릭");
    expect(u1.total).toBe(4);
    expect(u1.errorCount).toBe(2);
    expect(u1.lastPracticeAt).toBe(400);
    expect(u1.trend.dir).toBe("same");
    expect(rows[0].trend.label).toBe("기록 부족");
    expect(rows[1].trend.label).toBe("→ 유지");
  });

  it("소속 필터 · 이름/이메일 검색", () => {
    const users = [
      { _id: "u1", owner_user_id: "u1", name: "성헌", org: "코리언클릭", email: "henry@test.com" },
      { _id: "u2", owner_user_id: "u2", name: "민아", org: "개인", email: "mina@test.com" },
      { _id: "u3", owner_user_id: "u3", name: "Sulli", org: "코리언클릭", email: "sulli@test.com" },
    ];
    const rows = groupKoenStudents(users, []);
    expect(koenOrgOptions(rows)).toEqual(["전체", "개인", "코리언클릭"]);
    expect(filterKoenStudents(rows, { org: "전체", q: "" })).toHaveLength(3);
    expect(filterKoenStudents(rows, { org: "코리언클릭", q: "" }).map((r) => r.name)).toEqual(["성헌", "Sulli"]);
    expect(filterKoenStudents(rows, { org: "전체", q: "mina" }).map((r) => r.name)).toEqual(["민아"]);
    expect(filterKoenStudents(rows, { org: "전체", q: "성헌" }).map((r) => r.uid)).toEqual(["u1"]);
    expect(filterKoenStudents(rows, { org: "개인", q: "henry" })).toHaveLength(0);
  });

  it("교정 전 빨간 표시 diff — 원문 그대로 복원 + 틀린 낱말만", () => {
    const parts = diffKoenOriginal("I go to school yesterday", "I went to school yesterday.");
    expect(parts.map((p) => p.text).join("")).toBe("I go to school yesterday");
    expect(parts.filter((p) => p.err).map((p) => p.text)).toEqual(["go"]);
  });

  it("저장된 diffParts 가 깨졌으면 다시 계산해서 보여 준다", () => {
    const good = koenLogDiffParts({
      original: "어제 학교를 가요",
      corrected: "어제 학교에 갔어요",
      diffParts: [{ text: "어제 ", err: false }, { text: "학교를", err: true }, { text: " 가요", err: true }],
    });
    expect(good.filter((p) => p.err).map((p) => p.text)).toEqual(["학교를", "가요"]);
    const broken = koenLogDiffParts({ original: "어제 학교를 가요", corrected: "어제 학교에 갔어요", diffParts: [{ text: "다른 문장", err: true }] });
    expect(broken.map((p) => p.text).join("")).toBe("어제 학교를 가요");
    expect(broken.some((p) => p.err)).toBe(true);
  });

  it("날짜 표기(Asia/Seoul) · 모드 라벨", () => {
    expect(formatKoenDateTime(Date.UTC(2026, 11, 26, 5, 30))).toBe("2026-12-26 14:30");
    expect(formatKoenDateTime(0)).toBe("—");
    expect(koenModeLabel("mixed")).toBe("한+영");
    expect(koenModeLabel("en")).toBe("EN");
    expect(koenModeLabel("ko")).toBe("KO");
  });
});
