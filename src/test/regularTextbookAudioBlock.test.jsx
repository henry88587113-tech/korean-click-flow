/**
 * 일반교재(교재 연결 듣기세트) 1~2페이지 음성 차단 회귀 테스트.
 * - 듣고 따라 말하기 전용 교재(book.textbook_id 없음)와 개인 업로드는 기존 동작 유지.
 * - 실제 Entity/네트워크 호출 없음 (서비스/훅 mock).
 */
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { I18nProvider } from "@/i18n/I18nContext";

vi.mock("@/components/SiteHeader", () => ({ default: () => <div data-testid="site-header" /> }));
vi.mock("@/components/SiteFooter", () => ({ default: () => <div data-testid="site-footer" /> }));

const mockFetchOfficial = vi.fn();
vi.mock("@/services/listenRepeatLearningService", () => ({
  fetchListenRepeatOfficialContent: (...args) => mockFetchOfficial(...args),
}));

const mocks = vi.hoisted(() => ({
  mockAuth: { isAuthenticated: async () => true },
  mockTts: {
    status: "idle",
    currentIndex: -1,
    hasTtsSupport: true,
    hasKoreanVoice: true,
    stop: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    playAll: vi.fn(),
    speakOne: vi.fn(),
  },
  mockTracker: {
    setSource: vi.fn(),
    setSettings: vi.fn(),
    onTtsStatus: vi.fn(),
    begin: vi.fn(),
    recordSentenceFinish: vi.fn(),
  },
}));
const mockTts = mocks.mockTts;
const mockTracker = mocks.mockTracker;
vi.mock("@/api/base44Client", () => ({
  base44: { auth: mocks.mockAuth },
}));
vi.mock("@/hooks/useListenRepeatTts", () => ({ default: () => mocks.mockTts }));
vi.mock("@/hooks/useListenRepeatSessionTracker", () => ({
  default: () => mocks.mockTracker,
  sourceConfigSignature: () => "sig",
}));

vi.mock("@/lib/listenRepeatExtract", () => ({
  extractLearningUnitsFromImages: vi.fn(),
  extractLearningUnitsFromPdf: vi.fn(),
  cancelActiveExtraction: vi.fn(),
}));

import BookPageStudyPanel from "@/components/listen-repeat/BookPageStudyPanel";
import TextbookListenSection from "@/components/textbooks/TextbookListenSection";
import ListenAndRepeatPage from "@/pages/ListenAndRepeatPage";

const STEPS = [
  { id: "s1", step_number: 1, title: "표지", set_number: 1, sentences: ["1페이지 문장1", "1페이지 문장2"] },
  { id: "s2", step_number: 2, title: "목차", set_number: 1, sentences: ["2페이지 문장1"] },
  { id: "s3", step_number: 3, title: "기본 표현 익히기", set_number: 2, sentences: ["3페이지 문장1"] },
  { id: "s4", step_number: 4, title: "기본 표현 익히기2", set_number: 2, sentences: ["4페이지 문장1"] },
];

function renderPanel(props) {
  return render(
    <MemoryRouter>
      <BookPageStudyPanel bookId="book1" steps={STEPS} {...props} />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState({}, "", "/");
});

