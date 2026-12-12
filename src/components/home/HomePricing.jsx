import React from "react";
import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import Reveal from "@/components/home/Reveal";

export default function HomePricing() {
  const { toast } = useToast();
  const { isAuthenticated } = useAuth();
  const { t } = useI18n();
  const freeHref = isAuthenticated ? "/games" : "/register";
  const freeLabel = isAuthenticated ? t("p2.home.startGame") : t("p2.home.startFree");

  const FREE = [t("p2.home.free1"), t("p2.home.free2"), t("p2.home.free3"), t("p2.home.free4"), t("p2.home.free5")];
  const PLUS = [t("p2.home.plus1"), t("p2.home.plus2"), t("p2.home.plus3"), t("p2.home.plus4"), t("p2.home.plus5"), t("p2.home.plus6"), t("p2.home.plus7")];

  return (
    <section id="pricing" className="scroll-mt-20 bg-white py-16 md:py-24">
      <div className="mx-auto max-w-6xl px-4">
        <Reveal className="mx-auto max-w-2xl text-center">
          <h2 className="break-keep text-2xl font-bold text-slate-800 md:text-3xl">
            {t("p2.home.pricingTitle")}
          </h2>
          <p className="mt-4 break-keep text-base leading-relaxed text-slate-600">
            {t("p2.home.pricingDesc")}
          </p>
        </Reveal>

        <div className="mx-auto mt-12 grid max-w-4xl gap-6 md:grid-cols-2">
          {/* 무료 학습 */}
          <Reveal>
            <div className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
              <h3 className="text-xl font-bold text-slate-800">{t("p2.home.freeName")}</h3>
              <p className="mt-1 text-sm text-slate-500">{t("p2.home.freeDesc")}</p>
              <ul className="mt-6 space-y-3">
                {FREE.map((f) => (
                  <li key={f} className="flex items-start gap-3 text-sm text-slate-700">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" />
                    {f}
                  </li>
                ))}
              </ul>
              <div className="mt-8 flex-1" />
              <Link to={freeHref}>
                <Button
                  variant="outline"
                  className="w-full rounded-xl border-blue-200 text-blue-700 hover:bg-blue-50"
                >
                  {freeLabel}
                </Button>
              </Link>
            </div>
          </Reveal>

          {/* 말문클릭 플러스 (출시 예정) */}
          <Reveal delay={100}>
            <div className="relative flex h-full flex-col rounded-2xl border-2 border-blue-200 bg-white p-8 shadow-sm">
              <span className="absolute end-5 top-5 inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-700">
                {t("p2.home.plusComing")}
              </span>
              <h3 className="text-xl font-bold text-slate-800">{t("p2.home.plusName")}</h3>
              <p className="mt-1 text-sm text-slate-500">{t("p2.home.plusDesc")}</p>
              <ul className="mt-6 space-y-3">
                {PLUS.map((f) => (
                  <li key={f} className="flex items-start gap-3 text-sm text-slate-700">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    {f}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-slate-400">{t("p2.home.plusNote")}</p>
              <div className="mt-8 flex-1" />
              <Button
                onClick={() =>
                  toast({
                    title: t("p2.home.plusToastTitle"),
                    description: t("p2.home.plusToastDesc"),
                  })
                }
                className="w-full rounded-xl bg-blue-600 hover:bg-blue-700"
              >
                {t("p2.home.plusBtn")}
              </Button>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}