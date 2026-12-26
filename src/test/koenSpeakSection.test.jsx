/**
 * 관리자 [🎙️ 한영 입트임 이력] 섹션 (KoenSpeakSection) — Firestore REST 읽기·필터·펼치기 검증
 * 실제 서버 대신 fetch 만 가짜로 바꿔 렌더 (읽기 전용 · 새로고침 시에만 조회).
 */
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import KoenSpeakSection from "@/components/admin/KoenSpeakSection";

const doc = (id, fields) => ({
  name: `projects/korean-click-flow/databases/(default)/documents/${id.split(":")[0]}/${id.split(":")[1]}`,
  fields,
});
const s = (v) => ({ stringValue: v });
const n = (v) => ({ integerValue: String(v) });
const b = (v) => ({ booleanValue: v });

const usersJson = {
  documents: [
    doc("ko_en_speak_users:u1", { owner_user_id: s("u1"), name: s("성헌"), org: s("코리언클릭"), email: s("henry@test.com"), updated_at: n(100) }),
    doc("ko_en_speak_users:u2", { owner_user_id: s("u2"), name: s("민아"), org: s("개인"), email: s("mina@test.com"), updated_at: n(200) }),
  ],
};
const log = (lid, uid, ts, hasError, original, corrected, diffParts) => doc(`ko_en_speak_logs:${lid}`, {
  owner_user_id: s(uid),
  lid: s(lid),
  ts: n(ts),
  date: s("2026-12-26"),
  mode: s("en"),
  original: s(original),
  corrected: s(corrected),
  hasError: b(hasError),
  tip: s("과거형으로 말해요"),
  diffParts: { arrayValue: { values: diffParts.map((p) => ({ mapValue: { fields: { text: s(p.text), err: b(!!p.err) } } })) } },
});
const logsJson = {
  documents: [
    log("l1", "u1", 1000, true, "I go to school yesterday", "I went to school yesterday", [{ text: "I ", err: false }, { text: "go", err: true }, { text: " to school yesterday", err: false }]),
    log("l2", "u1", 2000, true, "I go to school yesterday", "I went to school yesterday", [{ text: "I ", err: false }, { text: "go", err: true }, { text: " to school yesterday", err: false }]),
    log("l3", "u1", 3000, false, "I went to school yesterday", "I went to school yesterday", [{ text: "I went to school yesterday", err: false }]),
    log("l4", "u1", 4000, false, "I went to school yesterday", "I went to school yesterday", [{ text: "I went to school yesterday", err: false }]),
    log("l5", "u2", 5000, true, "어제 학교를 가요", "어제 학교에 갔어요", [{ text: "어제 ", err: false }, { text: "학교를", err: true }, { text: " 가요", err: true }]),
  ],
};

function stubFetch() {
  const calls = [];
  const fn = vi.fn(async (url) => {
    calls.push(String(url));
    if (String(url).includes("ko_en_speak_users")) return { ok: true, status: 200, json: async () => usersJson };
    return { ok: true, status: 200, json: async () => logsJson };
  });
  return { fn, calls };
}

describe("관리자 한영 입트임 이력 섹션", () => {
  let originalFetch;
  beforeEach(() => { originalFetch = global.fetch; });
  afterEach(() => { global.fetch = originalFetch; cleanup(); });

  it("학생별 이름·소속·총 연습·최근 연습일·오답률 변화(↑ 향상)를 보여 준다", async () => {
    const { fn, calls } = stubFetch();
    global.fetch = fn;
    render(<KoenSpeakSection />);
    await waitFor(() => expect(screen.getAllByTestId("koen-student-row")).toHaveLength(2));
    expect(calls.length).toBe(2); // 처음 열 때 users + logs 2번 GET

    const rows = screen.getAllByTestId("koen-student-row");
    // 최근 연습일 순 — 민아(u2, 5000) → 성헌(u1, 4000)
    expect(rows[0].textContent).toContain("민아");
    expect(rows[0].textContent).toContain("개인");
    expect(rows[0].textContent).toContain("총 1회");
    expect(rows[0].textContent).toContain("기록 부족");

    const seongheon = rows[1];
    expect(seongheon.textContent).toContain("성헌");
    expect(seongheon.textContent).toContain("코리언클릭");
    expect(seongheon.textContent).toContain("henry@test.com");
    expect(seongheon.textContent).toContain("총 4회");
    // 이전 절반 2건 모두 오답(100%) → 최근 절반 2건 모두 정확(0%) = -100%p → ↑ 향상
    expect(seongheon.textContent).toContain("↑ 향상");
    expect(seongheon.textContent).toContain("이전 100% → 최근 0%");
  });

  it("학생을 누르면 최근 교정 문장이 빨간(틀린 곳)·초록(자연스러운 표현)으로 펼쳐진다", async () => {
    global.fetch = stubFetch().fn;
    render(<KoenSpeakSection />);
    await waitFor(() => expect(screen.getAllByTestId("koen-student-row")).toHaveLength(2));
    const rows = screen.getAllByTestId("koen-student-row");
    fireEvent.click(rows[1].querySelector("button"));
    await waitFor(() => expect(screen.getAllByTestId("koen-log-card")).toHaveLength(4));
    const cards = screen.getAllByTestId("koen-log-card");
    // 최신이 위 — 첫 카드는 정확, 두 번째 카드는 오답
    expect(cards[0].textContent).toContain("정확");
    const wrongCard = cards.find((c) => c.textContent.includes("오답"));
    expect(wrongCard).toBeTruthy();
    const red = Array.from(wrongCard.querySelectorAll("span")).filter((el) => el.className.includes("text-rose-600") && el.textContent === "go");
    expect(red.length).toBe(1);
    expect(wrongCard.textContent).toContain("I went to school yesterday");
    expect(wrongCard.textContent).toContain("과거형으로 말해요");
  });

  it("소속 필터와 이름·이메일 검색이 동작하고, 새로고침을 누를 때만 다시 읽는다", async () => {
    const { fn, calls } = stubFetch();
    global.fetch = fn;
    render(<KoenSpeakSection />);
    await waitFor(() => expect(screen.getAllByTestId("koen-student-row")).toHaveLength(2));

    fireEvent.change(screen.getByLabelText("소속 필터"), { target: { value: "개인" } });
    expect(screen.getAllByTestId("koen-student-row")).toHaveLength(1);
    expect(screen.getAllByTestId("koen-student-row")[0].textContent).toContain("민아");

    fireEvent.change(screen.getByLabelText("소속 필터"), { target: { value: "전체" } });
    fireEvent.change(screen.getByLabelText("이름·이메일 검색"), { target: { value: "henry" } });
    expect(screen.getAllByTestId("koen-student-row")).toHaveLength(1);
    expect(screen.getAllByTestId("koen-student-row")[0].textContent).toContain("성헌");

    expect(calls.length).toBe(2); // 필터·검색은 다시 읽지 않는다
    fireEvent.click(screen.getByTestId("koen-refresh"));
    await waitFor(() => expect(calls.length).toBe(4)); // 새로고침 = users + logs 2번 GET
  });
});
