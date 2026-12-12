import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";

// 🎧 공식 듣고 따라 말하기 교재 — 학생 흐름 검증
// 1) /listen-repeat-books 카드 렌더 2) 훈련세트 상세 STEP 목록
// 3) /listen-and-repeat 공식 모드가 DB 문장을 바로 로딩하는지

const mocks = vi.hoisted(() => ({
  authed: vi.fn(async () => true),
  redirectToLogin: vi.fn(),
  bookFilter: vi.fn(),
  bookGet: vi.fn(),
  stepFilter: vi.fn(),
  stepGet: vi.fn(),
  officialContent: vi.fn(),
}));

// 상세 페이지는 서버 권한 확인(getListenRepeatOfficialContent) 후 문장을 로딩한다.
vi.mock("@/services/listenRepeatLearningService", () => ({
  fetchListenRepeatOfficialContent: mocks.officialContent,
}));

vi.mock("@/api/base44Client", () => ({
  base44: {
    auth: { isAuthenticated: mocks.authed, redirectToLogin: mocks.redirectToLogin },
    entities: {
      ListenRepeatBook: { filter: mocks.bookFilter, get: mocks.bookGet },
      ListenRepeatStep: { filter: mocks.stepFilter, get: mocks.stepGet },
    },
  },
}));

vi.mock("@/components/SiteHeader", () => ({ default: () => null }));
vi.mock("@/components/SiteFooter", () => ({ default: () => null }));
vi.mock("@/hooks/useListenRepeatTts", () => ({
  default: () => ({
    hasTtsSupport: true,
    hasKoreanVoice: true,
    status: "idle",
    currentIndex: -1,
    playAll: vi.fn(),
    speakOne: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    stop: vi.fn(),
  }),
}));

const BOOK = {
  id: "b1",
  title: "확장과 반복 훈련",
  textbook_id: "tb1",
  textbook_title: "한국어 중급 3권",
  textbook_cover_url: "https://example.com/cover.jpg",
  step_count: 2,
  sort_order: 0,
  active: true,
  show_in_listen_library: true, // 둘 다 노출 명시 설정
};

const STEPS = [
  { id: "s1", book_id: "b1", step_number: 1, title: "기본 표현", sentences: ["저는 요즘 운동을 하게 되었어요.", "한국에 와서 김치를 자주 먹게 되었어요."], active: true },
  { id: "s2", book_id: "b1", step_number: 2, title: "문장 확장", sentences: ["매일 연습하다 보니 발음이 좋아졌어요."], active: true },
];

import ListenRepeatBooksPage from "@/pages/ListenRepeatBooksPage";
import ListenRepeatBookDetailPage from "@/pages/ListenRepeatBookDetailPage";
import ListenAndRepeatPage from "@/pages/ListenAndRepeatPage";

describe("ListenRepeatBooksPage — 공식 듣기 교재 목록", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.authed.mockResolvedValue(true);
    mocks.bookFilter.mockResolvedValue({ items: [BOOK] });
  });
  afterEach(cleanup);

  it("연결 교재 표지·교재명·단계 수와 학습 시작 버튼을 표시한다", async () => {
    render(
      <MemoryRouter>
        <ListenRepeatBooksPage />
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.getByText("확장과 반복 훈련")).toBeInTheDocument());
    expect(screen.getByText("한국어 중급 3권")).toBeInTheDocument();
    expect(screen.getByText("2단계")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "확장과 반복 훈련 학습 시작" })).toHaveAttribute(
      "href",
      "/listen-repeat-books/b1"
    );
  });

  it("직접 업로드 CTA가 /listen-and-repeat로 연결된다", async () => {
    render(
      <MemoryRouter>
        <ListenRepeatBooksPage />
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.getByText("확장과 반복 훈련")).toBeInTheDocument());
    expect(screen.getByText("내 이미지/PDF 업로드").closest("a")).toHaveAttribute(
      "href",
      "/listen-and-repeat"
    );
  });

  it("비로그인 방문자에게 로그인 안내를 표시한다", async () => {
    mocks.authed.mockResolvedValue(false);
    render(
      <MemoryRouter>
        <ListenRepeatBooksPage />
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.getByText("로그인이 필요해요")).toBeInTheDocument());
    expect(mocks.bookFilter).not.toHaveBeenCalled();
  });

  it("일반교재 연결 듣기세트는 노출 허용 시에만 목록에 표시된다", async () => {
    mocks.bookFilter.mockResolvedValue({
      items: [
        { ...BOOK, id: "b2", title: "숨긴 듣기세트", show_in_listen_library: false },
        BOOK,
      ],
    });
    render(
      <MemoryRouter>
        <ListenRepeatBooksPage />
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.getByText("확장과 반복 훈련")).toBeInTheDocument());
    expect(screen.queryByText("숨긴 듣기세트")).not.toBeInTheDocument();
  });

  it("기존 독립 듣기교재(textbook_id 없음, 미설정)는 기존대로 표시된다", async () => {
    mocks.bookFilter.mockResolvedValue({
      items: [
        {
          id: "b3",
          title: "말문클릭 듣기교재 1",
          textbook_id: "",
          textbook_title: "",
          step_count: 1,
          sort_order: 0,
          active: true,
        },
      ],
    });
    render(
      <MemoryRouter>
        <ListenRepeatBooksPage />
      </MemoryRouter>
    );
    await waitFor(() =>
      expect(screen.getAllByText("말문클릭 듣기교재 1").length).toBeGreaterThan(0)
    );
  });
});

