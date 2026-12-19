import React from "react";
import { Sparkles } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

/**
 * Home3dTownSection — 메인 화면에 새로 추가한 '말문클릭 3D 한국어 타운' 소개 배너.
 *  · 1차 버튼: 말문클릭 3D 한국어 타운(실사 카페 3D 방탈출)으로 새 탭 이동
 *  · 보조 링크: PLAY ON 3D 전체 허브(독도·영고학원·한겨레중 등)로 새 탭 이동
 *  문구는 p9.home.* i18n 키를 쓴다(10개 언어).
 */
const CAFE_URL = "https://henry88587113-tech.github.io/malmun-3d-town/";
const HUB_URL = "https://henry88587113-tech.github.io/playon-3d/";

export default function Home3dTownSection() {
  const { t } = useI18n();

  return (
    <section
      className="relative overflow-hidden bg-white py-10 md:py-14"
      data-testid="home-3d-town-section"
    >
      <div className="mx-auto max-w-6xl px-4">
        <div className="grid overflow-hidden rounded-3xl border border-amber-200/80 bg-gradient-to-br from-amber-50 via-orange-50/60 to-indigo-50/70 shadow-lg shadow-indigo-900/5 lg:grid-cols-[1.02fr_0.98fr]">
          {/* 왼쪽: 카피 + 버튼 */}
          <div className="flex flex-col justify-center p-6 sm:p-8 lg:p-10">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-amber-500 px-3 py-1 text-[11.5px] font-extrabold text-white shadow-sm">
              <Sparkles className="h-3.5 w-3.5" /> {t("p9.home.badge")}
            </span>
            <h2 className="mt-3 break-keep text-2xl font-extrabold text-slate-900 md:text-3xl">
              {t("p9.home.title")}
            </h2>
            <p className="mt-2 break-keep text-sm leading-relaxed text-slate-600 md:text-[15px]">
              {t("p9.home.desc")}
            </p>

            <div className="mt-4 flex flex-wrap gap-1.5">
              {["chip1", "chip2", "chip3"].map((k) => (
                <span
                  key={k}
                  className="inline-flex items-center rounded-full border border-amber-200/70 bg-white/80 px-2.5 py-1 text-[11px] font-bold text-amber-900"
                >
                  {t(`p9.home.${k}`)}
                </span>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <a
                href={CAFE_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="home-3d-town-cafe-cta"
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-3 text-[14.5px] font-extrabold text-white shadow-lg shadow-orange-500/25 transition hover:-translate-y-0.5 hover:brightness-105"
              >
                {t("p9.home.ctaCafe")}
              </a>
              <a
                href={HUB_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="home-3d-town-hub-link"
                className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-indigo-200 bg-white px-4 py-3 text-[13.5px] font-extrabold text-indigo-700 transition hover:bg-indigo-50"
              >
                {t("p9.home.ctaHub")}
              </a>
            </div>
          </div>

          {/* 오른쪽: 실제 카페 3D 캡처 */}
          <div className="relative min-h-[220px] sm:min-h-[280px] lg:min-h-[340px]">
            <img
              src={`${import.meta.env.BASE_URL}3d/malmun-3d-town-cafe.jpg`}
              alt={t("p9.home.alt")}
              className="absolute inset-0 h-full w-full object-cover"
              loading="lazy"
              draggable="false"
            />
            <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-2.5 py-1 text-[10.5px] font-black text-white shadow">
              <span className="h-1.5 w-1.5 rounded-full bg-white" /> LIVE
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
