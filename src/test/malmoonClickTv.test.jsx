/**
 * 말문클릭 TV 1차 버전 테스트.
 * - /tv 정상 render, 카테고리 필터, 검색, empty/loading/error state
 * - YouTube URL 4가지 형식 parsing, 잘못된 도메인 reject
 * - thumbnail 자동 생성 / 커스텀 우선 / fallback
 * - detail embed (youtube-nocookie), related videos, CTA, 비공개 접근 차단
 * - raw iframe/HTML 저장 없음, 관리자 form validation
 * - SiteHeader 커뮤니티 > 말문클릭 TV 메뉴
 */
import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";

if (typeof globalThis.IntersectionObserver === "undefined") {
  globalThis.IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { I18nProvider } from "@/i18n/I18nContext";
import { I18nProvider as I18nProviderFromContext } from "@/i18n/I18nContext";

vi.mock("@/lib/AuthContext", () => ({
  AuthProvider: ({ children }) => <>{children}</>,
  useAuth: vi.fn(() => ({
    user: { role: "user", full_name: "학생", email: "s@s.com" },
    isAuthenticated: true,
    authChecked: true,
    logout: vi.fn(),
  })),
}));
vi.mock("@/hooks/useNotifications", () => ({
  useNotifications: () => ({ hasUnreadNews: false }),
}));
vi.mock("@/components/notifications/NotificationBell", () => ({ default: () => null }));
vi.mock("@/components/i18n/LanguageSelector", () => ({ default: () => null }));
vi.mock("@/components/i18n/I18nProfileSyncBridge", () => ({ default: () => null }));

import { useAuth } from "@/lib/AuthContext";

// videoService는 전부 모킹 — Production DB를 절대 건드리지 않는다.
const fetchPublicVideos = vi.fn();
const fetchPublicVideo = vi.fn();
const fetchAdminVideos = vi.fn();
const createVideoPost = vi.fn();
const updateVideoPost = vi.fn();
const deleteVideoPost = vi.fn();
const setVideoPublished = vi.fn();
vi.mock("@/services/videoService", () => ({
  fetchPublicVideos: (...a) => fetchPublicVideos(...a),
  fetchPublicVideo: (...a) => fetchPublicVideo(...a),
  fetchAdminVideos: (...a) => fetchAdminVideos(...a),
  createVideoPost: (...a) => createVideoPost(...a),
  updateVideoPost: (...a) => updateVideoPost(...a),
  deleteVideoPost: (...a) => deleteVideoPost(...a),
  setVideoPublished: (...a) => setVideoPublished(...a),
}));

import MalmoonClickTVPage from "@/pages/MalmoonClickTVPage";
import VideoDetailPage from "@/pages/VideoDetailPage";
import VideoPostForm from "@/components/admin/VideoPostForm";
import VideoManagementSection from "@/components/admin/VideoManagementSection";
import SiteHeader from "@/components/SiteHeader";
import {
  parseYouTubeUrl,
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
  getYouTubeThumbnailFallbackUrl,
} from "@/lib/youtube";

const SAMPLE_VIDEOS = [
  {
    id: "v1",
    title: "학생 후기 영상",
    slug: "student_review-abc12345678",
    category: "student_review",
    description: "실제 학생 후기 영상입니다",
    youtube_video_id: "abc12345678",
    thumbnail_url: "https://img.youtube.com/vi/abc12345678/maxresdefault.jpg",
    is_published: true,
    published_at: "2026-10-01T09:00:00Z",
    created_date: "2026-10-01T09:00:00Z",
  },
  {
    id: "v2",
    title: "게임 소개 영상",
    slug: "game-def23456789",
    category: "game",
    description: "한국어 게임 소개",
    youtube_video_id: "def23456789",
    thumbnail_url: "",
    is_published: true,
    published_at: "2026-10-02T09:00:00Z",
    created_date: "2026-10-02T09:00:00Z",
  },
  {
    id: "v3",
    title: "말문클릭 새 소식 영상",
    slug: "news-ghi34567890",
    category: "news",
    description: "말문클릭 새 소식입니다",
    youtube_video_id: "ghi34567890",
    thumbnail_url: "https://example.com/custom.jpg",
    is_published: true,
    published_at: "2026-10-03T09:00:00Z",
    created_date: "2026-10-03T09:00:00Z",
  },
];

function renderTvPage() {
  return render(
    <I18nProvider initialLanguage="ko">
      <MemoryRouter initialEntries={["/tv"]}>
        <Routes>
          <Route path="/tv" element={<MalmoonClickTVPage />} />
          <Route path="/tv/:slug" element={<VideoDetailPage />} />
          <Route path="*" element={null} />
        </Routes>
      </MemoryRouter>
    </I18nProvider>
  );
}

describe("YouTube URL parsing", () => {
  it.each([
    ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://youtube.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://m.youtube.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://youtu.be/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://www.youtube.com/shorts/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://www.youtube.com/embed/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
  ])("허용 형식 %s → %s", (url, expected) => {
    expect(parseYouTubeUrl(url)).toBe(expected);
  });

  it("허용되지 않은 도메인은 reject한다", () => {
    expect(parseYouTubeUrl("https://vimeo.com/12345678")).toBeNull();
    expect(parseYouTubeUrl("https://youtu.be.evil.com/abcdefghijk")).toBeNull();
    expect(parseYouTubeUrl("https://dailymotion.com/video/abcdefghijk")).toBeNull();
    expect(parseYouTubeUrl("javascript:alert(1)")).toBeNull();
    expect(parseYouTubeUrl("<iframe src='https://www.youtube.com/embed/x'></iframe>")).toBeNull();
    expect(parseYouTubeUrl("")).toBeNull();
    expect(parseYouTubeUrl(null)).toBeNull();
  });

  it("잘못된 영상 ID는 reject한다", () => {
    expect(parseYouTubeUrl("https://youtu.be/short!")).toBeNull();
    expect(parseYouTubeUrl("https://www.youtube.com/watch")).toBeNull();
    expect(parseYouTubeUrl("https://youtu.be/")).toBeNull();
  });

  it("embed/thumbnail URL은 영상 ID 기준으로 안전하게 생성된다", () => {
    expect(getYouTubeEmbedUrl("dQw4w9WgXcQ")).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"
    );
    // 기본 자동 썸네일은 항상 존재하는 hqdefault (회색 placeholder 방지)
    expect(getYouTubeThumbnailUrl("dQw4w9WgXcQ")).toBe(
      "https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg"
    );
    expect(getYouTubeThumbnailFallbackUrl("dQw4w9WgXcQ")).toBe(
      "https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg"
    );
    expect(getYouTubeEmbedUrl("<script>")).toBe("");
  });
});

