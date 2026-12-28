import React from "react";
import { Link } from "react-router-dom";
import { CalendarCheck, GraduationCap, MessageCircle, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 메인 화면 하단 CTA — 개인·기관 한국어 수업 상담 신청(#/apply)으로 보낸다.
 * 사원코드(?ref=)가 붙어 들어온 방문자는 /apply 에서 그대로 이어진다.
 *  · 2026-12-28 Wave 2: 하드코딩 한국어 → i18n (영어 모드에서 상담 문구가 한국어로 남던 문제 수리)
 */
export default function HomeConsultCta() {
  const { t } = useI18n();
  return (
    <section className="bg-white py-10 md:py-14">
      <div className="mx-auto max-w-5xl px-4">
        <div className="overflow-hidden rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-blue-50 p-6 shadow-sm md:p-9">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-[11.5px] font-bold text-emerald-700">
                <MessageCircle className="h-3.5 w-3.5" /> {t("p25.learningNav.consultBadge")}
              </span>
              <h2 className="mt-3 text-2xl font-black tracking-tight text-slate-900 md:text-3xl">
                {t("p25.learningNav.consultTitle")}
              </h2>
              <p className="mt-2 text-[13.5px] leading-relaxed text-slate-600">
                {t("p25.learningNav.consultDesc")}
              </p>
            </div>
            <div className="flex w-full flex-col gap-2 sm:w-auto">
              <Button asChild className="bg-emerald-500 font-bold text-white hover:bg-emerald-400">
                <Link to="/apply">
                  <CalendarCheck className="mr-1.5 h-4 w-4" /> {t("p25.learningNav.consultPersonal")}
                </Link>
              </Button>
              <Button asChild variant="outline" className="border-emerald-300 font-bold text-emerald-700 hover:bg-emerald-50">
                <Link to="/apply">
                  <GraduationCap className="mr-1.5 h-4 w-4" /> {t("p25.learningNav.consultOrg")}
                </Link>
              </Button>
              <span className="flex items-center justify-center gap-1 text-[11px] font-semibold text-slate-400">
                <Users className="h-3.5 w-3.5" /> {t("p25.learningNav.consultNote")}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