describe("ListenRepeatBookDetailPage — STEP 플로우", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.authed.mockResolvedValue(true);
    mocks.bookGet.mockResolvedValue(BOOK);
    mocks.stepFilter.mockResolvedValue({ items: STEPS });
    mocks.officialContent.mockResolvedValue({ ok: true, allowed: true, pages: STEPS });
  });
  afterEach(cleanup);

  const renderDetail = () =>
    render(
      <MemoryRouter initialEntries={["/listen-repeat-books/b1"]}>
        <Routes>
          <Route path="/listen-repeat-books/:id" element={<ListenRepeatBookDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

  it("페이지 번호·SET·문장 수·학습 시작 버튼을 표시한다", async () => {
    renderDetail();
    await waitFor(() =>
      expect(screen.getByRole("link", { name: "1페이지 학습 시작" })).toHaveAttribute(
        "href",
        "/listen-and-repeat?mode=official&stepId=s1"
      )
    );
    expect(screen.getByText("문장 듣기 2개 문장")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "2페이지 학습 시작" })).toHaveAttribute(
      "href",
      "/listen-and-repeat?mode=official&stepId=s2"
    );
    // 순서 안내 문구
    expect(screen.getByText(/1페이지부터 순서대로 학습해 보세요/)).toBeInTheDocument();
    // 관리자가 SET을 실제 입력하지 않은 교재는 빠른 SET 학습 UI를 숨긴다(자동 SET 생성 금지).
    expect(screen.queryByText("SET 1")).toBeNull();
    expect(screen.getByRole("link", { name: "▶ 전체 1~2페이지 학습" })).toHaveAttribute(
      "href",
      "/listen-and-repeat?mode=official&bookId=b1&pages=1,2"
    );
    // STEP 문장은 Entity 직접 읽기가 아니라 서버 권한 확인 경로로만 로딩된다.
    expect(mocks.stepFilter).not.toHaveBeenCalled();
  });

  it("서버 권한 거절(PREMIUM_REQUIRED) 시 Premium 안내 화면을 표시한다", async () => {
    mocks.officialContent.mockResolvedValue({ ok: true, allowed: false, reason: "PREMIUM_REQUIRED" });
    renderDetail();
    await waitFor(() =>
      expect(
        screen.getByText("이 교재의 듣기 학습은 Premium 회원 전용이에요.")
      ).toBeInTheDocument()
    );
    expect(screen.getByText("Premium 안내").closest("a")).toHaveAttribute("href", "/premium");
  });
});

describe("ListenAndRepeatPage — 공식 교재 모드", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.authed.mockResolvedValue(true);
    // 공식 콘텐츠는 서버 권위 경로(getListenRepeatOfficialContent)로만 로딩된다.
    mocks.officialContent.mockResolvedValue({
      ok: true,
      allowed: true,
      book: { id: "b1", title: BOOK.title },
      pages: STEPS,
    });
  });
  afterEach(cleanup);

  it("파일 OCR 없이 저장된 sentences를 바로 로딩한다", async () => {
    window.history.replaceState({}, "", "/listen-and-repeat?mode=official&stepId=s1");
    render(
      <MemoryRouter>
        <ListenAndRepeatPage />
      </MemoryRouter>
    );
    await waitFor(() =>
      expect(screen.getByText("저는 요즘 운동을 하게 되었어요.")).toBeInTheDocument()
    );
    expect(screen.getByText(/공식 말문클릭 교재 학습/)).toBeInTheDocument();
    // 문장은 Entity 직접 읽기가 아니라 서버 권위 경로로만 로딩된다.
    expect(mocks.stepGet).not.toHaveBeenCalled();
    // 직접 업로드 파일 선택 UI는 공식 모드에서 숨겨진다
    expect(screen.queryByText("학습 자료 파일 선택")).toBeNull();
  });

  it("bookId+pages playlist 모드에서 저장된 문장을 페이지 순서대로 병합 로딩한다", async () => {
    window.history.replaceState({}, "", "/listen-and-repeat?mode=official&bookId=b1&pages=1,2");
    render(
      <MemoryRouter>
        <ListenAndRepeatPage />
      </MemoryRouter>
    );
    await waitFor(() =>
      expect(
        screen.getByText("학습 범위: 1~2페이지 · 문장 듣기 3개 문장")
      ).toBeInTheDocument()
    );
    expect(
      screen.getByDisplayValue("매일 연습하다 보니 발음이 좋아졌어요.")
    ).toBeInTheDocument();
    // 페이지 구분 표시는 있지만 OCR/파일 업로드 UI는 없다
    expect(screen.getByText("2페이지")).toBeInTheDocument();
    expect(screen.queryByText("학습 자료 파일 선택")).toBeNull();
    expect(mocks.stepFilter).not.toHaveBeenCalled();
  });

  it("공식 모드 실패 시 개인 업로드 UI로 fallback하지 않는다", async () => {
    mocks.officialContent.mockRejectedValue(new Error("network"));
    window.history.replaceState({}, "", "/listen-and-repeat?mode=official&stepId=s1");
    render(
      <MemoryRouter>
        <ListenAndRepeatPage />
      </MemoryRouter>
    );
    await waitFor(() =>
      expect(
        screen.getByText("공식 교재 학습 정보를 불러오지 못했습니다.")
      ).toBeInTheDocument()
    );
    expect(screen.queryByText("학습 자료 파일 선택")).toBeNull();
    expect(screen.getByText("다시 시도")).toBeInTheDocument();
  });

  it("비로그인 시 로그인 페이지로 리다이렉트한다", async () => {
    mocks.authed.mockResolvedValue(false);
    window.history.replaceState({}, "", "/listen-and-repeat?mode=official&stepId=s1");
    render(
      <MemoryRouter>
        <ListenAndRepeatPage />
      </MemoryRouter>
    );
    await waitFor(() =>
      expect(mocks.redirectToLogin).toHaveBeenCalledWith(
        window.location.href
      )
    );
  });
});