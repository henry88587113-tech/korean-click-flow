import React from "react";
import { Link } from "react-router-dom";
import {
  Video,
  BookOpen,
  Gamepad2,
  Mic,
  PencilLine,
  History,
  Users,
  User,
  Layers,
  Monitor,
  ArrowDown,
} from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { useI18n } from "@/i18n/I18nContext";

// 1차 정보구조 개편: /classes Zoom 수업 안내 정적 페이지.
// 시간표·내수업·출석·숙제 등 수업 DB는 2차 작업 대상으로 이 페이지에 만들지 않는다.
// 가격·강사비·횟수·시간 등 확정되지 않은 정보는 표시하지 않는다.

const FLOW_STEPS = [
  { icon: Video, key: "flowStep1" },
  { icon: BookOpen, key: "flowStep2" },
  { icon: Gamepad2, key: "flowStep3" },
  { icon: Mic, key: "flowStep4" },
  { icon: PencilLine, key: "flowStep5" },
  { icon: History, key: "flowStep6" },
];

const METHODS = [
  { icon: Users, titleKey: "methodGroup", descKey: "methodGroupDesc" },
  { icon: User, titleKey: "methodPrivate", descKey: "methodPrivateDesc" },
  { icon: Layers, titleKey: "methodLevels", descKey: "methodLevelsDesc" },
  { icon: Monitor, titleKey: "methodOnline", descKey: "methodOnlineDesc" },
];

export default function ClassGuidePage() {
  const { t } = useI18n();

  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />
      <main>
        {/* Hero */}
        <section className="bg-gradient-to-b from-[#0e2a5c] to-[#0a1733] px-4 py-14 text-center md:py-20">
          <span className="inline-flex items-center rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-blue-200">
            {t("p5.classes.heroBadge")}
          </span>
          <h1 className="mt-4 text-3xl font-bold text-white md:text-4xl">
            {t("p5.classes.heroTitle")}
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-300 md:text-base">
            {t("p5.classes.heroSubtitle")}
          </p>
        </section>

        <div className="mx-auto max-w-4xl space-y-14 px-4 py-14 md:py-20">
          {/* 학습 흐름 */}
          <section>
            <h2 className="text-2xl font-bold text-slate-800 md:text-3xl">
              {t("p5.classes.flowTitle")}
            </h2>
            <p className="mt-2 text-sm text-slate-500">{t("p5.classes.flowLead")}</p>
            <div className="mt-6 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
              {FLOW_STEPS.map((s, i) => {
                const Icon = s.icon;
                return (
                  <div key={s.key} className="relative">
                    <div className="flex h-full items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50 p-4">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="text-[11px] font-semibold text-slate-400">{i + 1}</p>
                        <p className="text-sm font-semibold text-slate-700">
                          {t(`p5.classes.${s.key}`)}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 수업 방식 */}
          <section>
            <h2 className="text-2xl font-bold text-slate-800 md:text-3xl">
              {t("p5.classes.methodTitle")}
            </h2>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {METHODS.map((m) => {
                const Icon = m.icon;
                return (
                  <div
                    key={m.titleKey}
                    className="flex items-start gap-3 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-slate-800">
                        {t(`p5.classes.${m.titleKey}`)}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-500">
                        {t(`p5.classes.${m.descKey}`)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 준비 중 안내 */}
          <section className="rounded-2xl border border-blue-100 bg-blue-50 p-6">
            <p className="text-sm font-bold text-blue-800">{t("p5.classes.noticeTitle")}</p>
            <p className="mt-2 text-sm leading-relaxed text-blue-700">
              {t("p5.classes.noticeBody")}
            </p>
          </section>

          {/* CTA */}
          <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
            <Link
              to="/games"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              <Gamepad2 className="h-4 w-4" aria-hidden="true" />
              {t("p5.classes.ctaGames")}
            </Link>
            <Link
              to="/textbooks"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-slate-200 px-6 py-3 text-sm font-semibold text-slate-600 transition-colors hover:border-blue-300 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              {t("p5.classes.ctaTextbooks")}
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}