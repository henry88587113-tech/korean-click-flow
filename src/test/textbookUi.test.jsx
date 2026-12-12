/**
 * 교재 UI 컴포넌트 테스트 — 카드 표시 / Reader 거절 화면 / 목록 빈 상태.
 * 실제 Entity 호출·네트워크 없음 (textbookService mock).
 */
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { I18nProvider } from "@/i18n/I18nContext";

vi.mock("@/components/SiteHeader", () => ({ default: () => <div data-testid="site-header" /> }));
vi.mock("@/components/SiteFooter", () => ({ default: () => <div data-testid="site-footer" /> }));

const mockReaderAccess = vi.fn();
vi.mock("@/services/textbookService", () => ({
  fetchTextbookCatalog: vi.fn(async () => ({ ok: true, items: [], total: 0 })),
  fetchTextbookReaderAccess: (...args) => mockReaderAccess(...args),
  fetchAdminTextbooks: vi.fn(async () => ({ ok: true, items: [], unique_member_viewers: {} })),
  adminCreateTextbook: vi.fn(),
  adminUpdateTextbook: vi.fn(),
  adminSetTextbookPublished: vi.fn(),
  adminDeleteTextbook: vi.fn(),
}));

import { fetchTextbookCatalog } from "@/services/textbookService";
import TextbookCard from "@/components/textbooks/TextbookCard";
import TextbookReaderPage from "@/pages/TextbookReaderPage";
import TextbookLibraryPage from "@/pages/TextbookLibraryPage";

function renderWithProviders(ui, initialEntries = ["/"]) {
  return render(
    <I18nProvider initialLanguage="ko">
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </I18nProvider>
  );
}

// Reader 페이지는 useParams로 slug를 읽으므로 실제 Route 구조로 감싼다.
function renderReader(path) {
  return render(
    <I18nProvider initialLanguage="ko">
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/textbooks/:slug/read" element={<TextbookReaderPage />} />
        </Routes>
      </MemoryRouter>
    </I18nProvider>
  );
}

const SAMPLE_TEXTBOOK = {
  id: "tb_1",
  slug: "korean-a1-1",
  title: "한국어 초보 A1-1",
  subtitle: "기존 한국어 기초 문법",
  subject: "korean",
  level: "beginner",
  level_label: "A1-1",
  book_type: "main",
  access_type: "member",
  cover_image_url: "",
  published_at: "2026-10-09T00:00:00.000Z",
  view_count: 30,
};

describe("TextbookCard", () => {
  it("제목·부제·조회수·접근권한 badge·열기 버튼을 표시하고 Reader 경로로 연결한다", () => {
    renderWithProviders(
      <TextbookCard textbook={SAMPLE_TEXTBOOK} />,
      ["/textbooks"]
    );
    expect(screen.getAllByText("한국어 초보 A1-1").length).toBeGreaterThan(0);
    expect(screen.getByText("기존 한국어 기초 문법")).toBeInTheDocument();
    expect(screen.getByText("2026.10.09")).toBeInTheDocument();
    expect(screen.getByText("30")).toBeInTheDocument();
    expect(screen.getByText("회원 전용")).toBeInTheDocument();
    expect(screen.getByText("교재 열기")).toBeInTheDocument();
    // 외부 Heyzine URL이 카드 어디에도 존재하지 않아야 한다
    expect(document.body.innerHTML).not.toContain("heyzine");
  });

  it("듣기 가능한 교재도 카드에는 교재 열기 버튼 하나만 표시한다", () => {
    const withListen = { ...SAMPLE_TEXTBOOK, listen_repeat_available: true, listen_repeat_book_id: "book1" };
    renderWithProviders(<TextbookCard textbook={withListen} />, ["/textbooks"]);
    expect(screen.getByText("교재 열기")).toBeInTheDocument();
    // 배지(듣기 학습)만 남고 별도 진입 버튼은 없다
    expect(screen.getAllByText("듣기 학습")).toHaveLength(1);
    const links = document.querySelectorAll(`a[href="/textbooks/${withListen.slug}/read"]`);
    expect(links.length).toBeGreaterThan(0);
    expect(document.querySelector(`a[href="/textbooks/${withListen.slug}/read#listen"]`)).toBeNull();
  });

  it("표지가 없으면 깨진 이미지 대신 placeholder를 표시한다", () => {
    renderWithProviders(<TextbookCard textbook={SAMPLE_TEXTBOOK} />, ["/textbooks"]);
    expect(screen.getAllByText("한국어 초보 A1-1").length).toBeGreaterThan(0);
    expect(document.querySelector("img")).toBeNull();
  });
});

