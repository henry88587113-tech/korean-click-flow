import React, { useState } from "react";
import PremiumGrantPanel from "@/components/admin/membership/PremiumGrantPanel";
import PricingTierPanel from "@/components/admin/membership/PricingTierPanel";
import { useI18n } from "@/i18n/I18nContext";

export default function MembershipManagementSection() {
  const { t } = useI18n();
  const [tab, setTab] = useState("grant");

  const TABS = [
    { key: "grant", label: t("premium.admin.tabGrant") },
    { key: "pricing", label: t("premium.admin.tabPricing") },
  ];

  return (
    <div className="space-y-4">
      <div className="flex gap-2 rounded-xl bg-slate-100 p-1">
        {TABS.map((tabItem) => (
          <button
            key={tabItem.key}
            type="button"
            onClick={() => setTab(tabItem.key)}
            className={`flex-1 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              tab === tabItem.key ? "bg-white text-blue-700 shadow-sm" : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {tabItem.label}
          </button>
        ))}
      </div>

      {tab === "grant" && <PremiumGrantPanel />}
      {tab === "pricing" && <PricingTierPanel />}
    </div>
  );
}