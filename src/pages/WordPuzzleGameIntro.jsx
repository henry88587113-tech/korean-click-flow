import React from "react";
import { Link } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/I18nContext";
import {
  ArrowLeft,
  Hash,
  Timer,
  Target,
  Trophy,
} from "lucide-react";

// 낱말 퍼즐(word_puzzle) 소개 페이지 — 초급 / 중급 / 고급 3개 난이도 선택.
// 기존 게임 소개 페이지들과 동일한 구조(헤더 + 히어로 + 규칙 + 모드 카드)를 사용한다.
// intermediate_advanced(구 중·고급 통합)는 backward compatibility 전용 route로 유지되며
// 소개 화면에는 노출하지 않는다.
// UI 문구는 공식 i18n(p2.intro.wordPuzzle.*)로 표시하며, 라우트·게임 로직은 변경하지 않는다.
export default function WordPuzzleGameIntro() {
  const { t } = useI18n();

  const MODES = [
    {
      code: "beginner",
      title: t("p2.game.lvBeginner"),
      route: "/games/word-puzzle/beginner",
      subtitle: t("p2.intro.wordPuzzle.modeBegSub"),
      description: t("p2.intro.wordPuzzle.modeBegDesc"),
      detail: t("p2.intro.wordPuzzle.modeBegDetail"),
    },
    {
      code: "intermediate",
      title: t("p2.game.lvIntermediate"),
      route: "/games/word-puzzle/intermediate",
      subtitle: t("p2.intro.wordPuzzle.modeIntSub"),
      description: t("p2.intro.wordPuzzle.modeIntDesc"),
      detail: t("p2.intro.wordPuzzle.modeIntDetail"),
    },
    {
      code: "advanced",
      title: t("p2.game.lvAdvanced"),
      route: "/games/word-puzzle/advanced",
      subtitle: t("p2.intro.wordPuzzle.modeAdvSub"),
      description: t("p2.intro.wordPuzzle.modeAdvDesc"),
      detail: t("p2.intro.wordPuzzle.modeAdvDetail"),
    },
  ];

  const rules = [
    {
      icon: Target,
      title: t("p2.intro.wordPuzzle.ruleWordsTitle"),
      desc: t("p2.intro.wordPuzzle.ruleWordsDesc"),
    },
    {
      icon: Timer,
      title: t("p2.intro.wordPuzzle.ruleTimerTitle"),
      desc: t("p2.intro.wordPuzzle.ruleTimerDesc"),
    },
    {
      icon: Trophy,
      title: t("p2.intro.wordPuzzle.ruleScoreTitle"),
      desc: t("p2.intro.wordPuzzle.ruleScoreDesc"),
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <SiteHeader />
      <main className="flex-1">
        {/* 히어로 */}
        <section className="bg-gradient-to-b from-blue-50 to-white">
          <div className="mx-auto max-w-4xl px-4 py-14 text-center md:py-20">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-500 text-white shadow-[0_0_16px_rgba(59,130,246,0.4)]">
              <Hash className="h-7 w-7" />
            </span>
            <h1 className="mt-5 break-keep text-3xl font-bold text-slate-800 md:text-4xl">
              {t("game.catalog.word_puzzle.name")}
            </h1>
            <p className="mx-auto mt-4 max-w-xl break-keep text-base leading-relaxed text-slate-600 md:text-lg">
              {t("p2.intro.wordPuzzle.heroDesc")}
            </p>
          </div>
        </section>

        {/* 규칙 요약 */}
        <section className="mx-auto max-w-4xl px-4">
          <div className="grid gap-4 sm:grid-cols-3">
            {rules.map((rule) => {
              const Icon = rule.icon;
              return (
                <div key={rule.title} className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
                  <Icon className="h-5 w-5 text-blue-600" />
                  <h3 className="mt-2 text-sm font-bold text-slate-800">{rule.title}</h3>
                  <p className="mt-1 break-keep text-xs leading-relaxed text-slate-500">
                    {rule.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 난이도 선택 */}
        <section className="mx-auto max-w-4xl px-4 py-14 md:py-20">
          <h2 className="break-keep text-center text-xl font-bold text-slate-800 md:text-2xl">
            {t("p2.intro.selectMode")}
          </h2>
          <div className="mx-auto mt-8 grid max-w-3xl gap-4 md:grid-cols-3">
            {MODES.map((mode) => (
              <Link key={mode.code} to={mode.route} aria-label={t("p2.intro.wordPuzzle.startAria", { mode: mode.title })}>
                <div className="flex h-full flex-col rounded-2xl border border-slate-100 bg-white p-6 shadow-sm transition hover:border-blue-300 hover:shadow-md">
                  <span className="inline-flex w-fit items-center rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                    {mode.title}
                  </span>
                  <h3 className="mt-3 text-lg font-bold text-slate-800">{mode.subtitle}</h3>
                  <p className="mt-2 flex-1 break-keep text-sm leading-relaxed text-slate-600">
                    {mode.description}
                  </p>
                  <p className="mt-3 break-keep text-xs font-medium text-slate-400">{mode.detail}</p>
                  <Button className="mt-5 w-full bg-blue-600 hover:bg-blue-700">
                    {t("p2.common.start")}
                  </Button>
                </div>
              </Link>
            ))}
          </div>

          <div className="mt-10 text-center">
            <Link to="/games">
              <Button variant="ghost" className="text-slate-500">
                <ArrowLeft className="me-2 h-4 w-4" /> {t("p2.result.backToGameList")}
              </Button>
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}