/**
 * 2027-01-01 듀오링고식 2027 학생 화면 — 「오늘 할 다음 1단계」만 크게 강조 회귀 테스트.
 *  · 1~4단계 중 아직 안 한 가장 앞 1단계만 data-state="next" + 「👉 지금 이것만 누르세요!」 배지
 *  · 완료한 단계는 data-state="done" (작은 ✓ 카드)
 *  · 5단계 후기 폼은 다음 차례가 됐을 때만 펼쳐지고, 그 전에는 [후기 쓰기] 버튼으로 접힘
 *  · EN 모드에서 다음 1단계 안내에 한글이 섞이지 않는다
 */
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { I18nProvider } from "@/i18n/I18nContext";

vi.mock("@/lib/AuthContext", () => ({
  useAuth: () => ({ user: { id: "qaUid", email: "qa@example.com" }, isAuthenticated: true }),
}));
vi.mock("@/lib/kc2027ResearchService", () => ({
  loadMergedResearch: vi.fn(async () => ({ placement: { class_id: "BEGINNER" }, level_tests: null })),
}));
const saveClass60Review = vi.fn(async () => ({ ok: true, review: { id: "r1" } }));
vi.mock("@/lib/class60Service", () => ({
  loadMyClass60Reviews: vi.fn(async () => ({ ok: true, reviews: [] })),
  saveClass60Review: (...args) => saveClass60Review(...args),
}));

import Class60Section from "@/components/student/Class60Section";

function renderSection(lang = "ko") {
  return render(
    <MemoryRouter>
      <I18nProvider initialLanguage={lang}>
        <Class60Section />
      </I18nProvider>
    </MemoryRouter>,
  );
}

const stateOf = (n) => document.querySelector(`[data-testid="class60-step-${n}"]`)?.getAttribute("data-state");

describe("2027 학생 화면 — 다음 1단계만 크게 강조", () => {
  beforeEach(() => {
    localStorage.clear();
  });
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it("아무 단계도 안 했을 때: 1단계만 next, 2~4단계는 todo, 후기 폼은 접힘", async () => {
    renderSection("ko");
    await waitFor(() => expect(document.querySelector('[data-testid="class60-next-strip"]')).toBeTruthy());
    expect(document.querySelector('[data-testid="class60-next-strip"]').getAttribute("data-next-step")).toBe("1");
    expect(document.querySelector('[data-testid="class60-next-badge"]').textContent).toContain("지금 이것만 누르세요");
    expect(stateOf(1)).toBe("next");
    expect(stateOf(2)).toBe("todo");
    expect(stateOf(3)).toBe("todo");
    expect(stateOf(4)).toBe("todo");
    expect(stateOf(5)).toBe("todo");
    // 다음 1단계 카드에는 큰 CTA 링크(제목)가 그대로 있다
    expect(document.querySelector('[data-testid="class60-step-1-link"]')).toBeTruthy();
    // 후기 폼은 아직 펼쳐지지 않는다
    expect(document.querySelector('[data-testid="class60-summary"]')).toBeNull();
    expect(document.querySelector('[data-testid="class60-step-5-toggle"]').textContent).toContain("후기 쓰기");
  });

  it("1단계 [다 했어요] → 1단계는 done(작은 ✓), 2단계가 next, 다음 띠도 2단계", async () => {
    renderSection("ko");
    await waitFor(() => expect(document.querySelector('[data-testid="class60-step-1-done"]')).toBeTruthy());
    fireEvent.click(document.querySelector('[data-testid="class60-step-1-done"]'));
    await waitFor(() => expect(stateOf(1)).toBe("done"));
    expect(stateOf(2)).toBe("next");
    expect(document.querySelector('[data-testid="class60-next-strip"]').getAttribute("data-next-step")).toBe("2");
    expect(document.querySelector('[data-testid="class60-step-1"]').textContent).toContain("✓");
    // 기기 저장(localStorage) 그대로 — Firestore 저장 함수는 호출되지 않는다
    expect(saveClass60Review).not.toHaveBeenCalled();
    const saved = JSON.parse(localStorage.getItem("kcf_class60_checks_v1"));
    expect(Object.values(saved.days)[0]).toEqual([1]);
  });

  it("5단계 [후기 쓰기]를 누르면 기존 후기 폼이 열린다", async () => {
    renderSection("ko");
    await waitFor(() => expect(document.querySelector('[data-testid="class60-step-5-toggle"]')).toBeTruthy());
    fireEvent.click(document.querySelector('[data-testid="class60-step-5-toggle"]'));
    await waitFor(() => expect(document.querySelector('[data-testid="class60-summary"]')).toBeTruthy());
    expect(document.querySelector('[data-testid="class60-save"]')).toBeTruthy();
    expect(document.querySelector('[data-testid="class60-save"]').disabled).toBe(true);
  });

  it("1~4단계를 모두 했으면 다음 1단계 = 5단계(후기) — 폼이 바로 펼쳐진다", async () => {
    // readLocalChecks 는 이번 주(weekKey)와 같을 때만 읽는다 — 실제 주 키로 심는다.
    const { kstWeekKey } = await import("@/lib/class60Flow");
    localStorage.setItem(
      "kcf_class60_checks_v1",
      JSON.stringify({ week: kstWeekKey(Date.now()), days: { 1: [1, 2, 3, 4], 2: [1, 2, 3, 4], 3: [1, 2, 3, 4] } }),
    );
    renderSection("ko");
    await waitFor(() => expect(document.querySelector('[data-testid="class60-next-strip"]')).toBeTruthy());
    expect(document.querySelector('[data-testid="class60-next-strip"]').getAttribute("data-next-step")).toBe("5");
    expect(stateOf(5)).toBe("next");
    expect(document.querySelector('[data-testid="class60-summary"]')).toBeTruthy();
    expect(stateOf(1)).toBe("done");
    expect(stateOf(4)).toBe("done");
  });

  it("EN 모드: 다음 1단계 안내에 한글이 없다", async () => {
    renderSection("en");
    await waitFor(() => expect(document.querySelector('[data-testid="class60-next-strip"]')).toBeTruthy());
    const strip = document.querySelector('[data-testid="class60-next-strip"]').textContent;
    expect(strip).not.toMatch(/[가-힣]/);
    expect(strip).toContain("Just tap this one now");
    const steps = Array.from(document.querySelectorAll('[data-testid^="class60-step-"]'))
      .map((el) => el.textContent)
      .join(" ");
    expect(steps).not.toMatch(/[가-힣]/);
  });
});
