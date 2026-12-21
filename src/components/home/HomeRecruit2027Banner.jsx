import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "@/i18n/I18nContext";
import { computeRecruitCountdown } from "@/lib/recruit2027";

/**
 * 🎓 메인 홈 상단 배너 — 2027년 코리언클릭 국제교육원 학생 모집 (2026-12-21 ~ 2027-01-02)
 * 마감 후에는 자동으로 사라진다.
 */
export default function HomeRecruit2027Banner() {
  const { t } = useI18n();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);
  const cd = useMemo(() => computeRecruitCountdown(now), [now]);
  if (cd.closed) return null;
  const dText = cd.dLabel === "D-DAY" ? t("p12.recruit.dDay") : cd.dLabel;

  return (
    <section
      data-testid="home-recruit-2027-banner"
      className="bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400 px-4 py-3 text-white"
    >
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-2 text-center md:flex-row md:justify-between md:text-left">
        <div className="min-w-0">
          <p className="text-[11px] font-black tracking-wide text-white/90">{t("p12.recruit.homeBannerBadge")}</p>
          <p className="mt-0.5 break-keep text-base font-black leading-snug md:text-lg">🎓 {t("p12.recruit.homeBannerTitle")}</p>
          <p className="mt-0.5 hidden break-keep text-xs font-semibold text-white/90 sm:block">{t("p12.recruit.homeBannerDesc")}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="rounded-full bg-black/25 px-3 py-1.5 text-sm font-black shadow" data-testid="home-recruit-dday">
            ⏰ {dText} · 2026-12-21 ~ 2027-01-02
          </span>
          <Link
            to="/recruit-2027"
            data-testid="home-recruit-cta"
            className="whitespace-nowrap rounded-2xl bg-white px-4 py-2.5 text-sm font-black text-orange-700 shadow-md transition hover:-translate-y-0.5"
          >
            {t("p12.recruit.homeBannerCta")}
          </Link>
        </div>
      </div>
    </section>
  );
}
