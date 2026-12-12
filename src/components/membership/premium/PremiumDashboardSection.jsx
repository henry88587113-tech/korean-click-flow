import React, { useMemo } from "react";
import { Loader2 } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import { useUserProfile } from "@/hooks/useUserProfile";
import { useStudentCardEligibility } from "@/hooks/useStudentCardEligibility";
import { useMyCertificates } from "@/hooks/useMyCertificates";
import { getPremiumRemainingDays } from "@/lib/premiumUtils";
import PremiumPeriodCard from "./PremiumPeriodCard";
import StudentCardProgressCard from "./StudentCardProgressCard";
import CertificateProgressCard from "./CertificateProgressCard";
import NextGoalCard from "./NextGoalCard";
import PremiumBenefitCards from "./PremiumBenefitCards";

/**
 * Premium 회원 전용 대시보드 섹션.
 * 기존 MyPage를 수정하지 않고 신규 컴포넌트로 구성한다.
 * 모든 데이터는 기존 훅(useUserProfile / useStudentCardEligibility / useMyCertificates)을
 * READ ONLY로 읽어 표시만 한다. 발급/채점/랭킹 로직은 전혀 수정하지 않는다.
 */
export default function PremiumDashboardSection() {
  const { t } = useI18n();
  const { accountStatus } = useUserProfile();
  const cardState = useStudentCardEligibility();
  const certState = useMyCertificates();

  const premiumRemainingDays = useMemo(
    () => getPremiumRemainingDays(accountStatus),
    [accountStatus]
  );

  const cardIssued = cardState?.data?.card?.status === "active";
  const certIssued = certState?.data?.templates?.some((tp) => tp.eligibilityStatus === "issued");

  const loading = cardState.loading || certState.loading;

  return (
    <div className="space-y-4">
      {/* 헤더 */}
      <div>
        <h2 className="text-lg font-bold text-slate-800">{t("premium.dashboard.title")}</h2>
        <p className="mt-0.5 text-sm text-slate-500">{t("premium.dashboard.subtitle")}</p>
      </div>

      {loading && (
        <div className="flex items-center justify-center py-6">
          <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
        </div>
      )}

      {/* Premium 기간 카드 */}
      <PremiumPeriodCard accountStatus={accountStatus} />

      {/* 진행률 카드 그리드 */}
      <div className="grid gap-4 md:grid-cols-3">
        <StudentCardProgressCard
          eligibility={cardState?.data?.eligibility}
          issued={cardIssued}
        />
        <CertificateProgressCard
          templates={certState?.data?.templates}
          premiumRemainingDays={premiumRemainingDays === Infinity ? null : premiumRemainingDays}
        />
        <NextGoalCard
          eligibility={cardState?.data?.eligibility}
          templates={certState?.data?.templates}
        />
      </div>

      {/* 혜택 카드 */}
      <div>
        <PremiumBenefitCards />
      </div>
    </div>
  );
}