/**
 * 일반교재 Reader 듣기모듈 회귀 테스트.
 * getTextbookReaderAccess는 듣기 연결 정보를 response.textbook(=data.textbook)에 담아 반환하며,
 * Reader는 이 위치를 참조해야 TextbookListenSection이 렌더된다.
 * (data.listen_repeat_book_id 같은 최상위 위치를 참조하면 항상 undefined가 되는 버그 방지)
 * 실제 Entity 호출·네트워크 없음.
 */
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { I18nProvider } from "@/i18n/I18nContext";

vi.mock("@/components/SiteHeader", () => ({ default: () => <div data-testid="site-header" /> }));
vi.mock("@/components/SiteFooter", () => ({ default: () => <div data-testid="site-footer" /> }));
vi.mock("@/components/textbooks/TextbookStudyPanel", () => ({
  default: () => <div data-testid="study-panel" />,
}));
vi.mock("@/components/textbooks/TextbookEngagement", () => ({
  default: () => <div data-testid="engagement" />,
}));
vi.mock("@/components/textbooks/RelatedTextbooks", () => ({
  default: () => <div data-testid="related" />,
}));

// 듣기모듈은 bookId 전달 여부만 검증한다(섹션 내부 로직은 별도 테스트 존재).
const mockListenSection = vi.fn(({ bookId }) => (
  <div data-testid="listen-section" data-book-id={bookId || ""} />
));
vi.mock("@/components/textbooks/TextbookListenSection", () => ({
  default: (props) => mockListenSection(props),
}));

const mockReaderAccess = vi.fn();
const mockEngagement = vi.fn(async () => ({ ok: true, like_count: 0, comment_count: 0 }));
vi.mock("@/services/textbookService", () => ({
  fetchTextbookReaderAccess: (...args) => mockReaderAccess(...args),
  fetchTextbookEngagement: (...args) => mockEngagement(...args),
  fetchTextbookCatalog: vi.fn(async () => ({ ok: true, items: [], total: 0 })),
}));

import TextbookReaderPage from "@/pages/TextbookReaderPage";

const READER_ACCESS_OK = {
  ok: true,
  allowed: true,
  textbook: {
    id: "tb1",
    slug: "korean-alphabet-1",
    title: "한국어 기초 알파벳 1권",
    viewer_type: "heyzine",
    listen_repeat_available: true,
    listen_repeat_book_id: "book1",
    listen_repeat_page_count: 21,
  },
  reader_url: "https://heyzine.com/flip-book/VIEWER",
};

function renderReader() {
  return render(
    <I18nProvider initialLanguage="ko">
      <MemoryRouter initialEntries={["/textbooks/korean-alphabet-1/read"]}>
        <Routes>
          <Route path="/textbooks/:slug/read" element={<TextbookReaderPage />} />
        </Routes>
      </MemoryRouter>
    </I18nProvider>
  );
}

describe("TextbookReaderPage 듣기모듈 연결", () => {
  beforeEach(() => {
    mockListenSection.mockClear();
    mockReaderAccess.mockReset();
  });

  it("data.textbook.listen_repeat_book_id를 참조해 TextbookListenSection을 bookId=book1로 렌더한다", async () => {
    mockReaderAccess.mockResolvedValue(READER_ACCESS_OK);
    renderReader();
    await waitFor(() => {
      expect(screen.getByTestId("listen-section")).toBeInTheDocument();
    });
    const section = screen.getByTestId("listen-section");
    expect(section.getAttribute("data-book-id")).toBe("book1");
  });

  it("연결 정보가 없으면 듣기모듈을 렌더하지 않는다", async () => {
    mockReaderAccess.mockResolvedValue({
      ok: true,
      allowed: true,
      textbook: {
        id: "tb2",
        slug: "korean-alphabet-1",
        title: "연결 없는 교재",
        viewer_type: "heyzine",
      },
      reader_url: "https://heyzine.com/flip-book/VIEWER",
    });
    renderReader();
    await waitFor(() => {
      expect(screen.getByTitle("연결 없는 교재")).toBeInTheDocument();
    });
    expect(screen.queryByTestId("listen-section")).toBeNull();
  });
});