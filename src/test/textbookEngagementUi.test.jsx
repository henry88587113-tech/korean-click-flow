/**
 * 교재 Engagement UI 테스트 — 좋아요(guest/로그인/토글), 댓글(guest 작성 불가/빈 댓글/빈 상태/목록).
 * 실제 Entity 호출·네트워크 없음 (textbookService + AuthContext mock).
 */
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { I18nProvider } from "@/i18n/I18nContext";

vi.mock("@/components/SiteHeader", () => ({ default: () => <div data-testid="site-header" /> }));
vi.mock("@/components/SiteFooter", () => ({ default: () => <div data-testid="site-footer" /> }));

const mockToggleLike = vi.fn();
const mockFetchComments = vi.fn();
const mockCreateComment = vi.fn();

vi.mock("@/services/textbookService", () => ({
  fetchTextbookEngagement: vi.fn(async () => ({
    ok: true,
    textbook_id: "tb_1",
    like_count: 8,
    comment_count: 3,
    liked: false,
    related: [],
  })),
  toggleTextbookLike: (...args) => mockToggleLike(...args),
  fetchTextbookComments: (...args) => mockFetchComments(...args),
  createTextbookComment: (...args) => mockCreateComment(...args),
  updateTextbookComment: vi.fn(),
  deleteTextbookComment: vi.fn(),
  fetchTextbookCatalog: vi.fn(),
  fetchTextbookReaderAccess: vi.fn(),
  fetchAdminTextbooks: vi.fn(),
  adminCreateTextbook: vi.fn(),
  adminUpdateTextbook: vi.fn(),
  adminSetTextbookPublished: vi.fn(),
  adminDeleteTextbook: vi.fn(),
  adminRefreshTextbookCover: vi.fn(),
}));

let mockAuth = { user: null, isAuthenticated: false, authChecked: true };
vi.mock("@/lib/AuthContext", () => ({
  useAuth: () => mockAuth,
}));

import TextbookEngagement from "@/components/textbooks/TextbookEngagement";

function renderEngagement() {
  return render(
    <I18nProvider initialLanguage="ko">
      <MemoryRouter>
        <TextbookEngagement
          textbookId="tb_1"
          slug="korean-beginner-a1-1"
          initial={{ like_count: 8, comment_count: 3, liked: false, related: [] }}
          onCountsChange={() => {}}
        />
      </MemoryRouter>
    </I18nProvider>
  );
}

beforeEach(() => {
  mockToggleLike.mockReset();
  mockFetchComments.mockReset();
  mockCreateComment.mockReset();
  mockAuth = { user: null, isAuthenticated: false, authChecked: true };
  window.confirm = vi.fn(() => true);
});

describe("좋아요", () => {
  it("게스트는 좋아요 클릭 시 로그인 안내를 표시한다(좋아요 API 호출 없음)", async () => {
    mockFetchComments.mockResolvedValue({ ok: true, items: [], has_more: false, comment_count: 3 });
    renderEngagement();
    const likeButton = await screen.findByRole("button", { name: /좋아요/ });
    fireEvent.click(likeButton);
    expect(await screen.findByText("좋아요를 누르려면 로그인해 주세요.")).toBeInTheDocument();
    expect(screen.getAllByText("로그인").length).toBeGreaterThan(0);
    expect(mockToggleLike).not.toHaveBeenCalled();
  });

  it("로그인 사용자 좋아요 → Backend 권위 응답으로 표시/카운트 갱신", async () => {
    mockAuth = {
      user: { id: "u_1", role: "user" },
      isAuthenticated: true,
      authChecked: true,
    };
    mockFetchComments.mockResolvedValue({ ok: true, items: [], has_more: false, comment_count: 3 });
    mockToggleLike.mockResolvedValue({ ok: true, liked: true, like_count: 9 });
    renderEngagement();
    const likeButton = await screen.findByRole("button", { name: /좋아요/ });
    fireEvent.click(likeButton);
    await waitFor(() => {
      expect(screen.getByText("9")).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: /좋아요 취소|Unlike|좋아요/ })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(mockToggleLike).toHaveBeenCalledWith("tb_1");
  });
});