describe("BookPageStudyPanel — 일반교재 1~2페이지 차단", () => {
  it("blockedPageLimit=2: 1~2페이지 학습 시작 버튼 회색 비활성, 3페이지 이후 정상", () => {
    renderPanel({ blockedPageLimit: 2 });
    expect(screen.queryByRole("link", { name: /1페이지 학습 시작/ })).toBeNull(); // 비활성 span
    expect(screen.queryByRole("link", { name: /2페이지 학습 시작/ })).toBeNull();
    const page3 = screen.getByRole("link", { name: /3페이지 학습 시작/ }).closest("a");
    const page4 = screen.getByRole("link", { name: /4페이지 학습 시작/ }).closest("a");
    const page1Disabled = screen.getByText("1페이지 학습 시작");
    const page2Disabled = screen.getByText("2페이지 학습 시작");
    expect(page1Disabled.getAttribute("aria-disabled")).toBe("true");
    expect(page2Disabled.getAttribute("aria-disabled")).toBe("true");
    expect(page3).not.toBeNull();
    expect(page4).not.toBeNull();
  });

  it("blockedPageLimit=2: 1~2페이지 선택 버튼 비활성, 3페이지 선택 가능", () => {
    renderPanel({ blockedPageLimit: 2 });
    const p1 = screen.getByRole("button", { name: "1페이지" });
    const p2 = screen.getByRole("button", { name: "2페이지" });
    const p3 = screen.getByRole("button", { name: "3페이지" });
    expect(p1.disabled).toBe(true);
    expect(p2.disabled).toBe(true);
    expect(p3.disabled).toBe(false);
    fireEvent.click(p3);
    expect(screen.getByText(/선택됨:/).textContent).toContain("3페이지");
    fireEvent.click(p1); // 무시되어야 함
    expect(screen.getByText(/선택됨:/).textContent).not.toContain("1페이지");
  });

  it("blockedPageLimit=2: 전체 학습은 3페이지부터 (pages=3,4)", () => {
    renderPanel({ blockedPageLimit: 2 });
    const allLink = screen
      .getAllByRole("link")
      .find((a) => a.getAttribute("href")?.includes("listen-and-repeat"));
    const wholeLink = screen
      .getAllByRole("link")
      .find((a) => a.textContent.includes("전체"));
    expect(wholeLink.getAttribute("href")).toContain("pages=3,4");
    expect(allLink).toBeTruthy();
  });

  it("blockedPageLimit=2: 전체가 차단된 SET(SET 1) 버튼 비활성", () => {
    renderPanel({ blockedPageLimit: 2 });
    const set1 = screen.getByRole("button", { name: /SET 1/ });
    const set2 = screen.getByRole("button", { name: /SET 2/ });
    expect(set1.disabled).toBe(true);
    expect(set2.disabled).toBe(false);
  });

  it("blockedPageLimit 미지정(듣기 전용 교재): 기존 동작 유지 — 모든 페이지 학습 가능", () => {
    renderPanel({});
    const page1 = screen.getByRole("link", { name: /1페이지 학습 시작/ });
    expect(page1.getAttribute("href")).toContain("stepId=s1");
    const wholeLink = screen
      .getAllByRole("link")
      .find((a) => a.textContent.includes("전체"));
    expect(wholeLink.getAttribute("href")).toContain("pages=1,2,3,4");
    expect(wholeLink.textContent).toContain("▶ 전체 1~4페이지 학습");
  });
});

describe("TextbookListenSection — 일반교재 판정 전달", () => {
  it("일반교재 Reader 듣기 영역은 blockedPageLimit=2를 전달한다", async () => {
    mockFetchOfficial.mockResolvedValue({
      ok: true,
      allowed: true,
      book: { id: "book1", title: "한국어 기초 알파벳 1권", textbook_id: "tb_1" },
      pages: STEPS,
    });
    render(
      <I18nProvider initialLanguage="ko">
        <MemoryRouter>
          <TextbookListenSection bookId="book1" />
        </MemoryRouter>
      </I18nProvider>
    );
    await waitFor(() => {
      const panelProps = BookPageStudyPanel;
      expect(panelProps).toBeTruthy();
    });
    // BookPageStudyPanel이 mock되지 않았으므로 실제 렌더 결과로 검증한다.
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "1페이지" }).disabled).toBe(true);
      expect(screen.getByRole("button", { name: "2페이지" }).disabled).toBe(true);
      expect(screen.getByRole("button", { name: "3페이지" }).disabled).toBe(false);
    });
  });
});

