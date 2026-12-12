import React from "react";
import { Link } from "react-router-dom";
import { Sparkles, ArrowRight, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import GameScreenMockup from "@/components/home/GameScreenMockup";

export default function HomeHero() {
  const { isAuthenticated, authChecked } = useAuth();
  const { t } = useI18n();
  const startHref = isAuthenticated ? "/games" : "/register";
  const startLabel = isAuthenticated ? t("p2.home.startGame") : t("p2.home.startFree");
  const trust = isAuthenticated ? t("p2.home.trustAuth") : t("p2.home.trustGuest");

  const scrollToVideo = () => {
    document.getElementById("guide")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-blue-50 to-white">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-16 pb-14 md:grid-cols-2 md:pt-24 md:pb-20">
        {/* 왼쪽: 카피 */}
        <div>
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-4 py-1.5 text-sm font-semibold text-amber-700">
            <Sparkles className="h-4 w-4" />
            {t("p2.home.heroBadge")}
          </span>
          <h1 className="mt-6 break-keep text-3xl font-bold leading-snug text-slate-800 md:text-5xl">
            {t("p2.home.heroTitle1")}
            <br />
            <span className="text-blue-600">{t("p2.home.heroTitle2")}</span>
          </h1>
          <p className="mt-6 max-w-xl break-keep text-base leading-relaxed text-slate-600 md:text-lg">
            {t("p2.home.heroDesc1")}
            <br />
            {t("p2.home.heroDesc2")}
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link to={startHref}>
              <Button className="w-full bg-blue-600 px-6 py-3 text-base hover:bg-blue-700 sm:w-auto">
                {startLabel}
                <ArrowRight className="ms-2 h-5 w-5" />
              </Button>
            </Link>
            <Button
              variant="outline"
              onClick={scrollToVideo}
              className="w-full rounded-xl border-blue-200 bg-white px-6 py-3 text-base text-blue-700 hover:bg-blue-50 sm:w-auto"
            >
              <Play className="me-2 h-5 w-5" />
              {t("p2.home.watchIntro")}
            </Button>
          </div>
          {authChecked ? <p className="mt-4 text-sm text-slate-500">{trust}</p> : null}
        </div>

        {/* 오른쪽: 목업 */}
        <div className="md:ps-6">
          <GameScreenMockup />
        </div>
      </div>
    </section>
  );
}