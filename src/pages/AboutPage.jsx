import React from "react";
import { Link } from "react-router-dom";
import {
  BookOpen,
  Gamepad2,
  Trophy,
  History,
  Medal,
  BadgeCheck,
  Mic,
  Repeat,
  Video,
  ClipboardList,
  User,
  ArrowRight,
  ArrowDown,
} from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { useI18n } from "@/i18n/I18nContext";
import Reveal from "@/components/home/Reveal";
import AboutProofStats from "@/components/about/AboutProofStats";
import AboutTextbooks from "@/components/about/AboutTextbooks";
import AboutGames from "@/components/about/AboutGames";
import AboutLearningRecords from "@/components/about/AboutLearningRecords";
import AboutReviews from "@/components/about/AboutReviews";
import AboutStudentCard from "@/components/about/AboutStudentCard";
import AboutBattleLingo from "@/components/about/AboutBattleLingo";
import AboutTeam from "@/components/about/AboutTeam";

// 2차 개편: 증거 중심 회사소개 페이지.
// 실제로 운영 중인 교재 catalog / 게임 catalog / 공개 후기 데이터만 사용하며,
// 아직 완성되지 않은 기능은 "준비 중"으로 표시한다.
// 기존 Header dropdown anchor(#education/#system/#curriculum/#benefits)는 그대로 유지한다.

const HERO_CTAS = [
  { to: "/textbooks", labelKey: "heroCtaTextbooks", style: "bg-blue-500 text-white hover:bg-blue-400" },
  { to: "/games", labelKey: "heroCtaGames", style: "bg-white/10 text-white hover:bg-white/20" },
  { to: "/classes", labelKey: "heroCtaClasses", style: "bg-white/10 text-white hover:bg-white/20" },
];

const SYSTEM_STEPS = [
  { Icon: Video, stepKey: "sysStep1", descKey: "sysStep1Desc", provided: false },
  { Icon: BookOpen, stepKey: "sysStep2", descKey: "sysStep2Desc", provided: true },
  { Icon: Gamepad2, stepKey: "sysStep3", descKey: "sysStep3Desc", provided: true },
  { Icon: Mic, stepKey: "sysStep4", descKey: "sysStep4Desc", provided: true },
  { Icon: ClipboardList, stepKey: "sysStep5", descKey: "sysStep5Desc", provided: false },
  { Icon: User, stepKey: "sysStep6", descKey: "sysStep6Desc", provided: true },
];

const VALUES = [
  { Icon: BookOpen, nameKey: "val1Name", descKey: "val1Desc" },
  { Icon: Mic, nameKey: "val2Name", descKey: "val2Desc" },
  { Icon: Repeat, nameKey: "val3Name", descKey: "val3Desc" },
  { Icon: History, nameKey: "val4Name", descKey: "val4Desc" },
];

const LEVELS = [
  { nameKey: "lvlIntro", goalKey: "curGoalIntro", wayKey: "curWayIntro" },
  { nameKey: "lvlBeginner", goalKey: "curGoalBeginner", wayKey: "curWayBeginner" },
  { nameKey: "lvlElementary", goalKey: "curGoalElementary", wayKey: "curWayElementary" },
  { nameKey: "lvlIntermediate", goalKey: "curGoalIntermediate", wayKey: "curWayIntermediate" },
  { nameKey: "lvlAdvanced", goalKey: "curGoalAdvanced", wayKey: "curWayAdvanced" },
];

const BENEFITS = [
  { Icon: Gamepad2, titleKey: "ben1Title", descKey: "ben1Desc" },
  { Icon: BookOpen, titleKey: "ben2Title", descKey: "ben2Desc" },
  { Icon: History, titleKey: "ben3Title", descKey: "ben3Desc" },
  { Icon: Trophy, titleKey: "ben4Title", descKey: "ben4Desc" },
  { Icon: Medal, titleKey: "ben5Title", descKey: "ben5Desc", statusKey: "ben5Status" },
  { Icon: BadgeCheck, titleKey: "ben6Title", descKey: "ben6Desc" },
  { Icon: Mic, titleKey: "ben7Title", descKey: "ben7Desc" },
];

