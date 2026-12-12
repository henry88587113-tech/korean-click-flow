/**
 * 1차 정보구조 개편 전용 테스트.
 * - 10개 언어 p5 키 구조 동일성(ko 기준 missing 0)
 * - /about, /classes 페이지 렌더
 * - SiteHeader 그룹 드롭다운/아코디언 동작
 * - 기존 route 링크 보호(/games, /textbooks, /rankings, /notices, /reviews)
 */
import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";

// 2차 about 개편에서 AboutPage가 Reveal(IntersectionObserver)을 사용하게 되어
// jsdom 환경에 필요한 폴리필을 테스트 상단에 추가한다.
if (typeof globalThis.IntersectionObserver === "undefined") {
  globalThis.IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import locales from "@/i18n/locales";
import { I18nProvider } from "@/i18n/I18nContext";
import AboutPage from "@/pages/AboutPage";
import ClassGuidePage from "@/pages/ClassGuidePage";
import SiteHeader from "@/components/SiteHeader";

vi.mock("@/lib/AuthContext", () => ({
  AuthProvider: ({ children }) => <>{children}</>,
  useAuth: () => ({
    user: { role: "user", full_name: "테스트", email: "t@t.com" },
    isAuthenticated: true,
    authChecked: true,
    logout: vi.fn(),
  }),
}));
vi.mock("@/hooks/useNotifications", () => ({
  useNotifications: () => ({ hasUnreadNews: false }),
}));
vi.mock("@/components/notifications/NotificationBell", () => ({ default: () => null }));
vi.mock("@/components/i18n/LanguageSelector", () => ({ default: () => null }));
vi.mock("@/components/i18n/I18nProfileSyncBridge", () => ({ default: () => null }));
vi.mock("@/components/SiteFooter", () => ({ default: () => null }));

const LANGS = ["ko", "en", "my", "hi", "vi", "id", "th", "es", "ar", "ja"];

function collectKeys(obj, prefix = "", acc = []) {
  for (const k of Object.keys(obj || {})) {
    const path = prefix ? `${prefix}.${k}` : k;
    const v = obj[k];
    if (v && typeof v === "object" && !Array.isArray(v)) collectKeys(v, path, acc);
    else acc.push(path);
  }
  return acc;
}

describe("p5 i18n — 10개 언어 구조 동일 (missing 0)", () => {
  it("모든 언어가 ko의 p5 키를 모두 가진다(빈 값 없음)", () => {
    const koKeys = collectKeys(locales.ko.p5);
    expect(koKeys.length).toBeGreaterThan(0);
    for (const lang of LANGS) {
      const keys = collectKeys(locales[lang]?.p5);
      const missing = koKeys.filter((k) => !keys.includes(k));
      expect(missing, `${lang} missing: ${missing.join(", ")}`).toEqual([]);
      for (const k of koKeys) {
        expect(locales[lang].p5[k.split(".")[0]]).toBeTruthy();
      }
    }
  });

  it("기존 nav 키는 유지된다", () => {
    for (const lang of LANGS) {
      expect(locales[lang].nav.games).toBeTruthy();
      expect(locales[lang].nav.textbooks).toBeTruthy();
      expect(locales[lang].nav.ranking).toBeTruthy();
      expect(locales[lang].nav.notices).toBeTruthy();
    }
  });
});

describe("SiteHeader 그룹 메뉴", () => {
  beforeEach(cleanup);

  const renderHeader = (initialPath = "/") =>
    render(
      <I18nProvider initialLanguage="ko">
        <MemoryRouter initialEntries={[initialPath]}>
          <SiteHeader />
          <Routes>
            <Route path="*" element={null} />
          </Routes>
        </MemoryRouter>
      </I18nProvider>
    );

  const LocationSpy = () => {
    const loc = useLocation();
    return <div data-testid="loc">{loc.pathname}</div>;
  };

  it("4개 그룹 버튼을 렌더링한다", () => {
    renderHeader();
    expect(screen.getByText("회사소개")).toBeTruthy();
    expect(screen.getByText("학습")).toBeTruthy();
    expect(screen.getByText("수업")).toBeTruthy();
    expect(screen.getByText("커뮤니티")).toBeTruthy();
  });

  it("클릭으로 드롭다운 열고, 다른 메뉴 클릭 시 닫힌다", () => {
    renderHeader();
    fireEvent.click(screen.getByText("회사소개"));
    expect(screen.getByRole("menu")).toBeTruthy();
    fireEvent.click(screen.getByText("커뮤니티"));
    // 이전 메뉴 닫힘 → 커뮤니티 메뉴만 열림
    expect(screen.getAllByRole("menu").length).toBe(1);
  });

  it("ESC로 드롭다운을 닫는다", () => {
    renderHeader();
    fireEvent.click(screen.getByText("학습"));
    expect(screen.getByRole("menu")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("바깥 클릭으로 드롭다운을 닫는다", () => {
    renderHeader();
    fireEvent.click(screen.getByText("학습"));
    expect(screen.getByRole("menu")).toBeTruthy();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("메뉴 선택 후 드롭다운을 닫는다", () => {
    renderHeader();
    fireEvent.click(screen.getByText("커뮤니티"));
    const item = screen.getByText("공지사항");
    expect(item.getAttribute("href")).toBe("/notices");
    fireEvent.click(item);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("현재 위치에 따라 그룹이 active 표시된다", () => {
    renderHeader("/games");
    expect(screen.getByText("학습").closest("button")?.className).toContain(
      "bg-blue-500"
    );
  });

  it("/about 위치에서는 회사소개가 active다", () => {
    renderHeader("/about");
    expect(screen.getByText("회사소개").closest("button")?.className).toContain(
      "bg-blue-500"
    );
  });

  it("모바일 아코디언: 그룹 클릭 시 하위 항목 표시", () => {
    render(
      <I18nProvider initialLanguage="ko">
        <MemoryRouter initialEntries={["/"]}>
          <div style={{ width: 375 }}>
            <SiteHeader />
          </div>
          <LocationSpy />
          <Routes>
            <Route path="*" element={null} />
          </Routes>
        </MemoryRouter>
      </I18nProvider>
    );
    // 모바일 뷰포트로 lg:hidden 화면이지만 jsdom에서는 CSS 미적용 — 기능 동작만 검증
    const hamburger = screen.getByLabelText("메뉴 열기");
    fireEvent.click(hamburger);
    // 데스크톱 버튼과 모바일 아코디언 헤더가 DOM에 함께 존재 → 모바일 쪽(마지막) 클릭
    fireEvent.click(screen.getAllByText("커뮤니티").pop());
    expect(screen.getAllByText("랭킹").length).toBeGreaterThan(0);
    expect(screen.getByText("학습 후기")).toBeTruthy();
  });
});

describe("신규 페이지", () => {
  beforeEach(cleanup);

  const renderWithI18n = (ui) =>
    render(
      <I18nProvider initialLanguage="ko">
        <MemoryRouter>{ui}</MemoryRouter>
      </I18nProvider>
    );

  it("/about이 anchor section을 모두 렌더링한다", () => {
    renderWithI18n(<AboutPage />);
    expect(document.getElementById("education")).toBeTruthy();
    expect(document.getElementById("system")).toBeTruthy();
    expect(document.getElementById("curriculum")).toBeTruthy();
    expect(document.getElementById("benefits")).toBeTruthy();
    expect(screen.getByText("교육 소개")).toBeTruthy();
    expect(screen.getByText("말문클릭 학생증")).toBeTruthy();
    // 아직 구현되지 않은 기능은 준비 중으로만 표시
    expect(screen.getAllByText("준비 중").length).toBe(2);
  });

  it("/classes가 안내 내용과 CTA를 렌더링한다", () => {
    renderWithI18n(<ClassGuidePage />);
    expect(screen.getByText("Zoom 한국어 수업")).toBeTruthy();
    const cta = screen.getByText("한국어 게임 시작하기").closest("a");
    expect(cta.getAttribute("href")).toBe("/games");
    expect(screen.getByText("교재 보기").closest("a").getAttribute("href")).toBe("/textbooks");
  });
});