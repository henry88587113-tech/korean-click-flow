import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, MessageCircle, GraduationCap, Video } from "lucide-react";
import Reveal from "@/components/home/Reveal";
import { useI18n } from "@/i18n/I18nContext";

// Zoom 수업 Preview — 정적 안내 UI.
// 자동 시간표/수업 DB가 아직 없으므로 가짜 강사명·일정·가격을 표시하지 않는다.
// 향후 Schedule 데이터가 생기면 CARDS 데이터만 실제 일정으로 교체하면 된다.
export default function HomeClassPreview() {
  const { t } = useI18n();

  // 카드별 차등 accent (아주 연한 pastel).
  const CARDS = [
    { icon: BookOpen, card: "bg-blue-50/50", iconCls: "bg-blue-100 text-blue-600", title: t("p5.home.classCard1Title"), desc: t("p5.home.classCard1Desc") },
    { icon: MessageCircle, card: "bg-orange-50/50", iconCls: "bg-orange-100 text-orange-600", title: t("p5.home.classCard2Title"), desc: t("p5.home.classCard2Desc") },
    { icon: GraduationCap, card: "bg-purple-50/50", iconCls: "bg-purple-100 text-purple-600", title: t("p5.home.classCard3Title"), desc: t("p5.home.classCard3Desc") },
  ];

  return (
    <section id="classes" className="scroll-mt-20 bg-slate-50 py-16 md:py-24">
      <div className="mx-auto max-w-6xl px-4">
        <Reveal className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-600">
            <Video className="h-4 w-4" />
            Zoom
          </span>
          <h2 className="mt-3 break-keep text-2xl font-bold text-slate-800 md:text-3xl">
            {t("p5.home.classTitle")}
          </h2>
          <p className="mx-auto mt-4 max-w-2xl break-keep text-base text-slate-600">
            {t("p5.home.classDesc")}
          </p>
        </Reveal>

        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {CARDS.map((c) => {
            const Icon = c.icon;
            return (
              <Reveal key={c.title}>
                <div className={`flex h-full flex-col rounded-2xl border border-slate-100 p-7 shadow-sm ${c.card}`}>
                  <span className={`flex h-14 w-14 items-center justify-center rounded-2xl ${c.iconCls}`}>
                    <Icon className="h-7 w-7" />
                  </span>
                  <h3 className="mt-4 break-keep text-base font-extrabold text-slate-900">{c.title}</h3>
                  <p className="mt-2 break-keep text-sm leading-relaxed text-slate-600">{c.desc}</p>
                </div>
              </Reveal>
            );
          })}
        </div>

        <Reveal className="mt-8 text-center">
          <p className="text-xs text-slate-400">{t("p5.home.classNote")}</p>
          <Link
            to="/classes"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-7 py-3 text-base font-bold text-white shadow-md shadow-indigo-600/25 transition hover:bg-indigo-500"
          >
            {t("p5.home.ctaClasses")}
            <ArrowRight className="h-5 w-5" />
          </Link>
        </Reveal>
      </div>
    </section>
  );
}