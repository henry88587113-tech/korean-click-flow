import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Lock, Award, BarChart3, Ticket, Target, TrendingUp, IdCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUserProfile } from "@/hooks/useUserProfile";
import { getPricingData } from "@/services/pricingService";
import { MEMBERSHIP_TYPES } from "@/lib/membershipAccess";
import { getMembershipTypeWithExpiry } from "@/lib/premiumUtils";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import PricingPlanCards from "@/components/membership/PricingPlanCards";
import BenefitComparisonTable from "@/components/membership/BenefitComparisonTable";

const BENEFIT_CARDS = [
  { icon: IdCard, titleKey: "premium.benefits.studentCard", descKey: "premium.benefits.studentCardDesc" },
  { icon: Award, titleKey: "premium.benefits.certificate", descKey: "premium.benefits.certificateDesc" },
  { icon: BarChart3, titleKey: "premium.benefits.analysis", descKey: "premium.benefits.analysisDesc" },
  { icon: Ticket, titleKey: "premium.benefits.battleTicket", descKey: "premium.benefits.battleTicketDesc" },
  { icon: Target, titleKey: "premium.benefits.mission", descKey: "premium.benefits.missionDesc" },
  { icon: TrendingUp, titleKey: "premium.benefits.history", descKey: "premium.benefits.historyDesc" },
];

export default function PremiumCheckoutPage() {
  const { t } = useI18n();
  const { profile, profileLoading, accountStatus } = useUserProfile();
  const { user, isAuthenticated } = useAuth();
  const [pricing, setPricing] = useState(null);
  const [pricingLoading, setPricingLoading] = useState(true);
  const [selectedPlan, setSelectedPlan] = useState("12m");
  const [orderSubmitting, setOrderSubmitting] = useState(false);

  // Premium 상태 판정 — premium_expires_at 만료 검증 포함.
  // 관리자 수동 부여와 향후 payment 부여가 동일한 판정 구조를 사용.
  const membershipType = getMembershipTypeWithExpiry({ user, accountStatus, isAuthenticated });
  const isPremium = membershipType === MEMBERSHIP_TYPES.PREMIUM || membershipType === MEMBERSHIP_TYPES.ADMIN;

  // 가격 로딩 — 프로필 로딩 완료를 기다리지 않고 즉시 호출.
  // 프로필이 로드되면 country_code 기준으로 재조회한다.
  // 언어와 가격 그룹은 분리: UI 언어는 I18nContext, 가격은 country_code 기준.
  const countryCode = profile?.country_code || "";
  useEffect(() => {
    let cancelled = false;
    setPricingLoading(true);
    getPricingData(countryCode)
      .then((res) => {
        if (!cancelled) setPricing(res);
      })
      .finally(() => {
        if (!cancelled) setPricingLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [countryCode]);

  const handleCheckout = () => {
    setOrderSubmitting(true);
    // PG 승인 전 — 결제 시스템 준비 중
    setTimeout(() => setOrderSubmitting(false), 800);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-3xl px-4 py-6 md:py-10">
        <Link to="/" className="inline-flex items-center text-sm text-slate-500 hover:text-slate-700">
          <ArrowLeft className="me-1 h-4 w-4" />
          {t("premium.backToHome")}
        </Link>

        {/* 상단 문구 */}
        <div className="mt-6 text-center">
          <h1 className="text-2xl font-bold text-slate-800 md:text-3xl">
            {t("premium.title")}
          </h1>
          <p className="mt-3 text-base text-slate-600 md:text-lg">
            {t("premium.subtitle")}
          </p>
        </div>

        {/* 국가 + 가격 그룹 */}
        <div className="mt-6 rounded-xl border border-slate-200 bg-white px-5 py-4">
          {pricingLoading ? (
            <p className="text-sm text-slate-500">{t("premium.priceLoading")}</p>
          ) : pricing?.ok ? (
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-slate-500">{t("premium.currentTier")}</p>
                <p className="text-lg font-bold text-slate-800">
                  {pricing.tier_name} ({pricing.tier_code})
                </p>
              </div>
              <div className="text-end">
                <p className="text-sm font-medium text-slate-500">{t("premium.currency")}</p>
                <p className="text-lg font-bold text-slate-800">{pricing.currency}</p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-red-500">{t("premium.priceLoadError")}</p>
          )}
        </div>

        {/* 가격 카드 */}
        <div className="mt-6">
          {pricing?.ok && (
            <PricingPlanCards
              plans={pricing.plans}
              currencySymbol={pricing.currency_symbol}
              selectedCode={selectedPlan}
              onSelect={setSelectedPlan}
            />
          )}
        </div>

        {/* 유료혜택 카드 */}
        <div className="mt-8">
          <h2 className="mb-4 text-lg font-bold text-slate-800">{t("premium.benefits.title")}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {BENEFIT_CARDS.map((b) => {
              const Icon = b.icon;
              return (
                <div key={b.titleKey} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50">
                    <Icon className="h-5 w-5 text-blue-600" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-800">{t(b.titleKey)}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{t(b.descKey)}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 비교표 */}
        <div className="mt-8">
          <h2 className="mb-4 text-lg font-bold text-slate-800">{t("premium.compare.title")}</h2>
          <BenefitComparisonTable />
        </div>

        {/* 결제 버튼 */}
        <div className="mt-8">
          {isPremium ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-center">
              <p className="text-sm font-semibold text-emerald-700">
                {t("premium.alreadyPremium")}
              </p>
            </div>
          ) : (
            <Button
              type="button"
              disabled
              className="w-full cursor-not-allowed rounded-xl bg-slate-400 py-6 text-base font-bold text-white"
            >
              <Lock className="me-2 h-5 w-5" />
              {t("premium.paymentPreparing")}
            </Button>
          )}
          <p className="mt-3 text-center text-xs text-slate-400">
            {t("premium.paymentPreparingDesc")}
          </p>
        </div>
      </div>
    </div>
  );
}