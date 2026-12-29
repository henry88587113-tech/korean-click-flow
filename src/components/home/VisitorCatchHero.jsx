import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, X } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

// 🎯 2026-12-29 방문자 잡기 홈 (1버튼 + 4큰카드 + 더보기)
//   초등 1학년·70대도 3초 만에 1탭으로 게임을 시작하게 첫 화면을 딱 3층으로 정리한다.
//   1층 — 큰 초록 버튼 [▶ 지금 바로 1판 하기] : 로그인 없이 가장 쉬운 「한글 소리 룰렛」으로 0초 직결
//   2층 — 큰 그림 카드 4개 (2×2) : 🎡 룰렛 · 🐝 스펠링 비 · ⚔️ 스피드 게임(선택 시트) · 🏫 3D 카페 · 읽기(선택 시트)
//   3층 — 📂 더보기 (전체 메뉴) 접힘 : 기존 홈 섹션(즉시 퀴즈·히어로·교재·TOPIK·2027 모집·후기·앱 설치 등)은
//          하나도 지우지 않고 그대로 보존한다 (children).
//   기존 라우트·게임·학습 이력 로직은 하나도 건드리지 않는다.

const MALMUN_WORLD_URL = "https://henry88587113-tech.github.io/malmun-3d-town/";
const READCLICK_URL = "https://henry88587113-tech.github.io/read-click/?t=ko";

const CARD_CLASS =
  "group relative flex min-h-[112px] w-full flex-col items-center justify-center gap-0.5 rounded-2xl border-2 px-2 py-3 text-center shadow-[0_8px_20px_-14px_rgba(15,23,42,0.35)] transition active:scale-[0.98] sm:min-h-[132px] sm:py-4";

const SHEETS = {
  speed: {
    titleKey: "p30.catch.sheetSpeedTitle",
    options: [
      { to: "/games/word-defense", emoji: "👾", titleKey: "p30.catch.optDefense", subKey: "p30.catch.optDefenseSub", testId: "catch-opt-defense" },
      { to: "/games/lingo-match", emoji: "🧩", titleKey: "p30.catch.optLingo", subKey: "p30.catch.optLingoSub", testId: "catch-opt-lingo" },
      { to: "/games/word-rain", emoji: "🌧️", titleKey: "p30.catch.optRain", subKey: "p30.catch.optRainSub", testId: "catch-opt-rain" },
    ],
  },
  world: {
    titleKey: "p30.catch.sheetWorldTitle",
    options: [
      { href: MALMUN_WORLD_URL, emoji: "☕", titleKey: "p30.catch.optCafe", subKey: "p30.catch.optCafeSub", testId: "catch-opt-cafe" },
      { href: READCLICK_URL, emoji: "📖", titleKey: "p30.catch.optRead", subKey: "p30.catch.optReadSub", testId: "catch-opt-read" },
    ],
  },
};