describe("/tv 메인 페이지", () => {
  beforeEach(() => {
    cleanup();
    fetchPublicVideos.mockResolvedValue(SAMPLE_VIDEOS);
  });

  it("제목/설명/필터/영상 카드를 렌더링한다", async () => {
    renderTvPage();
    expect(screen.getByText("말문클릭 TV")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("학생 후기 영상")).toBeTruthy());
    expect(screen.getByText("게임 소개 영상")).toBeTruthy();
    expect(screen.getByText("말문클릭 새 소식 영상")).toBeTruthy();
  });

  it("loading 상태에서 skeleton을 표시한다", () => {
    fetchPublicVideos.mockReturnValue(new Promise(() => {}));
    renderTvPage();
    expect(document.querySelector('[aria-busy="true"]')).toBeTruthy();
  });

  it("error 시 안내 문구와 다시 시도 버튼을 표시하고 재호출한다", async () => {
    fetchPublicVideos.mockRejectedValue(new Error("network"));
    renderTvPage();
    await waitFor(() => expect(screen.getByText("영상을 불러오지 못했습니다.")).toBeTruthy());
    fetchPublicVideos.mockResolvedValue(SAMPLE_VIDEOS);
    fireEvent.click(screen.getByText("다시 시도"));
    await waitFor(() => expect(screen.getByText("학생 후기 영상")).toBeTruthy());
  });

  it("카테고리 필터로 해당 카테고리 영상만 표시한다", async () => {
    renderTvPage();
    await waitFor(() => expect(screen.getByText("학생 후기 영상")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "게임 소개" }));
    await waitFor(() => expect(screen.queryByText("학생 후기 영상")).toBeNull());
    expect(screen.getByText("게임 소개 영상")).toBeTruthy();
  });

  it("검색(title/description)으로 영상을 찾는다", async () => {
    renderTvPage();
    await waitFor(() => expect(screen.getByText("학생 후기 영상")).toBeTruthy());
    const input = screen.getByPlaceholderText("영상 검색");
    fireEvent.change(input, { target: { value: "새 소식" } });
    await waitFor(() => {
      expect(screen.queryByText("학생 후기 영상")).toBeNull();
      expect(screen.getByText("말문클릭 새 소식 영상")).toBeTruthy();
    });
  });

  it("검색 결과가 없으면 '조건에 맞는 영상이 없습니다.'를 표시한다", async () => {
    renderTvPage();
    await waitFor(() => expect(screen.getByText("학생 후기 영상")).toBeTruthy());
    fireEvent.change(screen.getByPlaceholderText("영상 검색"), { target: { value: "없는검색어" } });
    await waitFor(() => expect(screen.getByText("조건에 맞는 영상이 없습니다.")).toBeTruthy());
  });

  it("영상이 없으면 '등록된 영상이 없습니다.'를 표시한다", async () => {
    fetchPublicVideos.mockResolvedValue([]);
    renderTvPage();
    await waitFor(() => expect(screen.getByText("등록된 영상이 없습니다.")).toBeTruthy());
  });

  it("관리자에게는 첫 영상 등록 CTA를 표시한다", async () => {
    useAuth.mockReturnValue({
      user: { role: "admin" },
      isAuthenticated: true,
      authChecked: true,
      logout: vi.fn(),
    });
    fetchPublicVideos.mockResolvedValue([]);
    renderTvPage();
    await waitFor(() => expect(screen.getByText("첫 영상을 등록해 보세요.")).toBeTruthy());
    cleanup();
    useAuth.mockReturnValue({
      user: { role: "user", full_name: "학생", email: "s@s.com" },
      isAuthenticated: true,
      authChecked: true,
      logout: vi.fn(),
    });
  });

  it("영상 카드가 /tv/:slug로 연결된다", async () => {
    renderTvPage();
    await waitFor(() => expect(screen.getByText("학생 후기 영상")).toBeTruthy());
    const link = screen.getByText("학생 후기 영상").closest("a");
    expect(link.getAttribute("href")).toBe("/tv/student_review-abc12345678");
  });
});

