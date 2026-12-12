/**
 * 2차 회사소개(/about) 개편 전용 테스트.
 * - AboutPage 정상 render + 14개 섹션 순서
 * - 기존 anchor 유지: #education / #system / #curriculum / #benefits
 * - Hero CTA 3개 route(교재/게임/수업)
 * - published 교재 preview: 최대 6개, external_embed_url 미노출, 조회수 증가 없음
 *   (getTextbookCatalog 1회 호출뿐 — Reader/조회수 Backend 호출 없음)
 * - 게임 preview: 기존 gameCatalog metadata만 사용, 게임 route 변경 없음
 * - MyLearning API 새 호출 없음 (base44 entities/functions 미호출)
 * - 후기: 기존 공개 데이터 + privacy(이름·사진 없음), CTA /reviews
 * - 가짜 정보 없음: 장학금은 "운영 예정" badge, 학생증은 sample 대신 icon UI
 * - 10개 언어 p5.about 신규 키 구조 동일성(missing 0)
 */
import React from "react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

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
import AboutPage from "@/pages/AboutPage";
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
  base44: { analytics: { track: vi.fn() }, entities: {}, functions: { invoke: vi.fn() } },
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
  { id: "tb2", slug: "korean-a1-2", title: "한국어 A1-2", subtitle: "", level: "beginner", level_label: "A1-2", cover_image_url: "" },
  { id: "tb3", slug: "korean-a1-3", title: "한국어 A1-3", level: "elementary", cover_image_url: "https://media.base44.com/y.png" },
  { id: "tb4", slug: "korean-a1-4", title: "한국어 A1-4", level: "intermediate", cover_image_url: "" },
  { id: "tb5", slug: "korean-a1-5", title: "한국어 A1-5", level: "advanced", cover_image_url: "" },
  { id: "tb6", slug: "korean-appendix", title: "기초 부록", level: "beginner", cover_image_url: "" },
  { id: "tb7", slug: "korean-extra", title: "일곱 번째 교재", level: "beginner", external_embed_url: "https://heyzine.com/flip-book-secret" },
];

