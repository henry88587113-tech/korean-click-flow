import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import Reveal from "@/components/home/Reveal";
import DashboardMockup from "@/components/home/DashboardMockup";
import { useI18n } from "@/i18n/I18nContext";

export default function HomeRecords() {
  const { t } = useI18n();
  const FEATURES = [
    t("p2.home.recordsFeature1"),
    t("p2.home.recordsFeature2"),
    t("p2.home.recordsFeature3"),
    t("p2.home.recordsFeature4"),
    t("p2.home.recordsFeature5"),
  ];

  return (
    <section id="records" className="scroll-mt-20 bg-white py-14 md:py-20">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 md:grid-cols-2">
        <Reveal>
          <div className="md:scale-105">
            <DashboardMockup />
          </div>
        </Reveal>
        <Reveal delay={100}>
          <div>
            <h2 className="break-keep text-2xl font-bold text-slate-800 md:text-3xl">
              {t("p5.home.recordsTitle")}
            </h2>
            <p className="mt-4 break-keep text-base leading-relaxed text-slate-600">
              {t("p5.home.recordsDesc")}
            </p>
            <ul className="mt-6 space-y-3">
              {FEATURES.map((f) => (
                <li key={f} className="flex items-start gap-3 text-base text-slate-700">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600">
                    <Check className="h-4 w-4" />
                  </span>
                  {f}
                </li>
              ))}
            </ul>
            <div className="mt-6">
              <Link to="/my-learning">
                <Button className="h-12 rounded-xl bg-blue-600 px-6 text-base font-bold text-white hover:bg-blue-700">
                  {t("p5.home.recordsCta")}
                  <ArrowRight className="ms-2 h-5 w-5" />
                </Button>
              </Link>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}