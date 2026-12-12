/**
 * TextbookLibraryPage 로딩 안정화 테스트 — 최초 실패/재시도, 기존 성공 데이터 유지, stale 응답 무시.
 * 실제 네트워크 없음 (textbookService mock).
 */
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, act, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { I18nProvider } from "@/i18n/I18nContext";

vi.mock("@/components/SiteHeader", () => ({ default: () => <div data-testid="site-header" /> }));
vi.mock("@/components/SiteFooter", () => ({ default: () => <div data-testid="site-footer" /> }));

const mockCatalog = vi.fn();
vi.mock("@/services/textbookService", () => ({
  fetchTextbookCatalog: (...args) => mockCatalog(...args),
}));

import TextbookLibraryPage from "@/pages/TextbookLibraryPage";

const BOOKS = [
  { id: "tb_1", slug: "korean-a1-1", title: "한국어 초보 A1-1", subject: "korean", level: "beginner", book_type: "main", access_type: "public", view_count: 1 },
  { id: "tb_2", slug: "korean-a1-2", title: "한국어 초보 A1-2", subject: "korean", level: "beginner", book_type: "main", access_type: "public", view_count: 2 },
];

function renderLibrary() {
  return render(
    <I18nProvider initialLanguage="ko">
      <MemoryRouter>
        <TextbookLibraryPage />
      </MemoryRouter>
    </I18nProvider>
  );
}

// 페이지의 검색 디바운스(250ms)를 통과시킨다.
async function flushDebounce() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 300));
  });
}

describe("TextbookLibraryPage — 로딩 안정화", () => {
  beforeEach(() => {
    mockCatalog.mockReset();
  });

  it("최초 조회 성공 시 교재 카드가 렌더링된다", async () => {
    mockCatalog.mockResolvedValue({ ok: true, items: BOOKS, total: 2 });
    renderLibrary();
    await flushDebounce();
    await waitFor(() => {
      expect(screen.getAllByText("한국어 초보 A1-1").length).toBeGreaterThan(0);
      expect(screen.getAllByText("한국어 초보 A1-2").length).toBeGreaterThan(0);
    });
  });

  it("최초 실패 시 오류 화면 + 다시 시도 → 재시도 성공 시 목록 복구", async () => {
    mockCatalog.mockRejectedValueOnce(new Error("Network Error"));
    renderLibrary();
    await flushDebounce();
    expect(await screen.findByText("교재를 불러오지 못했습니다.")).toBeInTheDocument();

    mockCatalog.mockResolvedValue({ ok: true, items: BOOKS, total: 2 });
    fireEvent.click(screen.getByText("다시 시도"));
    await waitFor(() => {
      expect(screen.getAllByText("한국어 초보 A1-1")[0]).toBeInTheDocument();
    });
  });

  it("성공 데이터가 있는 상태에서 refresh 실패 시 목록을 유지하고 작은 안내만 표시한다", async () => {
    mockCatalog.mockResolvedValue({ ok: true, items: BOOKS, total: 2 });
    renderLibrary();
    await flushDebounce();
    await waitFor(() => {
      expect(screen.getAllByText("한국어 초보 A1-1")[0]).toBeInTheDocument();
    });

    // refresh(재조회) 실패 — service 내부 retry(총 3회 invoke)까지 모두 실패
    mockCatalog.mockRejectedValue(new Error("Network Error"));
    fireEvent.change(screen.getByPlaceholderText("교재 제목 검색"), {
      target: { value: "재조회" },
    });
    await flushDebounce();
    await waitFor(() => {
      expect(screen.getByText("교재를 불러오지 못했습니다.")).toBeInTheDocument();
    });

    // 목록은 유지
    expect(screen.getAllByText("한국어 초보 A1-1")[0]).toBeInTheDocument();
    expect(screen.getAllByText("한국어 초보 A1-2")[0]).toBeInTheDocument();
    // 전체 오류 화면이 아닌 작은 안내 표시
    expect(screen.getByText("교재를 불러오지 못했습니다.")).toBeInTheDocument();
    expect(screen.queryByText("등록된 교재가 없습니다.")).not.toBeInTheDocument();
  });

  it("refresh 실패 안내에서 다시 시도하면 목록이 갱신되고 안내가 사라진다", async () => {
    mockCatalog.mockResolvedValue({ ok: true, items: BOOKS, total: 2 });
    renderLibrary();
    await flushDebounce();
    await waitFor(() => {
      expect(screen.getAllByText("한국어 초보 A1-1")[0]).toBeInTheDocument();
    });

    // service 내부 retry까지 모두 실패해야 refresh 안내가 표시된다
    mockCatalog.mockRejectedValue(new Error("Network Error"));
    fireEvent.change(screen.getByPlaceholderText("교재 제목 검색"), {
      target: { value: "재조회" },
    });
    await flushDebounce();
    await waitFor(() => {
      expect(screen.getByText("교재를 불러오지 못했습니다.")).toBeInTheDocument();
    });

    mockCatalog.mockResolvedValue({ ok: true, items: BOOKS, total: 2 });
    fireEvent.click(screen.getAllByText("다시 시도")[0]);
    await waitFor(() => {
      expect(screen.queryByText("교재를 불러오지 못했습니다.")).not.toBeInTheDocument();
    });
    expect(screen.getAllByText("한국어 초보 A1-1")[0]).toBeInTheDocument();
  });

  it("늦게 도착한 이전(검색어 없음) 응답이 최신(검색어 있음) 응답을 덮어쓰지 않는다", async () => {
    let resolveOld;
    const oldPromise = new Promise((resolve) => { resolveOld = resolve; });
    mockCatalog
      .mockImplementationOnce(() => oldPromise) // 최초 요청: 느림
      .mockResolvedValueOnce({ ok: true, items: [], total: 0 }); // 최신 요청: 빠름

    renderLibrary();
    await flushDebounce(); // 최초(전체) 요청 발화 — pending 유지
    // 검색어 입력 → 최신(검색) 요청 트리거
    fireEvent.change(screen.getByPlaceholderText("교재 제목 검색"), {
      target: { value: "존재하지않는교재" },
    });
    await flushDebounce();
    await waitFor(() => {
      expect(screen.getByText("등록된 교재가 없습니다.")).toBeInTheDocument();
    });

    // 최초 요청(검색어 없음)이 뒤늦게 성공해도 최신 결과(빈 검색 결과)를 유지한다
    await act(async () => {
      resolveOld({ ok: true, items: BOOKS, total: 2 });
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText("한국어 초보 A1-1")).not.toBeInTheDocument();
    expect(screen.getByText("등록된 교재가 없습니다.")).toBeInTheDocument();
  });
});