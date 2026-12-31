import React from "react";
import { Link } from "react-router-dom";
import { MessageCircle } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

// 말문클릭은 서비스 고유명(유지), 나머지 문구는 번역 키 사용.
export default function SiteFooter() {
  const { t } = useI18n();

  const SERVICE = [
    { label: t("home.aboutTitle"), to: "/#about" },
    { label: t("home.learningTitle"), to: "/#learning" },
    { label: t("nav.games"), to: "/games" },
    { label: t("notice.title"), to: "/notices" },
    { label: t("payment.planTitle"), to: "/#pricing" },
    { label: t("home.gameIntroTitle"), to: "/#guide" },
  ];

  // 같은 문구가 두 칸에 겹쳐 나오지 않게: 게임 학습 안내는 위 '게임 학습' 칸에만 둔다.
  const SUPPORT_READY = [
    { label: t("support.inquiry"), to: "/support" },
  ];
  const SUPPORT_SOON = [t("home.faqTitle")];

  return (
    <footer className="border-t border-slate-100 bg-white py-12 pb-56 md:pb-12">
      <div className="mx-auto max-w-6xl px-4">
        <div className="grid gap-10 md:grid-cols-4">
          {/* 브랜드 */}
          <div>
            <Link
              to="/"
              className="flex items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white">
                <MessageCircle className="h-5 w-5" />
              </span>
              <span className="text-lg font-bold text-slate-800">
                말문<span className="text-blue-600">클릭</span>
              </span>
            </Link>
            <p className="mt-3 text-sm leading-relaxed text-slate-500">
              {t("home.heroBadge")}
            </p>
          </div>

          {/* 서비스 */}
          <div>
            <p className="text-sm font-bold text-slate-700">{t("nav.games")}</p>
            <ul className="mt-4 space-y-2.5">
              {SERVICE.map((s) => (
                <li key={s.label}>
                  <Link
                    to={s.to}
                    className="rounded text-sm text-slate-500 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                  >
                    {s.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* 지원 */}
          <div>
            <p className="text-sm font-bold text-slate-700">{t("support.title")}</p>
            <ul className="mt-4 space-y-2.5">
              {SUPPORT_READY.map((s) => (
                <li key={s.label}>
                  <Link
                    to={s.to}
                    className="rounded text-sm text-slate-500 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                  >
                    {s.label}
                  </Link>
                </li>
              ))}
              {SUPPORT_SOON.map((s) => (
                <li key={s} className="flex items-center gap-2">
                  <span className="text-sm text-slate-400">{s}</span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
                    {t("game.comingSoon")}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* 정책 */}
          <div>
            <p className="text-sm font-bold text-slate-700">{t("footer.policyTitle")}</p>
            <ul className="mt-4 space-y-2.5">
              <li>
                <Link
                  to="/terms"
                  className="rounded text-sm text-slate-500 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                >
                  {t("auth.termsAgree")}
                </Link>
              </li>
              <li>
                <Link
                  to="/refund-policy"
                  className="rounded text-sm text-slate-500 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                >
                  {t("homeLanding.refundPolicy")}
                </Link>
              </li>
              <li>
                <Link
                  to="/privacy"
                  className="rounded text-sm text-slate-500 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                >
                  {t("auth.privacyAgree")}
                </Link>
              </li>
              {/* 2026-12-28 오픈 리서치(익명 통계 데이터 개방) — 연구자용 안내 정적 페이지 ./research/ */}
              <li>
                <a
                  href="./research/"
                  data-no-i18n
                  translate="no"
                  className="rounded text-sm text-slate-500 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                >
                  For Researchers
                </a>
              </li>
              {/* 2026-12-29 한국어활용전문가(등록민간자격 제2022-005474호) 안내 — 정적 페이지 ./cert/ */}
              <li>
                <a
                  href="./cert/"
                  data-no-i18n
                  translate="no"
                  className="rounded text-sm text-slate-500 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                >
                  🎓 자격증 안내 (2022-005474)
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-slate-100 pt-6 sm:flex-row sm:items-center">
          <p className="text-xs text-slate-400">{t("home.copyright", { year: new Date().getFullYear() })}</p>
        </div>

        {/* 사업자 정보 */}
        <div className="mt-6 border-t border-slate-100 pt-5">
          <div className="flex flex-col gap-1 text-center md:text-left">
            <p className="text-[12px] font-bold leading-relaxed text-slate-500">
              {t("footer.brandLine")}
            </p>
            <p className="text-[12px] font-medium leading-relaxed text-slate-400">
              상호명 링고클릭
              <span className="mx-1.5 text-slate-300"> | </span>
              대표자 강성헌
              <span className="mx-1.5 text-slate-300"> | </span>
              사업자등록번호 537-19-02521
            </p>
            <p className="text-[12px] font-medium leading-relaxed text-slate-400">
              주소 경기도 고양시 덕양구
            </p>
            <p className="text-[12px] font-medium leading-relaxed text-slate-400">
              <span className="whitespace-nowrap">
                {t("footer.contactPhone")}{" "}
                <a
                  href="tel:+821033378858"
                  className="font-semibold text-slate-500 hover:text-blue-600"
                >
                  010-3337-8858
                </a>
              </span>
              <span className="mx-1.5 text-slate-300"> | </span>
              <span className="whitespace-nowrap">
                {t("footer.contactEmail")}{" "}
                <a
                  href="mailto:contact@battlelingo.com"
                  className="break-all font-semibold text-slate-500 hover:text-blue-600"
                >
                  contact@battlelingo.com
                </a>
              </span>
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}