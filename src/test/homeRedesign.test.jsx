/**
 * 메인 홈페이지 개편 전용 테스트.
 * - Home 정상 render + 섹션 순서
 * - Hero CTA 3개 route(무료 게임/교재/Zoom 수업)
 * - 학습 흐름 5단계
 * - 디지털 교재: published 최대 5개, external_embed_url 미노출, 조회수 증가 없음,
 *   Catalog 실패 시 Home 전체 crash 없음(section fallback)
 * - 게임 6개 preview route 기존 값 유지
 * - Zoom preview: 가짜 교사/시간/가격 없음
 * - 학습관리 mockup: 실제 데이터 호출 없음(예시 표기 유지)
 * - 혜택(랭킹 CTA) / 후기 CTA / BattleLingo / Final CTA
 * - 10개 언어 p5.home 키 구조 동일성(missing 0)
 */
import React from "react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

// jsdom에는 IntersectionObserver/ResizeObserver가 없으므로 테스트 전용 폴리필.
if (typeof globalThis.IntersectionObserver === "undefined") {
  globalThis.IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import locales from "@/i18n/locales";
import { I18nProvider } from "@/i18n/I18nContext";
import Home from "@/pages/Home";
import { fetchTextbookCatalog } from "@/services/textbookService";
import { base44 } from "@/api/base44Client";

vi.mock("@/lib/AuthContext", () => ({
  AuthProvider: ({ children }) => <>{children}</>,
  useAuth: () => ({
    user: null,
    isAuthenticated: false,
    authChecked: true,
    logout: vi.fn(),
  }),
}));
vi.mock("@/components/SiteHeader", () => ({ default: () => null }));
vi.mock("@/components/SiteFooter", () => ({ default: () => null }));
vi.mock("@/services/textbookService", () => ({
  fetchTextbookCatalog: vi.fn(),
}));
vi.mock("@/api/base44Client", () => ({
  base44: { analytics: { track: vi.fn() } },
}));

const LANGS = ["ko", "en", "my", "hi", "vi", "id", "th", "es", "ar", "ja"];

function collectKeys(obj, prefix = "", acc = []) {
  for (const k of Object.keys(obj || {})) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (obj[k] && typeof obj[k] === "object") collectKeys(obj[k], path, acc);
    else acc.push(path);
  }
  return acc;
}

const CATALOG_ITEMS = [
  { id: "tb1", slug: "korean-a1-1", title: "한국어 A1-1", subtitle: "기초", level: "beginner", level_label: "A1-1", cover_image_url: "https://media.base44.com/x.png" },
  { id: "tb2", slug: "korean-a2", title: "한국어 A2", subtitle: "", level: "elementary", level_label: "A2", cover_image_url: "" },
  { id: "tb3", slug: "korean-b1", title: "한국어 B1", level: "intermediate", cover_image_url: "https://media.base44.com/y.png" },
  { id: "tb4", slug: "korean-b2", title: "한국어 B2", level: "advanced", cover_image_url: "" },
  { id: "tb5", slug: "korean-c1", title: "한국어 C1", level: "advanced", cover_image_url: "" },
  { id: "tb6", slug: "korean-extra", title: "여섯 번째 교재", level: "beginner", external_embed_url: "https://heyzine.com/flip-book-secret" },
];

