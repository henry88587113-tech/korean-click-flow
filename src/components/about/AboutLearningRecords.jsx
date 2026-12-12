import { Link } from "react-router-dom";
import { ArrowRight, Clock, BookOpen, Gamepad2, History, BookmarkCheck } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import DashboardMockup from "@/components/home/DashboardMockup";

// 나의 학습관리 — 기존 공개 DashboardMockup(예시 목업)을 그대로 재사용.
// 실제 MyLearning API/사용자 데이터를 조회하지 않는다.
const FEATURES = [
  { Icon: Clock, key: "recordsFeat1" },
  { Icon: BookOpen, key: "recordsFeat2" },
  { Icon: Gamepad2, key: "recordsFeat3" },
  { Icon: History, key: "recordsFeat4" },
  { Icon: BookmarkCheck, key: "recordsFeat5" },
];

export default function AboutLearningRecords() {
  const { t } = useI18n();

  return (
    <section className="bg-slate-50 py-14 md:py-20">
      <div className="mx-auto max-w-6xl px-4">
        <div className="grid items-center gap-10 md:grid-cols-2">
          <div>
            <h2 className="break-keep text-2xl font-extrabold text-slate-800 md:text-3xl">
              {t("p5.about.recordsTitle")}
            </h2>
            <p className="mt-4 break-keep text-sm leading-relaxed text-slate-600 md:text-base">
              {t("p5.about.recordsDesc")}
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {FEATURES.map(({ Icon, key }) => (
                <span
                  key={key}
                  className="inline-flex items-center gap-1.5 rounded-full border border-blue-100 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700"
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {t(`p5.about.${key}`)}
                </span>
              ))}
            </div>
            <div className="mt-7">
              <Link
                to="/my-learning"
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-base font-bold text-white shadow-md shadow-blue-600/20 transition hover:bg-blue-700"
              >
                {t("p5.about.recordsCta")}
                <ArrowRight className="h-5 w-5" />
              </Link>
            </div>
          </div>
          <div>
            <DashboardMockup />
            <p className="mt-2 text-center text-xs text-slate-400">{t("p5.about.recordsNote")}</p>
          </div>
        </div>
      </div>
    </section>
  );
}