import { Link } from "react-router-dom";
import { ArrowRight, Trophy, Award, BadgeCheck, Swords } from "lucide-react";
import Reveal from "@/components/home/Reveal";
import { useI18n } from "@/i18n/I18nContext";

// 말문클릭 혜택 Preview — 정적 소개 UI.
// 장학금은 금액·선발기준 확정 전이므로 구체 금액 표시 없이 "운영 예정"만 표시한다.
// 학생증·BattleLingo는 확정된 전용 route가 없어 임의 링크를 만들지 않는다.
export default function HomeBenefits() {
  const { t } = useI18n();

  // 카드별 아주 연한 accent 배경.
  const BENEFITS = [
    {
      icon: Trophy,
      card: "bg-blue-50/50",
      iconCls: "bg-blue-100 text-blue-600",
      title: t("p5.home.benefit1Title"),
      desc: t("p5.home.benefit1Desc"),
      to: "/rankings",
    },
    {
      icon: Award,
      card: "bg-amber-50/50",
      iconCls: "bg-amber-100 text-amber-600",
      title: t("p5.home.benefit2Title"),
      desc: t("p5.home.benefit2Desc"),
      status: t("p5.home.benefit2Status"),
    },
    {
      icon: BadgeCheck,
      card: "bg-indigo-50/50",
      iconCls: "bg-indigo-100 text-indigo-600",
      title: t("p5.home.benefit3Title"),
      desc: t("p5.home.benefit3Desc"),
    },
    {
      icon: Swords,
      card: "bg-rose-50/50",
      iconCls: "bg-rose-100 text-rose-600",
      title: t("p5.home.benefit4Title"),
      desc: t("p5.home.benefit4Desc"),
    },
  ];

  return (
    <section id="benefits" className="scroll-mt-20 bg-slate-50 py-16 md:py-24">
      <div className="mx-auto max-w-6xl px-4">
        <Reveal className="text-center">
          <h2 className="break-keep text-2xl font-bold text-slate-800 md:text-3xl">
            {t("p5.home.benefitTitle")}
          </h2>
        </Reveal>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {BENEFITS.map((b) => {
            const Icon = b.icon;
            const card = (
              <div className={`flex h-full flex-col rounded-2xl border border-slate-100 p-7 shadow-sm ${b.card}`}>
                <span className={`flex h-14 w-14 items-center justify-center rounded-2xl ${b.iconCls}`}>
                  <Icon className="h-7 w-7" />
                </span>
                <h3 className="mt-4 break-keep text-base font-extrabold text-slate-900">{b.title}</h3>
                <p className="mt-2 flex-1 break-keep text-sm leading-relaxed text-slate-600">
                  {b.desc}
                </p>
                {b.status && (
                  <span className="mt-3 w-fit rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-700">
                    {b.status}
                  </span>
                )}
                {b.to && (
                  <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-blue-600 group-hover:text-blue-700">
                    {t("p5.home.benefitGo")}
                    <ArrowRight className="h-4 w-4" />
                  </span>
                )}
              </div>
            );
            return b.to ? (
              <Link key={b.title} to={b.to} className="group">
                {card}
              </Link>
            ) : (
              <div key={b.title}>{card}</div>
            );
          })}
        </div>
      </div>
    </section>
  );
}