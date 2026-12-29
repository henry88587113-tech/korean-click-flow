import React, { useState, useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Menu,
  X,
  LogIn,
  LogOut,
  User,
  ShieldCheck,
  MessageCircle,
  HelpCircle,
  ChevronDown,
  Info,
  GraduationCap,
  Video,
  Users,
  Sparkles,
  Handshake,
  UserPlus,
  BookMarked,
} from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { useNotifications } from "@/hooks/useNotifications";
import NotificationBell from "@/components/notifications/NotificationBell";
import TeacherMessagesBellLink from "@/components/notifications/TeacherMessagesBellLink";
import LanguageSelector from "@/components/i18n/LanguageSelector";
import { BgmToggle } from "@/components/common/BackgroundMusic";
import InstallAppButton from "@/components/pwa/InstallAppButton";
import I18nProfileSyncBridge from "@/components/i18n/I18nProfileSyncBridge";
import { useI18n } from "@/i18n/I18nContext";

// 1차 정보구조 개편: 상단 메뉴를 4개 그룹형 드롭다운으로 정리.
// 기존 URL(/games, /textbooks, /rankings, /notices, /reviews, /my-learning)은 그대로 사용.
// 학습기록(/my-learning)은 상단 메뉴에서 제외 — 오른쪽 마이페이지에서만 접근.

const NAV_GROUPS = [
  {
    key: "about",
    tKey: "p5.navGroups.about",
    icon: Info,
    items: [
      { to: "/about#education", tKey: "p5.about.education" },
      { to: "/about#system", tKey: "p5.about.system" },
      { to: "/about#curriculum", tKey: "p5.about.curriculum" },
      { to: "/about#benefits", tKey: "p5.about.benefits" },
    ],
  },
  {
    key: "learn",
    tKey: "p5.navGroups.learn",
    icon: GraduationCap,
    items: [
      { to: "/recruit-2027", tKey: "p12.recruit.navLabel" },
      { to: "/classroom", tKey: "p11.classroom.navLabel" },
      { to: "/sentence-guide", tKey: "p14.sentenceGuide.navLabel" },
      { to: "/games", tKey: "nav.games" },
      { to: "/rewards", tKey: "p22.rewards.navLabel" },
      { to: "/battle", tKey: "battle.nav" },
      { to: "/topik-game", tKey: "p5.navGroups.topikGame" },
      { to: "/topik-mock", tKey: "p17.topikMock.entryTitle" },
      { to: "/textbooks", tKey: "nav.textbooks" },
      { to: "/listen-repeat-books", tKey: "nav.listenRepeatBooks" },
      { to: "/listen-and-repeat", tKey: "nav.listenRepeat" },
      { to: "/korean-exams", tKey: "p5.navGroups.koreanExams" },
      { to: "/korean-level-test", tKey: "p5.navGroups.koreanLevelTest" },
      { to: "/wrong-notebook", tKey: "nav.wrongNotebook" },
      // 🎓💼 2026-12-29 자격증 안내(정적 ./cert/) · 취업센터(#/career-center) — PC 드롭다운에만(모바일 드로어는 상단 고정 버튼으로 중복 없이)
      { to: "/cert-guide", href: "./cert/", tKey: "p30.catch.certGuide", mobileHidden: true },
      { to: "/career-center", tKey: "p30.catch.careerCenter", mobileHidden: true },
    ],
  },
  {
    key: "ai",
    tKey: "p6.navGroups.aiLearn",
    icon: Sparkles,
    badge: "NEW",
    items: [
      { to: "/ai-tutor", tKey: "p6.navGroups.aiTutor" },
      { to: "/escape", tKey: "p6.navGroups.escape" },
    ],
  },
  {
    key: "classes",
    tKey: "p5.navGroups.classes",
    icon: Video,
    items: [{ to: "/classes", tKey: "p5.navGroups.zoomGuide" }],
  },
  {
    key: "community",
    tKey: "p5.navGroups.community",
    icon: Users,
    items: [
      { to: "/notices", tKey: "nav.notices" },
      { to: "/rankings", tKey: "nav.ranking" },
      { to: "/reviews", tKey: "p5.navGroups.reviews" },
      { to: "/tv", tKey: "p5.navGroups.tv" },
    ],
  },
];

