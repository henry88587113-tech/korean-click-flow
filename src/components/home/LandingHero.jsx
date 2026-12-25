import { useEffect } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  GraduationCap,
  MessageCircle,
  Gift,
  BookOpen,
  Smartphone,
  BarChart3,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/I18nContext";
import { base44 } from "@/api/base44Client";
import HeroLearningMockup from "@/components/home/HeroLearningMockup";
import SiteShareButton from "@/components/SiteShareButton";
import { lastPlayEmoji, lastPlayLabel, lastPlayRoute, readLastPlay } from "@/lib/lastPlay";

// 히어로는 게임만이 아니라 플랫폼 전체(교재·수업·게임·학습관리)를 설명한다.
// 모든 UI 문구는 p5.home.* 키로 표시한다. 공식 WhatsApp 배너는 그대로 유지한다.
const TRUST_ITEMS = [
  { icon: Gift, key: "p5.home.trustTrial" },
  { icon: BookOpen, key: "p5.home.trustBook" },
  { icon: Smartphone, key: "p5.home.trustMobile" },
  { icon: BarChart3, key: "p5.home.trustRecords" },
];

export default function LandingHero() {
  const { t } = useI18n();

  useEffect(() => {
    base44.analytics.track({ eventName: "landing_view", properties: { section: "hero" } });
  }, []);

  // 🃏 2026-12-26 고스톱식 "탭 = 즉시 시작" — 첫 화면에서 가장 밝은 버튼 하나.
  //   마지막으로 친 게임·난이도(localStorage kcf.lastPlay.v1) 그대로 바로 시작한다.
  const last = readLastPlay();
  const quickTo = lastPlayRoute(last);
  const quickLabel = lastPlayLabel(last, t);

  const handlePlayClick = () => {
    base44.analytics.track({ eventName: "game_card_click", properties: { game: last.gameId, level: last.level, source: "hero_cta" } });
  };

  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-700 pb-12 pt-10 md:pb-14 md:pt-12">
      {/* 장식용 블롭 */}
      <div className="pointer-events-none absolute -left-20 -top-10 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-10 right-0 h-80 w-80 rounded-full bg-amber-300/20 blur-3xl" />

      {/* 공식 WhatsApp 커뮤니티 참여 배너 (메인 페이지 전용) */}
      <div className="relative mx-auto mb-6 flex max-w-6xl justify-center px-4">
        <a
          href="https://chat.whatsapp.com/BCuJly1F1m8CoRmjAPot1r"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex w-fit max-w-full items-center justify-center gap-2 rounded-full bg-emerald-500/90 px-4 py-1.5 text-center text-xs font-bold text-white shadow-md shadow-emerald-900/20 backdrop-blur transition hover:bg-emerald-400 sm:text-sm"
        >
          <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="break-keep">{t("homeLanding.whatsappCta")}</span>
        </a>
      </div>

      <div className="relative mx-auto grid max-w-6xl items-center gap-8 px-4 md:grid-cols-2 md:gap-8">
        {/* 좌측: 카피 + CTA 3개 */}
        <div className="text-center md:text-start">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-4 py-1.5 text-sm font-bold text-white backdrop-blur">
            <GraduationCap className="h-4 w-4" />
            {t("p5.home.badge")}
          </span>

          <h1 className="mt-5 break-keep text-3xl font-extrabold leading-tight text-white md:text-5xl md:leading-tight">
            {t("p5.home.title1")}
            <br />
            <span className="bg-gradient-to-r from-amber-300 to-yellow-200 bg-clip-text text-transparent">
              {t("p5.home.title2")}
            </span>
          </h1>

          <p className="mx-auto mt-5 max-w-xl break-keep text-base leading-relaxed text-blue-50 md:mx-0 md:text-lg">
            {t("p5.home.sub")}
          </p>

          {/* 🃏 첫 화면 불빛 1개 — [▶ 바로 한 판] 만 밝게 발광하고, 나머지는 조용한 보조 버튼 */}
          <div className="mt-7 flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-center md:justify-start">
            <div className="flex flex-col items-stretch sm:items-start">
              <Link to={quickTo} onClick={handlePlayClick} data-testid="hero-quick-play">
                <Button
                  size="lg"
                  data-testid="hero-quick-play-btn"
                  className="h-14 w-full rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-300 to-amber-400 px-8 text-xl font-black text-slate-900 ring-2 ring-amber-200/80 shadow-[0_0_36px_-4px_rgba(253,224,71,0.95)] transition hover:scale-[1.03] hover:from-amber-200 hover:to-yellow-300 sm:w-auto"
                >
                  <span aria-hidden="true" className="me-1.5">{lastPlayEmoji(last)}</span>
                  {t("p20.gostop.quickPlay")}
                  <ArrowRight className="ms-2 h-5 w-5" />
                </Button>
              </Link>
              <p data-testid="hero-quick-play-label" className="mt-2 text-center text-sm font-bold text-amber-100 sm:text-start">
                {t("p20.gostop.lastPlay", { label: quickLabel })}
              </p>
            </div>
            <Link to="/textbooks">
              <Button
                size="lg"
                variant="outline"
                className="h-12 w-full rounded-xl border-2 border-white/40 bg-white/10 px-5 text-base font-bold text-white backdrop-blur hover:bg-white/20 sm:w-auto"
              >
                {t("p5.home.ctaTextbooks")}
              </Button>
            </Link>
            <Link to="/classes">
              <Button
                size="lg"
                variant="outline"
                className="h-12 w-full rounded-xl border-2 border-white/40 bg-white/10 px-5 text-base font-bold text-white backdrop-blur hover:bg-white/20 sm:w-auto"
              >
                {t("p5.home.ctaClasses")}
              </Button>
            </Link>
            {/* 사이트 공유하기 — 모바일 공유 시트 · PC 링크 복사 */}
            <SiteShareButton className="border-2 border-white/40 bg-white/10 text-white backdrop-blur hover:bg-white/20" />
          </div>

          <ul className="mt-6 flex flex-wrap justify-center gap-x-4 gap-y-2 md:justify-start">
            {TRUST_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.key} className="flex items-center gap-1.5 text-sm font-medium text-blue-50">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {t(item.key)}
                </li>
              );
            })}
          </ul>
        </div>

        {/* 우측: 학습 플랫폼 목업 */}
        <div className="flex flex-col items-center gap-3 md:items-end">
          <HeroLearningMockup />
          <p className="text-xs font-medium text-blue-100">{t("p5.home.visualCaption")}</p>
        </div>
      </div>
    </section>
  );
}