describe("TextbookReaderPage 거절 화면", () => {
  beforeEach(() => {
    mockReaderAccess.mockReset();
  });

  it("LOGIN_REQUIRED → 로그인 안내 화면을 표시한다", async () => {
    mockReaderAccess.mockResolvedValue({ ok: true, allowed: false, reason: "LOGIN_REQUIRED" });
    renderReader("/textbooks/korean-a1-1/read");
    await waitFor(() => {
      expect(screen.getByText("로그인 후 이용할 수 있는 교재입니다.")).toBeInTheDocument();
    });
    expect(screen.getByText("로그인")).toBeInTheDocument();
    expect(mockReaderAccess).toHaveBeenCalledWith("korean-a1-1", expect.anything());
  });

  it("PREMIUM_REQUIRED → Premium 안내 화면을 표시한다", async () => {
    mockReaderAccess.mockResolvedValue({ ok: true, allowed: false, reason: "PREMIUM_REQUIRED" });
    renderReader("/textbooks/korean-a1-1/read");
    await waitFor(() => {
      expect(screen.getByText("Premium 회원 전용 교재입니다.")).toBeInTheDocument();
    });
    expect(screen.getByText("Premium 안내 보기")).toBeInTheDocument();
  });

  it("NOT_FOUND → 교재 없음 화면을 표시한다", async () => {
    mockReaderAccess.mockResolvedValue({ ok: true, allowed: false, reason: "NOT_FOUND" });
    renderReader("/textbooks/unknown/read");
    await waitFor(() => {
      expect(screen.getByText("교재를 찾을 수 없습니다.")).toBeInTheDocument();
    });
  });

  it("허용 시 교재 제목과 iframe viewer를 렌더링하고 외부 URL은 iframe src에만 존재한다", async () => {
    mockReaderAccess.mockResolvedValue({
      ok: true,
      allowed: true,
      textbook: { slug: "korean-a1-1", title: "한국어 초보 A1-1", level: "beginner", level_label: "A1-1", viewer_type: "heyzine" },
      reader_url: "https://heyzine.com/flip-book/SECRET-URL",
    });
    renderReader("/textbooks/korean-a1-1/read");
    await waitFor(() => {
      expect(screen.getByTitle("한국어 초보 A1-1")).toBeInTheDocument();
    });
    const iframe = document.querySelector("iframe");
    expect(iframe).not.toBeNull();
    expect(iframe.getAttribute("src")).toBe("https://heyzine.com/flip-book/SECRET-URL");
    expect(iframe.hasAttribute("allowfullscreen")).toBe(true);
    // 새 탭 이동/외부 링크 버튼 없음
    expect(document.querySelectorAll("a[target='_blank']")).toHaveLength(0);
  });
});

describe("TextbookLibraryPage", () => {
  it("제목·설명·필터 라벨이 표시되고 빈 상태가 정상 렌더링된다", async () => {
    renderWithProviders(<TextbookLibraryPage />, ["/textbooks"]);
    expect(screen.getByText("교재 라이브러리")).toBeInTheDocument();
    expect(screen.getByText("레벨과 학습 목적에 맞는 교재를 선택해 학습해 보세요.")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText("등록된 교재가 없습니다.")).toBeInTheDocument();
    });
  });

  it("학습 언어 필터는 제거되고 레벨·교재 유형 필터만 표시된다", async () => {
    renderWithProviders(<TextbookLibraryPage />, ["/textbooks"]);
    expect(screen.queryByText("학습 언어")).not.toBeInTheDocument();
    expect(screen.getByText("레벨")).toBeInTheDocument();
    expect(screen.getByText("교재 유형")).toBeInTheDocument();
    // subject 카탈로그 파라미터는 더 이상 전송하지 않는다 (검색 디바운스 대기 후)
    await waitFor(() => {
      expect(vi.mocked(fetchTextbookCatalog).mock.calls.length).toBeGreaterThan(0);
    });
    for (const [params] of vi.mocked(fetchTextbookCatalog).mock.calls) {
      expect(params).not.toHaveProperty("subject");
    }
  });
});