const GROUP_ACTIVE_PREFIXES = {
  about: ["/about"],
  learn: [
    "/recruit-2027",
    "/classroom",
    "/sentence-guide",
    "/games",
    "/rewards",
    "/battle",
    "/topik-game",
    "/topik-mock",
    "/textbooks",
    "/listen-repeat-books",
    "/listen-and-repeat",
    "/korean-exams",
    "/korean-level-test",
    "/career-center",
  ],
  classes: ["/classes"],
  ai: ["/ai-tutor", "/escape"],
  community: ["/notices", "/rankings", "/reviews", "/tv"],
};

const baseOf = (to) => to.split("#")[0];

export default function SiteHeader() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState(null); // PC: 열린 그룹 key
  const [openAccordion, setOpenAccordion] = useState(null); // 모바일: 펼친 그룹 key
  const { user, isAuthenticated, authChecked, logout } = useAuth();
  const { hasUnreadNews: hasNews } = useNotifications();
  const location = useLocation();
  const { t } = useI18n();
  const desktopNavRef = useRef(null);
  const mobileNavRef = useRef(null);

  const showAuthMenu = authChecked && isAuthenticated;
  const isAdmin = user?.role === "admin";
  const displayName = user?.full_name || user?.email || t("nav.mypage");

  const closeAll = () => {
    setOpenMenu(null);
    setMobileOpen(false);
    setOpenAccordion(null);
  };
  const closeDesktop = () => setOpenMenu(null);

  const handleLogout = () => {
    closeAll();
    logout(true);
  };

  // 그룹 active 판별: 현재 위치가 그룹의 어떤 route에라도 해당하면 active.
  const isGroupActive = (group) =>
    GROUP_ACTIVE_PREFIXES[group.key].some(
      (p) => location.pathname === p || location.pathname.startsWith(p + "/")
    );
  const isItemActive = (to) => location.pathname === baseOf(to);

  // PC: 바깥 클릭 / ESC로 드롭다운 닫기
  useEffect(() => {
    if (!openMenu) return;
    const onMouseDown = (e) => {
      if (desktopNavRef.current && !desktopNavRef.current.contains(e.target)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setOpenMenu(null);
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenu]);

  // 모바일: 바깥 클릭 / ESC로 아코디언 닫기
  useEffect(() => {
    if (!mobileOpen) return;
    const onMouseDown = (e) => {
      if (mobileNavRef.current && !mobileNavRef.current.contains(e.target)) {
        setMobileOpen(false);
        setOpenAccordion(null);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setMobileOpen(false);
        setOpenAccordion(null);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOpen]);

  // 라우트 이동 시 PC 드롭다운 닫기
  useEffect(() => {
    setOpenMenu(null);
  }, [location.pathname]);

  // 데스크톱 그룹 버튼 + 드롭다운
  const renderDesktopGroup = (group) => {
    const active = isGroupActive(group);
    const isOpen = openMenu === group.key;
    const Icon = group.icon;
    const showNewsBadge = group.key === "community" && hasNews;
    return (
      <div key={group.tKey} className="relative">
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={isOpen}
          onClick={() => setOpenMenu(isOpen ? null : group.key)}
          className={
            "relative inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 xl:gap-1 xl:px-2 xl:py-1.5 xl:text-[13px] " +
            (active
              ? "bg-blue-500 text-white shadow-[0_0_14px_rgba(59,130,246,0.45)]"
              : "text-slate-300 hover:text-white hover:bg-white/10")
          }
        >
          <Icon className="hidden h-4 w-4 2xl:block" aria-hidden="true" />
          <span>{t(group.tKey)}</span>
          <ChevronDown
            className={"h-3 w-3 shrink-0 transition-transform xl:h-3.5 xl:w-3.5 " + (isOpen ? "rotate-180" : "")}
            aria-hidden="true"
          />
          {showNewsBadge && (
            <span
              className="absolute -right-1 -top-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-[#0b1d3f]"
              aria-label={t("nav.newNews")}
            >
              1
            </span>
          )}
          {group.badge && !showNewsBadge && (
            <span className="absolute -right-1 -top-1 inline-flex items-center justify-center rounded-full bg-emerald-400 px-1 text-[9px] font-black leading-[14px] text-emerald-950 ring-2 ring-[#0b1d3f]">
              {group.badge}
            </span>
          )}
        </button>
        {isOpen && (
          <div
            role="menu"
            aria-label={t(group.tKey)}
            className="absolute left-0 top-full z-50 mt-2 min-w-[210px] rounded-xl border border-slate-100 bg-white py-2 shadow-xl"
          >
            {group.items.map((item) => {
              const itemActive = isItemActive(item.to);
              const itemClass =
                "block px-4 py-2.5 text-sm transition-colors focus-visible:bg-blue-50 focus-visible:outline-none focus-visible:text-blue-600 " +
                (itemActive
                  ? "bg-blue-50 font-semibold text-blue-600"
                  : "text-slate-600 hover:bg-blue-50 hover:text-blue-600");
              // 🎓💼 정적 페이지 ./cert/ 같은 외부·정적 링크는 <a href>
              if (item.href) {
                return (
                  <a
                    key={item.tKey}
                    href={item.href}
                    onClick={closeDesktop}
                    role="menuitem"
                    data-testid="header-nav-cert-guide"
                    className={itemClass}
                  >
                    {t(item.tKey)}
                  </a>
                );
              }
              return (
                <Link
                  key={item.tKey}
                  to={item.to}
                  onClick={closeDesktop}
                  role="menuitem"
                  aria-current={itemActive ? "page" : undefined}
                  className={itemClass}
                >
                  {t(item.tKey)}
                </Link>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-white/10 bg-gradient-to-b from-[#0e2a5c] to-[#0a1733] shadow-lg shadow-black/20 backdrop-blur supports-[backdrop-filter]:bg-[#0b1d3f]/90">
      {showAuthMenu && <I18nProfileSyncBridge />}
      {/* max-w-7xl: 1280px 데스크톱에서도 헤더 항목이 화면 밖으로 밀리지 않게 폭을 넓힌다. */}
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 xl:px-4 2xl:max-w-screen-2xl">
        {/* 왼쪽: 모바일 토글 + 로고 */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-200 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? t("nav.menuClose") : t("nav.menuOpen")}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <Link
            to="/"
            className="flex items-center gap-2 whitespace-nowrap rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            onClick={closeAll}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500 text-white shadow-[0_0_12px_rgba(59,130,246,0.45)]">
              <MessageCircle className="h-5 w-5" />
            </span>
            <span className="whitespace-nowrap text-lg font-bold tracking-tight text-white">
              말문<span className="text-blue-400">클릭</span>
            </span>
          </Link>
        </div>

        {/* 가운데: 그룹 드롭다운 메뉴 (PC) */}
        <nav
          ref={desktopNavRef}
          className="hidden lg:flex items-center gap-0.5 rounded-full border border-white/10 bg-white/5 p-0.5 xl:gap-0.5 xl:p-0.5"
          aria-label={t("p5.navGroups.about")}
        >
          {NAV_GROUPS.map(renderDesktopGroup)}
        </nav>

        {/* 오른쪽: 인증 영역 + 언어 선택기 */}
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1 xl:gap-1.5">
          <Link
            to="/recruit-2027"
            onClick={closeAll}
            data-testid="header-recruit-2027-cta"
            className="hidden xl:inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-amber-400 px-3 py-1.5 text-[12px] font-black text-slate-900 shadow-[0_0_14px_rgba(251,191,36,0.45)] transition-colors hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            {t("p12.recruit.headerCta")}
          </Link>
          <Link
            to="/apply"
            onClick={closeAll}
            className="hidden 2xl:inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-emerald-500 px-3.5 py-1.5 text-[12.5px] font-bold text-white shadow-[0_0_14px_rgba(16,185,129,0.35)] transition-colors hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
          >
            <Handshake className="h-4 w-4" aria-hidden="true" />
            {t("ui.consult.short")}
          </Link>
          <div className="block">
            <InstallAppButton variant="header" className="px-2 sm:px-2.5 lg:px-2 xl:px-2.5" />
          </div>
          <BgmToggle />
          <div className="hidden sm:block">
            <LanguageSelector variant="desktop" />
          </div>
          {/* 🏆 학습 보상 — 불꽃·별·꾸미기·주간 리그 (2026-12-28) */}
          <Link
            to="/rewards"
            onClick={closeAll}
            aria-label={t("p22.rewards.headerAria")}
            title={t("p22.rewards.navLabel")}
            data-testid="header-rewards-link"
            className={
              "hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-full text-base transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 xl:h-9 xl:w-9 " +
              (location.pathname === "/rewards" ? "bg-white/15 text-white" : "text-slate-300 hover:bg-white/10 hover:text-white")
            }
          >
            🏆
          </Link>
          <Link
            to="/support"
            onClick={closeAll}
            aria-label={t("nav.support")}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-300 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 xl:h-9 xl:w-9"
          >
            <HelpCircle className="h-5 w-5" />
          </Link>
          {showAuthMenu ? (
            <>
              <NotificationBell />
              <TeacherMessagesBellLink />
              {isAdmin && (
                <Link
                  to="/admin"
                  onClick={closeAll}
                  aria-label={t("nav.admin")}
                  title={t("nav.admin")}
                  className={`hidden sm:inline-flex whitespace-nowrap items-center gap-1.5 rounded-full px-2.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
                    location.pathname.startsWith("/admin")
                      ? "bg-white/10 text-white"
                      : "text-slate-300 hover:text-white hover:bg-white/10"
                  }`}
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden 2xl:inline">{t("nav.admin")}</span>
                </Link>
              )}
              <Link
                to="/my-learning"
                onClick={closeAll}
                aria-label={t("nav.mypage")}
                title={t("nav.mypage")}
                className={`hidden sm:inline-flex whitespace-nowrap items-center gap-1.5 rounded-full px-2.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
                  location.pathname === "/my-learning"
                    ? "bg-white/10 text-white"
                    : "text-slate-200 hover:text-white hover:bg-white/10"
                }`}
              >
                <User className="h-4 w-4" aria-hidden="true" />
                <span className="hidden 2xl:inline">{t("nav.mypage")}</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                aria-label={t("nav.logout")}
                title={t("nav.logout")}
                className="hidden sm:inline-flex whitespace-nowrap items-center gap-1.5 rounded-full px-2.5 py-1.5 text-sm font-medium text-slate-300 transition-colors hover:text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span className="hidden 2xl:inline">{t("nav.logout")}</span>
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                onClick={closeAll}
                title={t("nav.login")}
                aria-label={t("nav.login")}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-white/15 px-2.5 py-1.5 text-[13px] font-medium text-slate-200 transition-colors hover:text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 xl:px-2.5"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span className="hidden xl:inline">{t("nav.login")}</span>
              </Link>
              <Link
                to="/register"
                onClick={closeAll}
                title={t("nav.register")}
                aria-label={t("nav.register")}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-blue-500 px-2.5 py-1.5 text-[13px] font-semibold text-white shadow-[0_0_14px_rgba(59,130,246,0.45)] transition-colors hover:bg-blue-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 xl:px-3"
              >
                <UserPlus className="h-4 w-4 xl:hidden" aria-hidden="true" />
                <span className="hidden xl:inline">{t("nav.register")}</span>
              </Link>
            </>
          )}
        </div>
      </div>

      {/* 모바일 드롭다운: 그룹 accordion */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-white/10 bg-[#0b1d3f]">
          <nav ref={mobileNavRef} className="mx-auto flex max-w-7xl flex-col px-4 py-3" aria-label={t("nav.menuOpen")}>
            <Link
              to="/recruit-2027"
              onClick={closeAll}
              data-testid="mobile-recruit-2027-cta"
              className="mb-2 flex items-center justify-between rounded-xl bg-amber-400 px-3 py-2.5 text-sm font-black text-slate-900 shadow"
            >
              <span>{t("p12.recruit.navLabel")}</span>
              <span aria-hidden="true">→</span>
            </Link>
            <Link
              to="/rewards"
              onClick={closeAll}
              data-testid="mobile-rewards-cta"
              className="mb-2 flex items-center justify-between rounded-xl bg-amber-100 px-3 py-2.5 text-sm font-black text-amber-900 shadow"
            >
              <span>🏆 {t("p22.rewards.navLabel")}</span>
              <span aria-hidden="true">→</span>
            </Link>
            {/* 🎓💼 2026-12-29 자격증 안내 · 취업센터 — 드로어 상단에 나란히 고정 */}
            <div className="mb-2 grid grid-cols-2 gap-2">
              <a
                href="./cert/"
                onClick={closeAll}
                data-testid="mobile-cert-guide-link"
                className="flex min-h-[44px] items-center justify-center rounded-xl bg-indigo-100 px-2 text-[13px] font-black text-indigo-900 shadow"
              >
                {t("p30.catch.certGuide")}
              </a>
              <Link
                to="/career-center"
                onClick={closeAll}
                data-testid="mobile-career-center-link"
                className="flex min-h-[44px] items-center justify-center rounded-xl bg-violet-500 px-2 text-[13px] font-black text-white shadow"
              >
                {t("p30.catch.careerCenter")}
              </Link>
            </div>
            {NAV_GROUPS.map((group) => {
              const active = isGroupActive(group);
              const open = openAccordion === group.key;
              const Icon = group.icon;
              return (
                <div key={group.tKey}>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenAccordion(open ? null : group.key)}
                    className={
                      "flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 " +
                      (active
                        ? "bg-blue-500 text-white shadow-[0_0_14px_rgba(59,130,246,0.4)]"
                        : "text-slate-200 hover:text-white hover:bg-white/10")
                    }
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                    {t(group.tKey)}
                    <ChevronDown
                      className={
                        "ml-auto h-4 w-4 transition-transform " + (open ? "rotate-180" : "")
                      }
                      aria-hidden="true"
                    />
                  </button>
                  {open && (
                    <div className="ml-5 mt-1 flex flex-col gap-1 border-l border-white/10 pl-3 pb-1">
                      {group.items.filter((item) => !item.mobileHidden).map((item) => {
                        const itemActive = isItemActive(item.to);
                        return (
                          <Link
                            key={item.tKey}
                            to={item.to}
                            onClick={closeAll}
                            aria-current={itemActive ? "page" : undefined}
                            className={
                              "rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 " +
                              (itemActive
                                ? "bg-white/10 text-blue-300"
                                : "text-slate-200 hover:text-white hover:bg-white/10")
                            }
                          >
                            {t(item.tKey)}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            <Link
              to="/support"
              onClick={closeAll}
              className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-200 hover:bg-white/10 hover:text-white"
            >
              <HelpCircle className="h-5 w-5" /> {t("nav.support")}
            </Link>

            {/* 모바일 언어 선택기 */}
            <div className="mt-3">
              <Link
                to="/apply"
                onClick={closeAll}
                className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3 py-3 text-sm font-bold text-white"
              >
                <Handshake className="h-5 w-5" aria-hidden="true" /> {t("ui.consult.mobile")}
              </Link>
            </div>

            <div className="mt-3">
              <LanguageSelector variant="mobile" />
            </div>

            <div className="mt-3 flex items-center justify-between rounded-xl bg-white/5 px-3 py-2">
              <span className="text-sm font-medium text-slate-200">🎵 BGM</span>
              <BgmToggle className="bg-white/10" />
            </div>

            <div className="mt-3">
              <InstallAppButton variant="inline" className="w-full justify-center" />
            </div>

            <div className="mt-3 border-t border-white/10 pt-3">
              {showAuthMenu ? (
                <div className="flex flex-col gap-1">
                  {isAdmin && (
                    <Link
                      to="/admin"
                      onClick={closeAll}
                      className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-200 hover:text-white hover:bg-white/10"
                    >
                      <ShieldCheck className="h-5 w-5" aria-hidden="true" /> {t("nav.admin")}
                    </Link>
                  )}
                  <Link
                    to="/my-learning"
                    onClick={closeAll}
                    className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-200 hover:text-white hover:bg-white/10"
                  >
                    <User className="h-5 w-5" aria-hidden="true" /> {t("nav.mypage")}
                  </Link>
                  <Link
                    to="/wrong-notebook"
                    onClick={closeAll}
                    className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-200 hover:text-white hover:bg-white/10"
                  >
                    <BookMarked className="h-5 w-5" aria-hidden="true" /> {t("nav.wrongNotebook")}
                  </Link>
                  <div className="mt-1 flex items-center justify-between rounded-xl bg-white/5 px-3 py-3">
                    <span className="max-w-[160px] truncate text-sm font-medium text-slate-300">
                      {displayName}
                    </span>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-sm font-medium text-slate-200 hover:text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" /> {t("nav.logout")}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <Link
                    to="/login"
                    onClick={closeAll}
                    className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-200 hover:text-white hover:bg-white/10"
                  >
                    <LogIn className="h-5 w-5" aria-hidden="true" /> {t("nav.login")}
                  </Link>
                  <Link
                    to="/register"
                    onClick={closeAll}
                    className="inline-flex items-center justify-center rounded-xl bg-blue-500 px-4 py-3 text-sm font-semibold text-white shadow-[0_0_14px_rgba(59,130,246,0.4)] hover:bg-blue-400"
                  >
                    {t("nav.register")}
                  </Link>
                </div>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}