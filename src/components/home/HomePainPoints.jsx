import React from "react";
import { MessageSquareWarning, Lightbulb, UserX } from "lucide-react";
import Reveal from "@/components/home/Reveal";
import { useI18n } from "@/i18n/I18nContext";

export default function HomePainPoints() {
  const { t } = useI18n();
  const PAINS = [
    { Icon: MessageSquareWarning, title: t("p2.home.pain1Title"), desc: t("p2.home.pain1Desc") },
    { Icon: Lightbulb, title: t("p2.home.pain2Title"), desc: t("p2.home.pain2Desc") },
    { Icon: UserX, title: t("p2.home.pain3Title"), desc: t("p2.home.pain3Desc") },
  ];

  return (
    <section id="about" className="scroll-mt-20 bg-white py-16 md:py-24">
      <div className="mx-auto max-w-6xl px-4">
        <Reveal className="mx-auto max-w-2xl text-center">
          <h2 className="text-2xl font-bold text-slate-800 md:text-3xl">
            {t("p2.home.painTitle")}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            {t("p2.home.painDesc")}
          </p>
        </Reveal>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {PAINS.map((p, i) => (
            <Reveal key={p.title} delay={i * 80}>
              <div className="h-full rounded-2xl border border-slate-100 bg-white p-7 shadow-sm">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                  <p.Icon className="h-6 w-6" />
                </span>
                <h3 className="mt-5 text-lg font-bold text-slate-800">{p.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">{p.desc}</p>
              </div>
            </Reveal>
          ))}
        </div>

        <Reveal className="mt-12">
          <p className="mx-auto max-w-3xl rounded-2xl bg-blue-50 px-6 py-5 text-center text-base font-semibold text-blue-800 md:text-lg">
            {t("p2.home.painConclusion")}
          </p>
        </Reveal>
      </div>
    </section>
  );
}