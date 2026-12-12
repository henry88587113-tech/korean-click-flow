// 듣기교재 카드/상세 표지(썸네일) 우선순위와 fallback 검증.

import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";

// 통신/유틸 모킹 없이 순수 카드 컴포넌트만 검증한다.
vi.mock("@/lib/listenRepeatCover", () => ({
  resolveBookCoverUrl: (book) =>
    (book && (book.textbook_cover_url || book.thumbnail_url)) || "",
  ensureBookCoverUrls: vi.fn(async () => ({})),
}));

import ListenRepeatBookCard from "@/components/listen-repeat/ListenRepeatBookCard";

const renderCard = (book) =>
  render(
    <MemoryRouter>
      <ListenRepeatBookCard book={book} />
    </MemoryRouter>
  );

const BASE = { title: "말문클릭 듣기교재 1", step_count: 10 };

describe("ListenRepeatBookCard 표지 표시", () => {
  it("(1) 연결 교재 표지(textbook_cover_url)가 최우선 표시된다", () => {
    renderCard({
      ...BASE,
      textbook_cover_url: "https://example.com/cover.jpg",
      thumbnail_url: "https://example.com/thumb.jpg",
    });
    const img = screen.getByRole("img", { name: "말문클릭 듣기교재 1" });
    expect(img.getAttribute("src")).toBe("https://example.com/cover.jpg");
  });

  it("(2) thumbnail_url이 있으면 표지로 사용한다", () => {
    renderCard({ ...BASE, thumbnail_url: "https://heyzine.com/thumb.jpg" });
    const img = screen.getByRole("img", { name: "말문클릭 듣기교재 1" });
    expect(img.getAttribute("src")).toBe("https://heyzine.com/thumb.jpg");
  });

  it("(3) 둘 다 없으면 placeholder(제목 표시, img 없음)", () => {
    renderCard(BASE);
    expect(screen.queryByRole("img")).toBe(null);
    expect(screen.getAllByText("말문클릭 듣기교재 1").length).toBeGreaterThan(0);
  });

  it("이미지 로드 실패 시에만 placeholder로 교체된다", () => {
    const { container } = renderCard({
      ...BASE,
      thumbnail_url: "https://heyzine.com/broken.jpg",
    });
    expect(screen.queryByRole("img")).toBeTruthy();
    fireEvent.error(screen.getByRole("img"));
    expect(screen.queryByRole("img")).toBe(null);
    expect(container.querySelector(".line-clamp-2")).toBeTruthy();
  });

  it("학습 시작 버튼/단계 배지는 그대로 유지된다", () => {
    renderCard(BASE);
    expect(screen.getByText("학습 시작")).toBeTruthy();
    expect(screen.getByText("10단계")).toBeTruthy();
    expect(screen.getByText("🎧 듣고 따라 말하기")).toBeTruthy();
  });
});