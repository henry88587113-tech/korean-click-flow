/**
 * /reviews 페이지 전용 테스트.
 * 1. SiteHeader 표시 (커뮤니티 그룹 포함)
 * 2. breadcrumb (홈 > 커뮤니티 > 학습 후기)
 * 3. SiteFooter 표시
 * 4. 상단 통계 = 후기 목록 = 동일 merged dataset (single source of truth)
 * 5. 설문 후기 + DB 후기 병합 / id 기준 dedupe
 * 6. rating 없는 후기는 통계 제외, 임의 부여 없음
 * 7. 검색 시 결과 개수 표시
 */
import React from "react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { I18nProvider } from "@/i18n/I18nContext";
import ReviewsPage from "@/pages/ReviewsPage";
import { fetchPublicReviews } from "@/services/reviewService";
import { computeReviewStats, dedupeReviewsById, applyReviewFilters } from "@/lib/reviewStats";

vi.mock("@/lib/AuthContext", () => ({
  AuthProvider: ({ children }) => <>{children}</>,
  useAuth: () => ({
    user: null,
    isAuthenticated: false,
    authChecked: true,
    logout: vi.fn(),
  }),
}));

vi.mock("@/services/reviewService", () => ({
  fetchPublicReviews: vi.fn(),
  fetchReviewSummary: vi.fn(),
  submitReview: vi.fn(),
  submitReviewReport: vi.fn(),
}));

vi.mock("@/api/base44Client", () => ({
  base44: {
    auth: { me: vi.fn().mockResolvedValue({ id: "u1" }) },
    analytics: { track: vi.fn() },
    entities: {},
    functions: { invoke: vi.fn() },
  },
}));

const DB_A = {
  id: "db-1", review_scope: "game", game_type: "typing", rating: 4,
  title: "", content: "게임 후기입니다", owner_user_id: "u1", nickname: "학습자A",
  country_code: "", level_code: "", is_featured: false, helpful_count: 0,
  created_date: "2026-01-02T00:00:00Z", published_at: null,
};
const DB_B = {
  id: "db-2", review_scope: "service", game_type: "", rating: 5,
  title: "좋아요", content: "서비스가 좋습니다", owner_user_id: "u2", nickname: "학습자B",
  country_code: "", level_code: "", is_featured: true, helpful_count: 2,
  created_date: "2026-01-03T00:00:00Z", published_at: null,
};
// 설문 후기와 동일한 id로 들어오는 DB 레코드 → dedupe 대상
const DB_DUP = {
  id: "survey-review-01", review_scope: "service", rating: 3,
  title: "중복", content: "이 레코드는 표시되면 안 됩니다", owner_user_id: "u3",
};

