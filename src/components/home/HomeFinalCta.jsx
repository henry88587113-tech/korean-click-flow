import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import Reveal from "@/components/home/Reveal";

export default function HomeFinalCta() {
  const { isAuthenticated } = useAuth();
  const { t } = useI18n();
  const startHref = isAuthenticated ? "/games" : "/register";
  const startLabel = isAuthenticated ? t("p2.home.startGame") : t("p2.home.startFree");

  return (
    <section id="cta" className="scroll-mt-20 border-t border-slate-100 bg-gradient-to-b from-blue-50/70 via-white to-purple-50/70 py-16 md:py-20">
      <Reveal className="mx-auto max-w-3xl px-4 text-center">
        <h2 className="break-keep text-2xl font-bold text-slate-900 md:text-4xl">
          {t("p5.home.finalCtaTitle")}
        </h2>
        <p className="mt-4 break-keep text-base leading-relaxed text-slate-600 md:text-lg">
          {t("p5.home.finalCtaDesc")}
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link to={startHref}>
            <Button className="w-full bg-blue-600 px-6 py-3 text-base text-white shadow-md shadow-blue-600/20 hover:bg-blue-700 sm:w-auto">
              {startLabel}
              <ArrowRight className="ms-2 h-5 w-5" />
            </Button>
          </Link>
          <Link to="/textbooks">
            <Button
              variant="outline"
              className="w-full border-blue-200 bg-white px-6 py-3 text-base text-blue-700 hover:bg-blue-50 sm:w-auto"
            >
              {t("p5.home.ctaTextbooks")}
            </Button>
          </Link>
        </div>
      </Reveal>
    </section>
  );
}