function SectionHeading({ id, eyebrowKey, title, lead }) {
  const { t } = useI18n();
  return (
    <div id={id} className="scroll-mt-24 text-center">
      {eyebrowKey && (
        <p className="text-xs font-bold uppercase tracking-widest text-blue-600">
          {t(`p5.about.${eyebrowKey}`)}
        </p>
      )}
      <h2 className="mt-1 break-keep text-2xl font-extrabold text-slate-800 md:text-3xl">
        {title}
      </h2>
      {lead && (
        <p className="mx-auto mt-3 max-w-2xl break-keep text-sm leading-relaxed text-slate-500 md:text-base">
          {lead}
        </p>
      )}
    </div>
  );
}

function StatusBadge({ provided }) {
  const { t } = useI18n();
  return (
    <span
      className={
        "shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold " +
        (provided ? "bg-blue-50 text-blue-700" : "bg-slate-100 text-slate-500")
      }
    >
      {provided ? t("p5.about.statusProvided") : t("p5.about.statusUpcoming")}
    </span>
  );
}

export default function AboutPage() {
  const { t } = useI18n();

  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />
      <main>
        {/* Hero — dark navy 유지 */}
        <section className="bg-gradient-to-b from-[#0e2a5c] to-[#0a1733] px-4 py-16 text-center md:py-24">
          <span className="inline-flex items-center rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-blue-200">
            MalmoonClick Korean Learning Platform
          </span>
          <h1 className="mx-auto mt-4 max-w-2xl break-keep text-3xl font-extrabold text-white md:text-5xl">
            {t("p5.about.heroMain")}
          </h1>
          <p className="mx-auto mt-4 max-w-xl break-keep text-base font-medium leading-relaxed text-blue-100 md:text-lg">
            {t("p5.about.heroLines")}
          </p>
          <p className="mx-auto mt-3 max-w-xl break-keep text-sm leading-relaxed text-slate-300 md:text-base">
            {t("p5.about.heroDesc")}
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            {HERO_CTAS.map((c) => (
              <Link
                key={c.to}
                to={c.to}
                className={`inline-flex w-full items-center justify-center rounded-xl px-6 py-3 text-base font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 sm:w-auto ${c.style}`}
              >
                {t(`p5.about.${c.labelKey}`)}
              </Link>
            ))}
          </div>
        </section>

        {/* 말문클릭 소개 (id=education) */}
        <section className="bg-white py-14 md:py-20">
          <div className="mx-auto max-w-6xl px-4">
            <SectionHeading
              id="education"
              eyebrowKey="education"
              title={t("p5.about.introTitle")}
            />
            <div className="mx-auto mt-6 max-w-3xl rounded-3xl border border-slate-100 bg-slate-50 p-6 md:p-8">
              <p className="break-keep text-base font-medium leading-relaxed text-slate-700 md:text-lg">
                {t("p5.about.introBody1")}
              </p>
              <p className="mt-3 break-keep text-sm leading-relaxed text-slate-500 md:text-base">
                {t("p5.about.introBody2")}
              </p>
            </div>
            <div className="mx-auto mt-8 grid max-w-4xl grid-cols-2 gap-4 lg:grid-cols-4">
              {VALUES.map(({ Icon, nameKey, descKey }) => (
                <div
                  key={nameKey}
                  className="flex flex-col items-center gap-2.5 rounded-2xl border border-slate-100 bg-white p-5 text-center shadow-sm"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <p className="break-keep text-sm font-extrabold text-slate-800">
                    {t(`p5.about.${nameKey}`)}
                  </p>
                  <p className="break-keep text-xs leading-relaxed text-slate-500">
                    {t(`p5.about.${descKey}`)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 숫자로 보는 말문클릭 — 실제 확인 가능한 값만 */}
        <AboutProofStats />

        {/* 학습 시스템 (id=system) */}
        <section className="bg-slate-50 py-14 md:py-20">
          <div className="mx-auto max-w-6xl px-4">
            <SectionHeading
              id="system"
              eyebrowKey="system"
              title={t("p5.about.system")}
              lead={t("p5.about.sysLead")}
            />
            <ol className="mx-auto mt-10 max-w-3xl space-y-3">
              {SYSTEM_STEPS.map(({ Icon, stepKey, descKey, provided }, i) => (
                <li key={stepKey}>
                  <div className="flex items-start gap-4 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-700 md:text-base">
                          {i + 1}. {t(`p5.about.${stepKey}`)}
                        </span>
                        <StatusBadge provided={provided} />
                      </div>
                      <p className="mt-1 break-keep text-xs leading-relaxed text-slate-500 md:text-sm">
                        {t(`p5.about.${descKey}`)}
                      </p>
                    </div>
                  </div>
                  {i < SYSTEM_STEPS.length - 1 && (
                    <div className="flex justify-center py-1 text-slate-300" aria-hidden="true">
                      <ArrowDown className="h-4 w-4" />
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 실제 자체 제작 디지털 교재 */}
        <AboutTextbooks />

        {/* 실제 한국어 학습 게임 */}
        <AboutGames />

        {/* 나의 학습관리 */}
        <AboutLearningRecords />

        {/* 학습과정 (id=curriculum) */}
        <section className="bg-white py-14 md:py-20">
          <div className="mx-auto max-w-6xl px-4">
            <SectionHeading
              id="curriculum"
              eyebrowKey="curriculum"
              title={t("p5.about.curTitle")}
            />
            <div className="mx-auto mt-10 grid max-w-5xl gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {LEVELS.map(({ nameKey, goalKey, wayKey }) => (
                <div
                  key={nameKey}
                  className="flex flex-col rounded-2xl border border-slate-100 bg-white p-6 shadow-sm"
                >
                  <p className="text-lg font-extrabold text-blue-600">{t(`p5.about.${nameKey}`)}</p>
                  <div className="mt-4">
                    <p className="text-xs font-bold text-slate-400">{t("p5.about.curGoalLabel")}</p>
                    <p className="mt-1 break-keep text-sm font-medium leading-relaxed text-slate-700">
                      {t(`p5.about.${goalKey}`)}
                    </p>
                  </div>
                  <div className="mt-auto pt-4">
                    <p className="text-xs font-bold text-slate-400">{t("p5.about.curWayLabel")}</p>
                    <p className="mt-1 break-keep text-xs leading-relaxed text-slate-500">
                      {t(`p5.about.${wayKey}`)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 실제 학생 후기 */}
        <AboutReviews />

        {/* 말문클릭 학생증 */}
        <AboutStudentCard />

        {/* BattleLingo */}
        <AboutBattleLingo />

        {/* 말문클릭 혜택 (id=benefits) */}
        <section className="bg-slate-50 py-14 md:py-20">
          <div className="mx-auto max-w-6xl px-4">
            <SectionHeading
              id="benefits"
              eyebrowKey="benefits"
              title={t("p5.about.benefits")}
              lead={t("p5.about.benLead")}
            />
            <div className="mx-auto mt-10 grid max-w-5xl gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {BENEFITS.map(({ Icon, titleKey, descKey, statusKey }) => (
                <div
                  key={titleKey}
                  className="flex flex-col rounded-2xl border border-slate-100 bg-white p-5 shadow-sm"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="mt-3 flex items-center gap-2">
                    <p className="break-keep text-sm font-extrabold text-slate-800 md:text-base">
                      {t(`p5.about.${titleKey}`)}
                    </p>
                    {statusKey && (
                      <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                        {t(`p5.about.${statusKey}`)}
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 break-keep text-xs leading-relaxed text-slate-500 md:text-sm">
                    {t(`p5.about.${descKey}`)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 운영팀 / 운영기관 */}
        <AboutTeam />

        {/* 마지막 CTA — 기존 p5.home.finalCta* 문구 재사용 */}
        <section className="border-t border-slate-100 bg-gradient-to-b from-blue-50/70 via-white to-purple-50/70 py-16 md:py-20">
          <Reveal className="mx-auto max-w-3xl px-4 text-center">
            <h2 className="break-keep text-2xl font-extrabold text-slate-900 md:text-4xl">
              {t("p5.home.finalCtaTitle")}
            </h2>
            <p className="mt-4 break-keep text-base leading-relaxed text-slate-600 md:text-lg">
              {t("p5.home.finalCtaDesc")}
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                to="/games"
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-base font-bold text-white shadow-md shadow-blue-600/20 transition hover:bg-blue-700"
              >
                {t("p5.about.heroCtaGames")}
                <ArrowRight className="h-5 w-5" />
              </Link>
              <Link
                to="/textbooks"
                className="inline-flex items-center gap-2 rounded-xl border-2 border-blue-200 bg-white px-6 py-3 text-base font-bold text-blue-700 transition hover:bg-blue-50"
              >
                {t("p5.about.heroCtaTextbooks")}
              </Link>
            </div>
          </Reveal>
        </section>

        <div className="bg-white py-10 text-center">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-600 transition-colors hover:border-blue-300 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            {t("p5.about.backToHome")}
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}