describe("댓글", () => {
  it("댓글이 없으면 '첫 댓글을 남겨보세요.'를 표시한다", async () => {
    mockFetchComments.mockResolvedValue({ ok: true, items: [], has_more: false, comment_count: 0 });
    renderEngagement();
    expect(await screen.findByText("첫 댓글을 남겨보세요.")).toBeInTheDocument();
  });

  it("게스트는 댓글 작성 입력 대신 로그인 안내를 표시한다", async () => {
    mockFetchComments.mockResolvedValue({ ok: true, items: [], has_more: false, comment_count: 0 });
    renderEngagement();
    expect(await screen.findByText("댓글을 작성하려면 로그인해 주세요.")).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("댓글을 입력해 주세요...")).not.toBeInTheDocument();
  });

  it("로그인 사용자 빈 댓글 제출은 거부된다(API 호출 없음)", async () => {
    mockAuth = {
      user: { id: "u_1", role: "user" },
      isAuthenticated: true,
      authChecked: true,
    };
    mockFetchComments.mockResolvedValue({ ok: true, items: [], has_more: false, comment_count: 0 });
    renderEngagement();
    await screen.findByPlaceholderText("댓글을 입력해 주세요...");
    fireEvent.click(screen.getByRole("button", { name: "댓글 등록" }));
    expect(await screen.findByText("댓글 내용을 입력해 주세요.")).toBeInTheDocument();
    expect(mockCreateComment).not.toHaveBeenCalled();
  });

  it("로그인 사용자 댓글 작성 성공 시 목록 최상단에 추가된다", async () => {
    mockAuth = {
      user: { id: "u_1", role: "user" },
      isAuthenticated: true,
      authChecked: true,
    };
    mockFetchComments.mockResolvedValue({ ok: true, items: [], has_more: false, comment_count: 0 });
    mockCreateComment.mockResolvedValue({
      ok: true,
      item: {
        id: "c_1",
        content: "이 교재로 문장 연습하기 좋아요.",
        created_at: "2026-10-11T00:00:00.000Z",
        updated_at: "2026-10-11T00:00:00.000Z",
        author_user_id: "u_1",
        author_name: "민아",
        author_image_url: "",
      },
      comment_count: 1,
    });
    renderEngagement();
    const input = await screen.findByPlaceholderText("댓글을 입력해 주세요...");
    fireEvent.change(input, { target: { value: "이 교재로 문장 연습하기 좋아요." } });
    fireEvent.click(screen.getByRole("button", { name: "댓글 등록" }));
    await waitFor(() => {
      expect(screen.getByText("이 교재로 문장 연습하기 좋아요.")).toBeInTheDocument();
    });
    expect(screen.getByText("민아")).toBeInTheDocument();
  });

  it("게스트는 댓글 목록을 읽을 수 있다(작성자 닉네임 표시, 이메일 없음)", async () => {
    mockFetchComments.mockResolvedValue({
      ok: true,
      items: [
        {
          id: "c_1",
          content: "이 교재로 문장 연습하기 좋아요.",
          created_at: "2026-10-11T00:00:00.000Z",
          author_user_id: "u_2",
          author_name: "민아",
          author_image_url: "",
        },
      ],
      has_more: true,
      next_cursor: "cur_1",
      comment_count: 1,
    });
    renderEngagement();
    await waitFor(() => {
      expect(screen.getByText("이 교재로 문장 연습하기 좋아요.")).toBeInTheDocument();
    });
    expect(screen.getByText("민아")).toBeInTheDocument();
    expect(screen.queryByText(/@/)).not.toBeInTheDocument();
    expect(screen.getByText("댓글 더 보기")).toBeInTheDocument();
  });

  it("댓글 로딩 실패 시 안내 + 다시 시도를 표시한다", async () => {
    mockFetchComments.mockRejectedValue(new Error("network"));
    renderEngagement();
    expect(await screen.findByText("댓글을 불러오지 못했습니다.")).toBeInTheDocument();
    expect(screen.getByText("다시 시도")).toBeInTheDocument();
  });
});