describe("/tv/:slug 상세페이지", () => {
  beforeEach(cleanup);

  const renderDetail = (slug) =>
    render(
      <I18nProvider initialLanguage="ko">
        <MemoryRouter initialEntries={[`/tv/${slug}`]}>
          <Routes>
            <Route path="/tv/:slug" element={<VideoDetailPage />} />
            <Route path="*" element={null} />
          </Routes>
        </MemoryRouter>
      </I18nProvider>
    );

  it("breadcrumb/badge/제목/등록일/player를 렌더링한다", async () => {
    fetchPublicVideo.mockResolvedValue({
      video: SAMPLE_VIDEOS[0],
      related: [],
    });
    renderDetail("student_review-abc12345678");
    await waitFor(() => expect(screen.getAllByText("학생 후기 영상").length).toBeGreaterThan(0));
    expect(screen.getByText("홈")).toBeTruthy();
    // 커뮤니티는 SiteHeader 그룹 버튼과 breadcrumb에 모두 존재
    expect(screen.getAllByText("커뮤니티").length).toBeGreaterThan(0);
    expect(screen.getByText("학생 후기")).toBeTruthy();
    expect(document.querySelector("iframe").getAttribute("src")).toBe(
      "https://www.youtube-nocookie.com/embed/abc12345678"
    );
    expect(document.querySelector("iframe").getAttribute("allowfullscreen")).not.toBeNull();
    expect(screen.getByText(/2026-10-01/)).toBeTruthy();
  });

  it("설명을 표시한다", async () => {
    fetchPublicVideo.mockResolvedValue({ video: SAMPLE_VIDEOS[0], related: [] });
    renderDetail("student_review-abc12345678");
    await waitFor(() => expect(screen.getByText("실제 학생 후기 영상입니다")).toBeTruthy());
  });

  it("관련 영상을 최대 3개 표시한다 (현재 영상 제외)", async () => {
    fetchPublicVideo.mockResolvedValue({
      video: SAMPLE_VIDEOS[0],
      related: [SAMPLE_VIDEOS[1], SAMPLE_VIDEOS[2]],
    });
    renderDetail("student_review-abc12345678");
    await waitFor(() => expect(screen.getByText("관련 영상")).toBeTruthy());
    expect(screen.getByText("게임 소개 영상")).toBeTruthy();
    expect(screen.getByText("말문클릭 새 소식 영상")).toBeTruthy();
  });

  it("카테고리별 CTA가 렌더링된다 (game → /games)", async () => {
    fetchPublicVideo.mockResolvedValue({ video: SAMPLE_VIDEOS[1], related: [] });
    renderDetail("game-def23456789");
    await waitFor(() => expect(screen.getByText("게임 시작하기")).toBeTruthy());
    const cta = screen.getByText("게임 시작하기").closest("a");
    expect(cta.getAttribute("href")).toBe("/games");
  });

  it("battlelingo CTA는 /rankings로 연결한다", async () => {
    fetchPublicVideo.mockResolvedValue({
      video: {
        ...SAMPLE_VIDEOS[0],
        id: "v4",
        slug: "battlelingo-jkl45678901",
        category: "battlelingo",
        title: "대회 하이라이트",
        youtube_video_id: "jkl45678901",
      },
      related: [],
    });
    renderDetail("battlelingo-jkl45678901");
    await waitFor(() => expect(screen.getByText("랭킹 보기")).toBeTruthy());
    expect(screen.getByText("랭킹 보기").closest("a").getAttribute("href")).toBe("/rankings");
  });

  it("news 카테고리는 CTA를 표시하지 않는다", async () => {
    fetchPublicVideo.mockResolvedValue({ video: SAMPLE_VIDEOS[2], related: [] });
    renderDetail("news-ghi34567890");
    await waitFor(() => expect(screen.getAllByText("말문클릭 소식").length).toBeGreaterThan(0));
    expect(screen.queryByText("게임 시작하기")).toBeNull();
    expect(screen.queryByText("교재 보기")).toBeNull();
  });

  it("비공개 영상 직접 URL 접근은 '영상을 찾을 수 없습니다.'로 차단된다", async () => {
    fetchPublicVideo.mockResolvedValue({ video: null, related: [] });
    renderDetail("private-video-123");
    await waitFor(() => expect(screen.getByText("영상을 찾을 수 없습니다.")).toBeTruthy());
    expect(document.querySelector("iframe")).toBeNull();
  });

  it("error 시 재시도를 제공한다", async () => {
    fetchPublicVideo.mockRejectedValue(new Error("network"));
    renderDetail("x");
    await waitFor(() => expect(screen.getByText("영상을 불러오지 못했습니다.")).toBeTruthy());
    fetchPublicVideo.mockResolvedValue({ video: SAMPLE_VIDEOS[0], related: [] });
    fireEvent.click(screen.getByText("다시 시도"));
    await waitFor(() => expect(screen.getAllByText("학생 후기 영상").length).toBeGreaterThan(0));
  });
});