function renderAbout() {
  return render(
    <MemoryRouter>
      <I18nProvider initialLanguage="ko">
        <AboutPage />
      </I18nProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  fetchTextbookCatalog.mockResolvedValue({ ok: true, items: CATALOG_ITEMS, total: CATALOG_ITEMS.length });
  // 숫자로 보는 말문클릭 — 후기 수가 /reviews와 동일한 merged dataset을 조회한다(READ ONLY).
  base44.functions.invoke.mockImplementation(async (name) => {
    if (name === "getPublicReviews") return { data: { items: [], has_more: false } };
    throw new Error(`unexpected function invoke: ${name}`);
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("AboutPage render + anchor", () => {
  it("페이지가 정상 render된다", async () => {
    renderAbout();
    expect(screen.getByText("한국어를 배우는 것에서 끝나지 않습니다.")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("한국어 A1-1")).toBeTruthy());
  });

  it("기존 anchor id 4개가 그대로 존재한다", () => {
    const { container } = renderAbout();
    for (const id of ["education", "system", "curriculum", "benefits"]) {
      expect(container.querySelector(`#${id}`)).toBeTruthy();
    }
  });

  it("Hero CTA 3개가 기존 route로 연결된다", () => {
    const { container } = renderAbout();
    const hrefs = [...container.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("/textbooks");
    expect(hrefs).toContain("/games");
    expect(hrefs).toContain("/classes");
  });

  it("전체 섹션이 정의된 순서로 배치된다", () => {
    const { container } = renderAbout();
    const headings = [...container.querySelectorAll("h1, h2")].map((h) =>
      h.textContent.trim()
    );
    expect(headings).toEqual([
      "한국어를 배우는 것에서 끝나지 않습니다.", // hero h1
      "왜 말문클릭을 만들었나요?", // 소개(#education)
      "숫자로 보는 말문클릭",
      "학습 시스템", // #system
      "말문클릭이 직접 만든 디지털 교재",
      "배운 한국어를 게임으로 반복합니다",
      "공부한 기록이 남습니다",
      "내 수준에 맞게 단계별로 공부합니다", // #curriculum
      "말문클릭으로 공부한 학생들의 이야기",
      "꾸준한 학습을 인정하는 말문클릭 학생증",
      "공부한 한국어로 대회에 도전하세요",
      "말문클릭 혜택", // #benefits
      "말문클릭을 만드는 사람들",
      "더 넓은 세상과 만나는 첫걸음, 말문클릭!", // final CTA
    ]);
  });
});

describe("교재 preview (증거)", () => {
  it("published 교재를 최대 6개까지 표시한다", async () => {
    renderAbout();
    await waitFor(() => expect(screen.getAllByText("기초 부록").length).toBeGreaterThan(0));
    expect(screen.queryByText("일곱 번째 교재")).toBeNull(); // 7번째는 잘림
  });

  it("external_embed_url을 노출하지 않는다", async () => {
    const { container } = renderAbout();
    await waitFor(() => expect(screen.getByText("한국어 A1-1")).toBeTruthy());
    expect(container.innerHTML).not.toContain("heyzine.com");
    expect(container.innerHTML).not.toContain("flip-book-secret");
  });

  it("조회수를 증가시키지 않는다 — catalog 호출뿐, Reader/열람 호출 없음", async () => {
    renderAbout();
    // 증거 통계 + 교재 preview 컴포넌트가 각각 기존 catalog 1회씩 호출한다(READ ONLY).
    await waitFor(() => expect(fetchTextbookCatalog).toHaveBeenCalled());
    expect(fetchTextbookCatalog).toHaveBeenCalledTimes(2);
    // Backend 호출은 READ ONLY인 공개 후기 목록 조회뿐이다 (Reader/열람/조회수 증가 없음).
    const invoked = base44.functions.invoke.mock.calls.map((c) => c[0]);
    expect(invoked.filter((n) => n !== "getPublicReviews")).toEqual([]);
  });

  it("catalog 실패 시에도 페이지 전체가 crash하지 않는다", async () => {
    fetchTextbookCatalog.mockRejectedValue(new Error("network"));
    renderAbout();
    expect(screen.getByText("한국어를 배우는 것에서 끝나지 않습니다.")).toBeTruthy();
  });
});

describe("게임 preview (증거)", () => {
  it("기존 gameCatalog metadata 6개를 표시한다", () => {
    renderAbout();
    expect(screen.getByText("타이핑 게임")).toBeTruthy();
    expect(screen.getByText("빈칸 채우기")).toBeTruthy();
    expect(screen.getByText("듣기 게임")).toBeTruthy();
    expect(screen.getByText("이미지 단어 찾기")).toBeTruthy();
    expect(screen.getByText("문장 나열")).toBeTruthy();
    expect(screen.getByText("티키타카")).toBeTruthy();
  });

  it("게임 route를 새로 만들지 않는다 — 게임 카드에는 링크가 없고 CTA는 /games뿐", () => {
    const { container } = renderAbout();
    const gameLinks = [...container.querySelectorAll("a[href^='/games/']")].map((a) =>
      a.getAttribute("href")
    );
    // 기존 route(/games/typing 등)로의 새 진입 링크를 만들지 않는다.
    expect(gameLinks.filter((h) => h !== "/games")).toEqual([]);
  });
});

describe("학습관리 / 후기 / 가짜 정보 방지", () => {
  it("학습관리 mockup에 예시 표기가 있고 CTA는 /my-learning이다", () => {
    const { container } = renderAbout();
    expect(container.textContent).toContain("학습관리 화면 예시");
    const hrefs = [...container.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("/my-learning");
  });

  it("MyLearning API를 새로 호출하지 않는다", () => {
    const { container } = renderAbout();
    expect(container).toBeTruthy();
    const invoked = base44.functions.invoke.mock.calls.map((c) => c[0]);
    expect(invoked.filter((n) => n !== "getPublicReviews")).toEqual([]);
  });

  it("후기 수는 /reviews와 동일한 merged total(설문+DB)을 표시한다", async () => {
    base44.functions.invoke.mockImplementation(async (name) => {
      if (name === "getPublicReviews") {
        return { data: { items: [{ id: "db1" }, { id: "db2" }], has_more: false } };
      }
      throw new Error(`unexpected function invoke: ${name}`);
    });
    renderAbout();
    const label = await waitFor(() => screen.getByText("학생 후기"));
    const card = label.closest("div.rounded-3xl");
    expect(card).toBeTruthy();
    expect(card.textContent).toContain("14");
  });

  it("BattleLingo 섹션의 /rankings 버튼 문구는 '랭킹 보기'다", () => {
    const { container } = renderAbout();
    const battleLink = [...container.querySelectorAll("a[href='/rankings']")];
    expect(battleLink.length).toBeGreaterThan(0);
    for (const a of battleLink) {
      const label = a.textContent.replace(/\s+/g, " ").trim();
      expect(label).toContain("랭킹 보기");
      expect(label).not.toContain("BattleLingo 알아보기");
    }
  });

  it("후기는 공개 데이터만 사용하고 이름·개인정보를 노출하지 않는다", () => {
    const { container } = renderAbout();
    expect(container.textContent).toContain("게임들이 정말 재미있고 한국어 공부에도 많은 도움이 돼요.");
    expect(container.textContent).not.toContain("NAME");
    const hrefs = [...container.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("/reviews");
  });

  it("장학금은 '운영 예정' badge만 표시하고 금액·선발인원·조건을 만들지 않는다", () => {
    const { container } = renderAbout();
    expect(container.textContent).toContain("운영 예정");
    // 가짜 금액 표기(예: 50만원) 없음
    expect(container.textContent).not.toMatch(/\d+\s*만?\s*원/);
  });

  it("학생증 섹션은 sample 없이 설명 UI만 제공한다", () => {
    const { container } = renderAbout();
    expect(container.textContent).toContain("꾸준한 학습을 인정하는 말문클릭 학생증");
  });

  it("운영기관 정보는 Footer와 동일한 사업자 정보만 표시한다", () => {
    const { container } = renderAbout();
    expect(container.textContent).toContain("사업자등록번호 537-19-02521");
  });
});

describe("i18n — p5.about 신규 키 10개 언어 missing 0", () => {
  const REQUIRED = [
    "heroMain",
    "heroLines",
    "heroDesc",
    "heroCtaTextbooks",
    "heroCtaGames",
    "heroCtaClasses",
    "introTitle",
    "introBody1",
    "introBody2",
    "val1Name",
    "val4Desc",
    "statsTitle",
    "statTextbooksLabel",
    "statGamesLabel",
    "statReviewsLabel",
    "statLanguagesLabel",
    "sysStep1Desc",
    "sysStep6Desc",
    "textbooksTitle",
    "textbooksCta",
    "gamesTitle",
    "gamesCta",
    "recordsTitle",
    "recordsNote",
    "curTitle",
    "curGoalIntro",
    "curWayAdvanced",
    "reviewsTitle",
    "scTitle",
    "scDesc",
    "battleTitle",
    "battleDesc",
    "ben5Status",
    "teamTitle",
    "orgTitle",
  ];

  it("10개 언어 모두 신규 about 키가 존재하고 비어있지 않다", () => {
    for (const lang of LANGS) {
      const about = locales[lang].p5.about;
      for (const key of REQUIRED) {
        expect(about[key], `${lang}.${key}`).toBeTruthy();
      }
    }
  });

  it("10개 언어의 p5.about 키 구조가 동일하다(missing 0)", () => {
    const base = collectKeys(locales.ko.p5.about).sort();
    for (const lang of LANGS) {
      const keys = collectKeys(locales[lang].p5.about).sort();
      expect(keys).toEqual(base);
    }
  });
});