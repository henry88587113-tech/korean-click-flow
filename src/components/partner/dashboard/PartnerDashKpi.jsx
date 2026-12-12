import React from "react";
import { MousePointerClick, UserPlus, Crown, Percent } from "lucide-react";
import DashKpiCard from "./DashKpiCard";
import { useI18n } from "@/i18n/I18nContext";

export default function PartnerDashKpi({ values }) {
  const { t } = useI18n();
  const { clicksTotal, totalReferrals, premiumMembers, conversion } = values;
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <DashKpiCard
        icon={MousePointerClick}
        title={t("partner.kpiClicks")}
        value={Number(clicksTotal || 0).toLocaleString()}
        sub={t("partner.kpiClicksSub")}
        tone="blue"
      />
      <DashKpiCard
        icon={UserPlus}
        title={t("partner.kpiSignups")}
        value={Number(totalReferrals || 0).toLocaleString()}
        sub={t("partner.kpiSignupsSub")}
        tone="violet"
      />
      <DashKpiCard
        icon={Crown}
        title={t("partner.kpiPremium")}
        value={Number(premiumMembers || 0).toLocaleString()}
        sub={t("partner.kpiPremiumSub")}
        tone="amber"
      />
      <DashKpiCard
        icon={Percent}
        title={t("partner.kpiConversion")}
        value={`${Number(conversion || 0)}%`}
        sub={t("partner.kpiConversionSub")}
        tone="emerald"
      />
    </div>
  );
}