describe("ListenAndRepeatPage — 일반교재 1~2페이지 재생 차단", () => {
  // ListenAndRepeatPage는 window.location.search를 직접 읽으므로 URL을 먼저 설정한다.
  function renderListen(path) {
    window.history.replaceState({}, "", path);
    return render(
      <MemoryRouter>
        <ListenAndRepeatPage />
      </MemoryRouter>
    );
  }

  it("교재 연결 세트 pages=1,2,3: 1~2페이지 문장 듣기 버튼 비활성, 3페이지 정상", async () => {
    mockFetchOfficial.mockResolvedValue({
      ok: true,
      allowed: true,
      book: { id: "book1", title: "알파벳 1권", textbook_id: "tb_1" },
      pages: STEPS,
    });
    renderListen("/listen-and-repeat?mode=official&bookId=book1&pages=1,2,3");
    await waitFor(() => {
      expect(screen.getByText("문장 듣기")).toBeTruthy();
    });
    const p1Btn = screen.getByRole("button", { name: /1페이지 1번 문장 듣기/ });
    const p2Btn = screen.getByRole("button", { name: /2페이지 1번 문장 듣기/ });
    const p3Btn = screen.getByRole("button", { name: /3페이지 1번 문장 듣기/ });
    expect(p1Btn.disabled).toBe(true);
    expect(p2Btn.disabled).toBe(true);
    expect(p3Btn.disabled).toBe(false);

    fireEvent.click(p3Btn);
    await waitFor(() => {
      expect(mockTts.speakOne).toHaveBeenCalledWith("3페이지 문장1", 1, expect.any(Object));
    });
    expect(mockTts.speakOne).not.toHaveBeenCalledWith(expect.stringContaining("1페이지"), 1, expect.anything());
    expect(mockTts.speakOne).not.toHaveBeenCalledWith(expect.stringContaining("2페이지"), 1, expect.anything());
  });

  it("교재 연결 세트 전체재생: 1~2페이지 문장은 큐에서 제외되고 3페이지부터 재생", async () => {
    mockFetchOfficial.mockResolvedValue({
      ok: true,
      allowed: true,
      book: { id: "book1", title: "알파벳 1권", textbook_id: "tb_1" },
      pages: STEPS,
    });
    renderListen("/listen-and-repeat?mode=official&bookId=book1&pages=1,2,3");
    await waitFor(() => {
      expect(screen.getByText("문장 듣기")).toBeTruthy();
    });
    // 전체 재생 버튼(PlaybackControls)
    const playAllBtn = screen
      .getAllByRole("button")
      .find((b) => !b.disabled && b.textContent.includes("전체 재생"));
    if (!playAllBtn) {
      // 버튼 라벨을 모르면 스킵하지 말고 playAll 직접 트리거 불가 — 실패 처리
      throw new Error("전체 재생 버튼을 찾지 못함");
    }
    fireEvent.click(playAllBtn);
    await waitFor(() => {
      expect(mockTts.playAll).toHaveBeenCalled();
    });
    const queue = mockTts.playAll.mock.calls[0][0];
    expect(queue).toEqual(["3페이지 문장1"]);
  });

  it("1~2페이지만 직접 진입(deep link): 재생 전체 비활성 + 안내 표시", async () => {
    mockFetchOfficial.mockResolvedValue({
      ok: true,
      allowed: true,
      book: { id: "book1", title: "알파벳 1권", textbook_id: "tb_1" },
      pages: STEPS.slice(0, 2),
    });
    renderListen("/listen-and-repeat?mode=official&bookId=book1&pages=1,2");
    await waitFor(() => {
      expect(screen.getByText(/1~2페이지\(표지·목차\)의 음성 재생이 불가/)).toBeTruthy();
    });
    const anyPlayBtn = screen
      .getAllByRole("button")
      .filter((b) => b.textContent.includes("듣기"));
    anyPlayBtn.forEach((b) => expect(b.disabled).toBe(true));
  });

  it("듣기 전용 교재(textbook_id 없음): 1~2페이지도 기존 동작 유지", async () => {
    mockFetchOfficial.mockResolvedValue({
      ok: true,
      allowed: true,
      book: { id: "book9", title: "듣기 전용 세트", textbook_id: "" },
      pages: STEPS,
    });
    renderListen("/listen-and-repeat?mode=official&bookId=book9&pages=1,2,3");
    await waitFor(() => {
      expect(screen.getByText("문장 듣기")).toBeTruthy();
    });
    const p1Btn = screen.getByRole("button", { name: /1페이지 1번 문장 듣기/ });
    expect(p1Btn.disabled).toBe(false);
    fireEvent.click(p1Btn);
    await waitFor(() => {
      expect(mockTts.speakOne).toHaveBeenCalledWith("1페이지 문장1", 1, expect.any(Object));
    });
    expect(screen.queryByText(/음성 재생이 불가/)).toBeNull();
  });
});