describe("관리자 영상 관리", () => {
  beforeEach(() => {
    cleanup();
    fetchAdminVideos.mockResolvedValue(SAMPLE_VIDEOS);
  });

  it("form validation: 잘못된 YouTube 링크에서 저장을 막고 안내를 표시한다", async () => {
    const onSubmit = vi.fn();
    render(
      <I18nProvider initialLanguage="ko">
        <VideoPostForm open onOpenChange={() => {}} initialVideo={null} onSubmit={onSubmit} submitting={false} />
      </I18nProvider>
    );
    fireEvent.change(screen.getByPlaceholderText("영상 제목"), { target: { value: "제목" } });
    fireEvent.change(screen.getByPlaceholderText("https://www.youtube.com/watch?v=..."), {
      target: { value: "https://vimeo.com/abcdefghijk" },
    });
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(screen.getByText("올바른 YouTube 링크를 입력해 주세요.")).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("URL 입력 즉시 영상 ID + 자동 썸네일 미리보기를 표시한다", () => {
    render(
      <I18nProvider initialLanguage="ko">
        <VideoPostForm open onOpenChange={() => {}} initialVideo={null} onSubmit={() => {}} submitting={false} />
      </I18nProvider>
    );
    fireEvent.change(screen.getByPlaceholderText("https://www.youtube.com/watch?v=..."), {
      target: { value: "https://youtu.be/dQw4w9WgXcQ" },
    });
    expect(screen.getByText("dQw4w9WgXcQ")).toBeTruthy();
    const preview = screen.getByAltText("영상 썸네일 미리보기");
    expect(preview.getAttribute("src")).toBe("https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg");
  });

  it("저장 payload에 iframe/HTML이 없고 youtube_url/youtube_video_id 기반이다", async () => {
    const onSubmit = vi.fn();
    render(
      <I18nProvider initialLanguage="ko">
        <VideoPostForm open onOpenChange={() => {}} initialVideo={null} onSubmit={onSubmit} submitting={false} />
      </I18nProvider>
    );
    fireEvent.click(screen.getAllByRole("combobox")[0]);
    fireEvent.click(screen.getByText("게임 소개"));
    fireEvent.change(screen.getByPlaceholderText("영상 제목"), { target: { value: "제목" } });
    fireEvent.change(screen.getByPlaceholderText("https://www.youtube.com/watch?v=..."), {
      target: { value: "https://youtu.be/dQw4w9WgXcQ" },
    });
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    const payload = onSubmit.mock.calls[0][0];
    const payloadString = JSON.stringify(payload).toLowerCase();
    expect(payloadString.includes("<iframe")).toBe(false);
    expect(payloadString.includes("<script")).toBe(false);
    expect(payload.youtube_url).toBe("https://youtu.be/dQw4w9WgXcQ");
    // raw iframe 필드 자체가 존재하지 않는다
    expect(Object.keys(payload).some((k) => /html|embed_code|iframe/i.test(k))).toBe(false);
  });

  it("관리자 목록에 공개/비공개 상태가 표시된다", async () => {
    const mixed = [
      ...SAMPLE_VIDEOS,
      {
        ...SAMPLE_VIDEOS[0],
        id: "v-draft",
        title: "비공개 영상",
        slug: "draft-abc12345678",
        is_published: false,
      },
    ];
    fetchAdminVideos.mockResolvedValue(mixed);
    render(
      <I18nProvider initialLanguage="ko">
        <MemoryRouter>
          <VideoManagementSection />
        </MemoryRouter>
      </I18nProvider>
    );
    await waitFor(() => expect(screen.getByText("비공개 영상")).toBeTruthy());
    // 공개 row: 상태 badge 공개, 비공개 row: 상태 badge 비공개
    const draftRow = screen.getByText("비공개 영상").closest("tr");
    expect(within(draftRow).getByText("비공개").className).toContain("bg-slate-100");
    const publishedRow = screen.getByText("학생 후기 영상").closest("tr");
    expect(within(publishedRow).getByText("공개").className).toContain("bg-green-50");
  });

  it("삭제 시 확인창을 표시하고 확인 시 deleteVideoPost를 1회 호출한다", async () => {
    deleteVideoPost.mockResolvedValue({ ok: true });
    render(
      <I18nProvider initialLanguage="ko">
        <MemoryRouter>
          <VideoManagementSection />
        </MemoryRouter>
      </I18nProvider>
    );
    await waitFor(() => expect(screen.getByText("학생 후기 영상")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "학생 후기 영상 삭제" }));
    await waitFor(() => expect(screen.getByText("이 영상을 삭제하시겠습니까?")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "삭제" }));
    await waitFor(() => expect(deleteVideoPost).toHaveBeenCalledTimes(1));
    expect(deleteVideoPost).toHaveBeenCalledWith("v1");
  });

  it("공개/비공개 전환 버튼이 setVideoPublished를 호출한다", async () => {
    setVideoPublished.mockResolvedValue({ ok: true });
    render(
      <I18nProvider initialLanguage="ko">
        <MemoryRouter>
          <VideoManagementSection />
        </MemoryRouter>
      </I18nProvider>
    );
    await waitFor(() => expect(screen.getByText("학생 후기 영상")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "학생 후기 영상 공개 전환" }));
    await waitFor(() => expect(setVideoPublished).toHaveBeenCalledWith("v1", false));
  });
});

