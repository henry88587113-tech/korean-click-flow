import React from "react";
import { PenLine, Gamepad2, TrendingUp } from "lucide-react";
import Reveal from "@/components/home/Reveal";
import { useI18n } from "@/i18n/I18nContext";

export default function HomeAdvantages() {
  const { t } = useI18n();
  const ADVANTAGES = [
    { Icon: PenLine, title: t("p2.home.advantage1Title"), desc: t("p2.home.advantage1Desc") },
    { Icon: Gamepad2, title: t("p2.home.advantage2Title"), desc: t("p2.home.advantage2Desc") },
    { Icon: TrendingUp, title: t("p2.home.advantage3Title"), desc: t("p2.home.advantage3Desc") },
  ];

  return (
    <section className="bg-slate-50 py-16 md:py-24">
      <div className="mx-auto max-w-6xl px-4">
        <Reveal className="text-center">
          <h2 className="text-2xl font-bold text-slate-800 md:text-3xl">{t("p2.home.advantageTitle")}</h2>
        </Reveal>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {ADVANTAGES.map((a, i) => (
            <Reveal key={a.title} delay={i * 80}>
              <div className="h-full rounded-2xl border border-slate-100 bg-white p-7 shadow-sm">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                  <a.Icon className="h-7 w-7" />
                </span>
                <h3 className="mt-5 text-lg font-bold text-slate-800">{a.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">{a.desc}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}