export default function VisitorCatchHero({ children }) {
  const { t } = useI18n();
  const [sheet, setSheet] = useState(null); // null | "speed" | "world"
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    if (!sheet) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setSheet(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheet]);

  const sheetDef = sheet ? SHEETS[sheet] : null;

  return (
    <div>
      {/* ── 1층 + 2층 : 첫 화면 핵심 ─────────────────────────────── */}
      <section
        data-testid="visitor-catch-hero"
        className="relative overflow-hidden border-b border-sky-100 bg-gradient-to-br from-sky-50 via-white to-amber-50"
      >
        <div className="mx-auto max-w-3xl px-3 py-3 sm:px-4 sm:py-4">
          <h1 className="break-keep text-center text-xl font-black leading-tight text-slate-900 sm:text-2xl">
            {t("p30.catch.title")}
          </h1>
          <p className="mt-1 break-keep text-center text-[13px] font-bold text-slate-600 sm:text-sm">
            {t("p30.catch.sub")}
          </p>

          {/* 1층 — 큰 초록 버튼 딱 1개. 로그인 없이 가장 쉬운 한글 소리 룰렛으로 0초 시작 */}
          <Link
            to="/games/hangul-roulette"
            data-testid="catch-play-btn"
            className="mt-3 flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 via-green-500 to-emerald-500 px-4 text-xl font-black tracking-tight text-white shadow-[0_14px_30px_-10px_rgba(16,185,129,0.95)] ring-2 ring-emerald-200 transition hover:brightness-105 active:scale-[0.99] sm:h-[72px] sm:text-2xl"
          >
            <span className="break-keep">{t("p30.catch.playBtn")}</span>
          </Link>
          <p className="mt-2 text-center text-[12px] font-bold text-emerald-700" data-testid="catch-play-hint">
            {t("p30.catch.playHint")}
          </p>

          {/* 2층 — 큰 그림 카드 4개 (2×2) */}
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:gap-3" data-testid="catch-card-grid">
            {/* 1. 🎡 룰렛 */}
            <Link
              to="/games/hangul-roulette"
              data-testid="catch-card-roulette"
              className={`${CARD_CLASS} border-amber-200 bg-gradient-to-br from-amber-50 to-orange-100 text-amber-950 hover:border-amber-400`}
            >
              <span className="text-4xl leading-none sm:text-5xl" aria-hidden="true">🎡</span>
              <span className="mt-1.5 text-lg font-black leading-tight sm:text-xl">{t("p30.catch.cardRoulette")}</span>
              <span className="break-keep text-[11px] font-bold leading-tight text-amber-800/80 sm:text-xs">
                {t("p30.catch.cardRouletteSub")}
              </span>
            </Link>

            {/* 2. 🐝 스펠링 비 */}
            <Link
              to="/games/spelling-bee"
              data-testid="catch-card-spelling"
              className={`${CARD_CLASS} border-violet-200 bg-gradient-to-br from-violet-50 to-fuchsia-100 text-violet-950 hover:border-violet-400`}
            >
              <span className="text-4xl leading-none sm:text-5xl" aria-hidden="true">🐝</span>
              <span className="mt-1.5 text-lg font-black leading-tight sm:text-xl">{t("p30.catch.cardSpell")}</span>
              <span className="break-keep text-[11px] font-bold leading-tight text-violet-800/80 sm:text-xs">
                {t("p30.catch.cardSpellSub")}
              </span>
            </Link>

            {/* 3. ⚔️ 스피드 게임 — 몬스터 · 링고 매치 · 워드 레인 선택 시트 */}
            <button
              type="button"
              data-testid="catch-card-speed"
              aria-haspopup="dialog"
              onClick={() => setSheet("speed")}
              className={`${CARD_CLASS} border-sky-200 bg-gradient-to-br from-sky-50 to-cyan-100 text-sky-950 hover:border-sky-400`}
            >
              <span className="text-4xl leading-none sm:text-5xl" aria-hidden="true">⚔️</span>
              <span className="mt-1.5 text-lg font-black leading-tight sm:text-xl">{t("p30.catch.cardSpeed")}</span>
              <span className="break-keep text-[11px] font-bold leading-tight text-sky-800/80 sm:text-xs">
                {t("p30.catch.cardSpeedSub")}
              </span>
            </button>

            {/* 4. 🏫 3D 카페 · 읽기 — 말문 월드 3D · 읽기클릭 선택 시트 */}
            <button
              type="button"
              data-testid="catch-card-world"
              aria-haspopup="dialog"
              onClick={() => setSheet("world")}
              className={`${CARD_CLASS} border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-100 text-emerald-950 hover:border-emerald-400`}
            >
              <span className="text-4xl leading-none sm:text-5xl" aria-hidden="true">🏫</span>
              <span className="mt-1.5 text-lg font-black leading-tight sm:text-xl">{t("p30.catch.cardWorld")}</span>
              <span className="break-keep text-[11px] font-bold leading-tight text-emerald-800/80 sm:text-xs">
                {t("p30.catch.cardWorldSub")}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* ── 3층 : 더보기 (전체 메뉴) ─────────────────────────────── */}
      <section data-testid="home-more" className="bg-slate-50">
        <div className="mx-auto max-w-3xl px-3 py-4 sm:px-4 sm:py-5">
          {/* 🎓💼 2026-12-29 한 줄 슬로건 + 자격증 안내 · 취업센터 바로가기 —
              큰 카드 4개 아래(첫 화면 안)에서 1초에 눈에 띄되 1버튼+4큰카드는 밀지 않는다. */}
          <div
            data-testid="home-career-strip"
            className="mb-2.5 rounded-2xl border border-violet-200 bg-gradient-to-r from-violet-50 via-white to-amber-50 px-3 py-2.5 text-center shadow-sm"
          >
            <p data-testid="home-slogan" className="break-keep text-[13px] font-black leading-snug text-violet-900 sm:text-sm">
              {t("p30.catch.slogan")}
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <a
                href="./cert/"
                data-testid="home-cert-guide-link"
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border-2 border-indigo-200 bg-white px-1 text-[13px] font-black text-indigo-800 transition hover:border-indigo-400 hover:bg-indigo-50"
              >
                {t("p30.catch.certGuide")}
              </a>
              <Link
                to="/career-center"
                data-testid="home-career-center-link"
                onClick={() => setMoreOpen(false)}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border-2 border-violet-600 bg-violet-600 px-1 text-[13px] font-black text-white shadow-sm transition hover:bg-violet-700"
              >
                {t("p30.catch.careerCenter")}
              </Link>
            </div>
          </div>
          <button
            type="button"
            data-testid="home-more-toggle"
            aria-expanded={moreOpen}
            aria-controls="home-more-panel"
            onClick={() => setMoreOpen((v) => !v)}
            className="flex w-full items-center justify-between gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-white px-4 py-3.5 text-left text-base font-extrabold text-slate-700 shadow-sm transition hover:border-slate-400 hover:bg-slate-50"
          >
            <span>{moreOpen ? t("p30.catch.moreClose") : t("p30.catch.more")}</span>
            <ChevronDown className={"h-5 w-5 shrink-0 text-slate-400 transition " + (moreOpen ? "rotate-180" : "")} aria-hidden="true" />
          </button>
        </div>
        {moreOpen && (
          <div id="home-more-panel" data-testid="home-more-panel" className="border-t border-slate-200 bg-white">
            {children}
          </div>
        )}
      </section>

      {/* 선택 시트 — 스피드 게임 / 3D 카페 · 읽기 */}
      {sheetDef && (
        <div
          data-testid="catch-sheet"
          data-sheet={sheet}
          role="dialog"
          aria-modal="true"
          aria-label={t(sheetDef.titleKey)}
          className="fixed inset-0 z-[2147483200] flex items-end justify-center bg-black/55 sm:items-center sm:p-4"
          onClick={() => setSheet(null)}
        >
          <div
            className="w-full max-w-md rounded-t-3xl bg-white p-4 shadow-2xl sm:rounded-3xl sm:p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="break-keep text-base font-black text-slate-900 sm:text-lg">{t(sheetDef.titleKey)}</h2>
              <button
                type="button"
                data-testid="catch-sheet-close"
                aria-label={t("p30.catch.close")}
                onClick={() => setSheet(null)}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-3 space-y-2">
              {sheetDef.options.map((opt) =>
                opt.to ? (
                  <Link
                    key={opt.to}
                    to={opt.to}
                    data-testid={opt.testId}
                    onClick={() => setSheet(null)}
                    className="flex min-h-[64px] items-center gap-3 rounded-2xl border-2 border-slate-100 bg-slate-50 px-3 py-2.5 text-left transition hover:border-sky-300 hover:bg-sky-50"
                  >
                    <span className="text-3xl leading-none" aria-hidden="true">{opt.emoji}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-black text-slate-900">{t(opt.titleKey)}</span>
                      <span className="block text-xs font-bold text-slate-500">{t(opt.subKey)}</span>
                    </span>
                    <span className="text-slate-400" aria-hidden="true">›</span>
                  </Link>
                ) : (
                  <a
                    key={opt.href}
                    href={opt.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid={opt.testId}
                    className="flex min-h-[64px] items-center gap-3 rounded-2xl border-2 border-slate-100 bg-slate-50 px-3 py-2.5 text-left transition hover:border-emerald-300 hover:bg-emerald-50"
                  >
                    <span className="text-3xl leading-none" aria-hidden="true">{opt.emoji}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-black text-slate-900">{t(opt.titleKey)}</span>
                      <span className="block text-xs font-bold text-slate-500">{t(opt.subKey)}</span>
                    </span>
                    <span className="text-slate-400" aria-hidden="true">↗</span>
                  </a>
                ),
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
