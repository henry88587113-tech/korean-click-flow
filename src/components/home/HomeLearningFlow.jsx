import React from "react";
import Reveal from "@/components/home/Reveal";
import { useI18n } from "@/i18n/I18nContext";
import { BookOpen, Video, Gamepad2, BarChart3, Trophy, ChevronRight } from "lucide-react";

// 말문클릭은 이렇게 공부합니다 — 교재→수업→게임→관리→랭킹/대회 5단계.
// 기존 5단계 Reveal 구조/지그재그 레이아웃을 재사용하고 문구와 아이콘만 교체한다.
export default function HomeLearningFlow() {
  const { t } = useI18n();
  // 각 단계에 아주 연한 accent 배경(pale blue/purple/yellow/cyan/orange)만 사용.
  const STEPS = [
    { icon: BookOpen, card: "bg-blue-50/70", iconCls: "bg-white text-blue-600", title: t("p5.home.flow1Title"), desc: t("p5.home.flow1Desc") },
    { icon: Video, card: "bg-purple-50/70", iconCls: "bg-white text-purple-600", title: t("p5.home.flow2Title"), desc: t("p5.home.flow2Desc") },
    { icon: Gamepad2, card: "bg-amber-50/70", iconCls: "bg-white text-amber-600", title: t("p5.home.flow3Title"), desc: t("p5.home.flow3Desc") },
    { icon: BarChart3, card: "bg-cyan-50/70", iconCls: "bg-white text-cyan-600", title: t("p5.home.flow4Title"), desc: t("p5.home.flow4Desc") },
    { icon: Trophy, card: "bg-orange-50/70", iconCls: "bg-white text-orange-600", title: t("p5.home.flow5Title"), desc: t("p5.home.flow5Desc") },
  ];

  return (
    <section id="learning" className="scroll-mt-20 bg-white py-16 md:py-24">
      <div className="mx-auto max-w-6xl px-4">
        <Reveal className="text-center">
          <h2 className="break-keep text-2xl font-bold text-slate-800 md:text-3xl">
            {t("p5.home.flowTitle")}
          </h2>
        </Reveal>

        {/* PC: 가로 지그재그 / 모바일: 세로 */}
        <div className="mt-12 grid gap-5 md:grid-cols-5">
          {STEPS.map((s, i) => {
            const Icon = s.icon;
            return (
              <Reveal key={s.title} delay={i * 70}>
                <div className={`relative h-full rounded-2xl border border-slate-100 p-6 shadow-sm ${s.card}`}>
                  <span className={`flex h-12 w-12 items-center justify-center rounded-2xl shadow-sm ${s.iconCls}`}>
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 break-keep text-base font-extrabold text-slate-900">{s.title}</h3>
                  <p className="mt-2 break-keep text-sm leading-relaxed text-slate-600">{s.desc}</p>
                  {i < STEPS.length - 1 && (
                    <span className="absolute -end-3.5 top-1/2 z-10 hidden h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-slate-100 bg-white shadow-sm md:flex">
                      <ChevronRight className="h-4 w-4 text-blue-400" aria-hidden="true" />
                    </span>
                  )}
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}