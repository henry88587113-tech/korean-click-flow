import React from "react";
import { GraduationCap, MessageCircle, MapPin, BookOpen } from "lucide-react";
import Reveal from "@/components/home/Reveal";
import { useI18n } from "@/i18n/I18nContext";

export default function HomeTargetUsers() {
  const { t } = useI18n();
  const USERS = [
    { Icon: GraduationCap, title: t("p2.home.target1Title"), desc: t("p2.home.target1Desc") },
    { Icon: MessageCircle, title: t("p2.home.target2Title"), desc: t("p2.home.target2Desc") },
    { Icon: MapPin, title: t("p2.home.target3Title"), desc: t("p2.home.target3Desc") },
    { Icon: BookOpen, title: t("p2.home.target4Title"), desc: t("p2.home.target4Desc") },
  ];

  return (
    <section id="targets" className="scroll-mt-20 bg-slate-50 py-16 md:py-24">
      <div className="mx-auto max-w-6xl px-4">
        <Reveal className="text-center">
          <h2 className="text-2xl font-bold text-slate-800 md:text-3xl">{t("p2.home.targetsTitle")}</h2>
        </Reveal>
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {USERS.map((u, i) => (
            <Reveal key={u.title} delay={i * 70}>
              <div className="h-full rounded-2xl border border-slate-100 bg-white p-7 text-center shadow-sm">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                  <u.Icon className="h-7 w-7" />
                </span>
                <h3 className="mt-5 text-base font-bold text-slate-800">{u.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{u.desc}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}