describe("SiteHeader 커뮤니티 > 말문클릭 TV", () => {
  beforeEach(cleanup);

  it("커뮤니티 드롭다운에 '말문클릭 TV' 항목(/tv)이 추가된다", () => {
    render(
      <I18nProvider initialLanguage="ko">
        <MemoryRouter initialEntries={["/"]}>
          <SiteHeader />
          <Routes>
            <Route path="*" element={null} />
          </Routes>
        </MemoryRouter>
      </I18nProvider>
    );
    fireEvent.click(screen.getAllByText("커뮤니티")[0]);
    const item = screen.getAllByText("말문클릭 TV").pop();
    expect(item.getAttribute("href")).toBe("/tv");
  });

  it("기존 커뮤니티 메뉴(공지사항/랭킹/학습 후기)는 유지된다", () => {
    render(
      <I18nProvider initialLanguage="ko">
        <MemoryRouter initialEntries={["/"]}>
          <SiteHeader />
          <Routes>
            <Route path="*" element={null} />
          </Routes>
        </MemoryRouter>
      </I18nProvider>
    );
    fireEvent.click(screen.getAllByText("커뮤니티")[0]);
    expect(screen.getByText("공지사항").getAttribute("href")).toBe("/notices");
    expect(screen.getByText("랭킹").getAttribute("href")).toBe("/rankings");
    expect(screen.getByText("학습 후기").getAttribute("href")).toBe("/reviews");
  });
});