function renderReviews() {
  return render(
    <MemoryRouter>
      <I18nProvider initialLanguage="ko">
        <ReviewsPage />
      </I18nProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  fetchPublicReviews.mockResolvedValue({
    ok: true, items: [DB_DUP, DB_A, DB_B], total: 3, has_more: false, page: 1, limit: 50,
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("사이트 내비게이션 복구", () => {
  it("SiteHeader가 표시된다 (커뮤니티 그룹 포함)", () => {
    renderReviews();
    expect(screen.getAllByText("커뮤니티").length).toBeGreaterThan(0);
  });

  it("breadcrumb에 홈 링크(/)와 커뮤니티, 학습 후기가 표시된다", () => {
    const { container } = renderReviews();
    const breadcrumb = container.querySelector('nav[aria-label="breadcrumb"]');
    expect(breadcrumb).toBeTruthy();
    const homeLink = breadcrumb.querySelector('a[href="/"]');
    expect(homeLink).toBeTruthy();
    expect(homeLink.textContent).toBe("홈");
    expect(breadcrumb.textContent).toContain("커뮤니티");
    expect(breadcrumb.textContent).toContain("학습자 후기");
  });

  it("SiteFooter가 하단에 표시된다", () => {
    const { container } = renderReviews();
    expect(container.textContent).toContain("사업자등록번호 537-19-02521");
  });
});

describe("상단 통계 = 후기 목록 동일 dataset", () => {
  it("설문 후기 + DB 후기가 병합되고, 중복 id는 한 번만 표시된다", async () => {
    renderReviews();
    // 설문 12개 + DB 2개(중복 1개 제외) = 14
    await waitFor(() => expect(screen.getByText("학습자 후기 14개")).toBeTruthy());
    // 중복 레코드 내용은 표시되지 않는다
    expect(screen.queryByText("이 레코드는 표시되면 안 됩니다")).toBeNull();
    // 설문 후기(1페이지) 표시 확인 후, 2페이지에서 DB 후기 표시 확인
    expect(screen.getByText("게임들이 정말 재미있고 한국어 공부에도 많은 도움이 돼요.")).toBeTruthy();
    // 다음 페이지 버튼 (페이지네이션 영역의 활성 버튼)
    const pagDiv = screen.getByText("1 / 2").closest("div");
    const nextBtn = [...pagDiv.querySelectorAll("button")].find((b) => !b.disabled);
    fireEvent.click(nextBtn);
    await waitFor(() => expect(screen.getByText("게임 후기입니다")).toBeTruthy());
    expect(screen.getByText("서비스가 좋습니다")).toBeTruthy();
  });

  it("상단 통계의 후기 수·평균·분포가 동일 dataset 기준이다", async () => {
    renderReviews();
    // 평균: (설문 12개×5 + DB 4점 + DB 5점) / 14 = 69/14 ≈ 4.9
    await waitFor(() => expect(screen.getByText("4.9")).toBeTruthy());
    await waitFor(() => expect(screen.getByText("후기 14개")).toBeTruthy());
    // 분포 합계 = rating 보유 후기 수(14): 5점 13 + 4점 1
    const summaryCard = screen.getByText("후기 14개").closest("div.rounded-xl");
    expect(summaryCard.textContent).toContain("13");
    expect(summaryCard.textContent).toContain("1");
  });

  it("rating이 없는 후기는 통계에서 제외되고 임의 부여되지 않는다", () => {
    const stats = computeReviewStats([
      { id: "r1", rating: 5 },
      { id: "r2", rating: 4 },
      { id: "r3" }, // rating 없음
    ]);
    expect(stats.total_count).toBe(3);
    expect(stats.rating_count).toBe(2);
    expect(stats.avg_rating).toBe(4.5);
    expect(stats.rating_distribution).toEqual({ 5: 1, 4: 1, 3: 0, 2: 0, 1: 0 });
  });

  it("dedupe는 동일 id의 첫 번째 항목을 유지한다", () => {
    const merged = dedupeReviewsById([
      { id: "s1", rating: 5, content: "first" },
      { id: "s1", rating: 1, content: "second" },
      { id: "s2", content: "ok" },
    ]);
    expect(merged.length).toBe(2);
    expect(merged[0].content).toBe("first");
  });
});

describe("필터/검색 결과 개수", () => {
  it("검색 시 결과 개수와 목록이 일치한다", async () => {
    renderReviews();
    await waitFor(() => expect(screen.getByText("학습자 후기 14개")).toBeTruthy());
    fireEvent.change(screen.getByPlaceholderText("후기 검색"), {
      target: { value: "게임 후기입니다" },
    });
    await waitFor(() => expect(screen.getByText("검색 결과 1개")).toBeTruthy());
    expect(screen.getByText("게임 후기입니다")).toBeTruthy();
    expect(screen.queryByText("서비스가 좋습니다")).toBeNull();
  });

  it("applyReviewFilters가 scope/rating/정렬을 올바르게 적용한다", () => {
    const list = [DB_A, DB_B, { id: "s-1", rating: 5, content: "설문 후기" }];
    expect(applyReviewFilters(list, { scope: "game" }).length).toBe(1);
    expect(applyReviewFilters(list, { rating: 5 }).map((r) => r.id).sort()).toEqual(["db-2", "s-1"]);
    const sorted = applyReviewFilters(list, { sort: "rating_high" });
    expect(sorted[0].rating).toBe(5);
  });
});

describe("기존 기능 유지", () => {
  it("후기 작성 버튼이 동작한다", async () => {
    renderReviews();
    await waitFor(() => expect(screen.getByText("학습자 후기 14개")).toBeTruthy());
    fireEvent.click(screen.getByText("후기 작성"));
    // 작성 Dialog가 열린다 (role=dialog 존재로 검증)
    await waitFor(() =>
      expect(document.querySelector('[role="dialog"]')).toBeTruthy()
    );
  });

  it("후기 카드에 신고 버튼이 유지된다", async () => {
    renderReviews();
    await waitFor(() => expect(screen.getByText("학습자 후기 14개")).toBeTruthy());
    expect(screen.getAllByText("신고").length).toBeGreaterThan(0);
  });
});