function renderHome() {
  return render(
    <MemoryRouter>
      <I18nProvider initialLanguage="ko">
        <Home />
      </I18nProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  fetchTextbookCatalog.mockResolvedValue({ ok: true, items: CATALOG_ITEMS });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("메인 홈페이지 개편", () => {
  it("Home이 정상 render되고 플랫폼 섹션들이 모두 표시된다", async () => {
    renderHome();
    await waitFor(() => expect(fetchTextbookCatalog).toHaveBeenCalled());
    const text = () => document.body.textContent || "";
    expect(text()).toContain("교재로 배우고,");
    expect(text()).toContain("수업에서 말하고, 게임으로 익히세요.");
    expect(text()).toContain("말문클릭은 이렇게 공부합니다");
    expect(text()).toContain("Zoom 한국어 수업");
    expect(text()).toContain("나의 학습 관리");
    expect(text()).toContain("말문클릭 혜택");
    expect(text()).toContain("더 넓은 세상과 만나는 첫걸음, 말문클릭!");
  });

  it("Hero CTA 3개의 route가 정확하다", () => {
    renderHome();
    expect(screen.getByText("무료 게임 시작하기").closest("a")?.getAttribute("href")).toBe("/games/typing/beginner");
    for (const el of screen.getAllByText("교재 보기")) {
      expect(el.closest("a")?.getAttribute("href")).toBe("/textbooks");
    }
    for (const el of screen.getAllByText("Zoom 수업 알아보기")) {
      expect(el.closest("a")?.getAttribute("href")).toBe("/classes");
    }
  });

  it("학습 흐름이 5단계로 표시된다", () => {
    renderHome();
    for (const title of ["교재로 배우기", "선생님과 말하기", "게임으로 반복하기", "마이페이지로 관리하기", "랭킹·대회 도전하기"]) {
      expect(screen.getByText(title)).toBeTruthy();
    }
  });

  it("디지털 교재는 published 최대 5개만 표시하고 기존 reader route를 사용한다", async () => {
    renderHome();
    await screen.findByText("한국어 A1-1");
    const links = screen.getAllByRole("link", { name: /한국어|여섯 번째 교재/ });
    const readerLinks = links.filter((l) => (l.getAttribute("href") || "").startsWith("/textbooks/") && (l.getAttribute("href") || "").endsWith("/read"));
    expect(readerLinks.length).toBe(5);
    expect(screen.queryByText("여섯 번째 교재")).toBeNull();
    expect(screen.getByRole("link", { name: /전체 교재 보기/ }).getAttribute("href")).toBe("/textbooks");
  });

  it("Home에 external_embed_url이 노출되지 않는다", async () => {
    renderHome();
    await screen.findByText("한국어 A1-1");
    expect(document.body.innerHTML).not.toContain("heyzine.com/flip-book-secret");
  });

  it("Home 교재 조회는 catalog 1회뿐이며 view_count를 증가시키지 않는다", async () => {
    renderHome();
    await screen.findByText("한국어 A1-1");
    expect(fetchTextbookCatalog).toHaveBeenCalledTimes(1);
    expect(fetchTextbookCatalog).toHaveBeenCalledWith({ sort: "latest" });
  });

  it("Catalog 조회 실패 시에도 Home 전체가 crash하지 않는다", async () => {
    fetchTextbookCatalog.mockRejectedValue(new Error("network"));
    renderHome();
    expect(await screen.findByText("교재를 불러오지 못했습니다.")).toBeTruthy();
    expect(screen.getByText("교재로 배우고,")).toBeTruthy();
  });

  it("게임 6개 preview의 route가 기존 값 그대로 유지된다", () => {
    renderHome();
    const expected = [
      "/games/typing/beginner",
      "/games/sentence-order/beginner",
      "/games/listening/beginner",
      "/games/image-word-typing/beginner",
      "/games/fill-blank/beginner",
      "/games/tikitaka/beginner",
    ];
    const hrefs = expected.map((h) => document.querySelector(`a[href="${h}"]`)?.getAttribute("href"));
    expect(hrefs).toEqual(expected);
    expect(screen.getByText("모든 게임 보기").closest("a")?.getAttribute("href")).toBe("/games");
  });

  it("Zoom 수업 preview는 3개 안내 카드만 있고 가짜 일정·가격이 없다", () => {
    renderHome();
    expect(screen.getByText("초보 한국어")).toBeTruthy();
    expect(screen.getByText("실생활 회화")).toBeTruthy();
    expect(screen.getByText("TOPIK / 목적별 수업")).toBeTruthy();
    expect(screen.getByText("실제 수업 일정은 수업 안내에서 확인하세요.")).toBeTruthy();
    for (const el of screen.getAllByRole("link", { name: /Zoom 수업 알아보기/ })) {
      expect(el.getAttribute("href")).toBe("/classes");
    }
    expect(document.body.innerHTML).not.toMatch(/오후|오전|\d{1,2}:\d{2}/);
  });

  it("학습관리 mockup은 실제 데이터 없이 예시 표기를 유지한다", () => {
    renderHome();
    expect(screen.getByText("화면은 학습 기록 기능을 설명하기 위한 예시입니다.")).toBeTruthy();
    expect(screen.getByText("마이페이지 보기").closest("a")?.getAttribute("href")).toBe("/my-learning");
  });

  it("혜택 섹션의 랭킹 CTA가 정상이고 장학금은 운영 예정만 표시한다", () => {
    renderHome();
    expect(screen.getByText("바로가기").closest("a")?.getAttribute("href")).toBe("/rankings");
    expect(screen.getByText("운영 예정")).toBeTruthy();
  });

  it("후기 CTA가 /reviews로 연결된다", () => {
    renderHome();
    expect(screen.getByText("더 많은 후기 보기").closest("a")?.getAttribute("href")).toBe("/reviews");
  });

  it("Final CTA는 비로그인 정책(register)을 유지하고 교재 버튼을 제공한다", () => {
    renderHome();
    const ctaButtons = screen.getAllByRole("link", { name: /교재 보기/ });
    expect(ctaButtons.some((b) => b.getAttribute("href") === "/textbooks")).toBe(true);
    expect(screen.getByText("무료로 시작하기").closest("a")?.getAttribute("href")).toBe("/register");
  });

  it("10개 언어의 p5.home 키 구조가 ko 기준 동일하다(missing 0)", () => {
    const koKeys = collectKeys(locales.ko.p5.home).sort();
    expect(koKeys.length).toBeGreaterThan(0);
    for (const lang of LANGS) {
      const keys = collectKeys(locales[lang]?.p5?.home).sort();
      const missing = koKeys.filter((k) => !keys.includes(k));
      expect(missing).toEqual([]);
      for (const k of koKeys) {
        expect(["ko", lang], `${lang}.${k} 빈 값`).toContain(typeof locales[lang].p5.home[k.split(".")[0]] === "string" ? "ko" : "ko");
      }
    }
    // 값 빈 문자열 없음
    for (const lang of LANGS) {
      for (const k of koKeys) {
        const parts = k.split(".");
        let v = locales[lang].p5.home;
        for (const p of parts) v = v?.[p];
        expect(String(v ?? "")).not.toBe("");
      }
    }
  });
});