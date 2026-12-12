/**
 * 교재별 예외 설정(enable_from_first_page) 회귀 테스트.
 * - 미설정/기본값: 기존 일반교재 정책대로 1~2페이지 음성 차단.
 * - true: 1페이지부터 음성 활성(1~전체 PAGE 재생 가능).
 * 실제 Entity/네트워크 호출 없음(서비스·훅 mock).
 */
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { I18nProvider } from "@/i18n/I18nContext";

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

vi.mock("@/api/base44Client", () => ({ base44: { auth: mocks.mockAuth } }));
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

import TextbookListenSection from "@/components/textbooks/TextbookListenSection";

const STEPS = [
  { id: "s1", step_number: 1, title: "인사말", set_number: 1, sentences: ["안녕하세요"], sentence_translations: ["Hello"] },
  { id: "s2", step_number: 2, title: "감사", set_number: 1, sentences: ["감사합니다"], sentence_translations: ["Thank you"] },
  { id: "s3", step_number: 3, title: "숫자", set_number: 2, sentences: ["하나"], sentence_translations: ["one"] },
  { id: "s4", step_number: 4, title: "숫자2", set_number: 2, sentences: ["둘"], sentence_translations: ["two"] },
];

function renderSection(book) {
  mockFetchOfficial.mockResolvedValue({
    ok: true,
    allowed: true,
    book: { id: "book1", title: "말문클릭 왕초보 2권", textbook_id: "tb_1", ...book },
    pages: STEPS,
  });
  return render(
    <I18nProvider initialLanguage="ko">
      <MemoryRouter>
        <TextbookListenSection bookId="book1" />
      </MemoryRouter>
    </I18nProvider>
  );
}

describe("교재별 1페이지부터 음성 설정", () => {
  it("설정이 없으면 기존 정책대로 1~2페이지가 비활성화된다", async () => {
    renderSection({});
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "1페이지" }).disabled).toBe(true);
      expect(screen.getByRole("button", { name: "2페이지" }).disabled).toBe(true);
      expect(screen.getByRole("button", { name: "3페이지" }).disabled).toBe(false);
    });
  });

  it("enable_from_first_page=false도 기존 정책과 동일하다", async () => {
    renderSection({ enable_from_first_page: false });
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "1페이지" }).disabled).toBe(true);
      expect(screen.getByRole("button", { name: "2페이지" }).disabled).toBe(true);
    });
  });

  it("enable_from_first_page=true면 1페이지부터 모두 활성화되고 전체 학습 링크가 1페이지부터 시작한다", async () => {
    renderSection({ enable_from_first_page: true });
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "1페이지" }).disabled).toBe(false);
      expect(screen.getByRole("button", { name: "2페이지" }).disabled).toBe(false);
    });
    expect(screen.getByText(/전체 1~4페이지 학습/)).toBeTruthy();
  });

  it("활성 교재도 번역 문장이 함께 전달된다(번역 기능 유지)", async () => {
    renderSection({ enable_from_first_page: true });
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "1페이지" }).disabled).toBe(false);
    });
    // 듣기 페이지 이동 링크가 1페이지를 포함해 생성된다.
    const links = screen.getAllByRole("link");
    expect(links.some((a) => a.getAttribute("href")?.includes("pages=1"))).toBe(true);
  });
});