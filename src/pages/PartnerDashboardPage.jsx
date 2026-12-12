import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getPartnerDashboard, buildPartnerLink } from "@/services/partnerService";
import { useI18n } from "@/i18n/I18nContext";
import PartnerDashHero from "@/components/partner/dashboard/PartnerDashHero";
import PartnerDashKpi from "@/components/partner/dashboard/PartnerDashKpi";
import PartnerLinkCard from "@/components/partner/dashboard/PartnerLinkCard";
import PartnerQrCard from "@/components/partner/dashboard/PartnerQrCard";
import PartnerShareButtons from "@/components/partner/PartnerShareButtons";
import PartnerFunnel from "@/components/partner/dashboard/PartnerFunnel";
import PartnerRecentReferrals from "@/components/partner/dashboard/PartnerRecentReferrals";
import PartnerSevenDayChart from "@/components/partner/dashboard/PartnerSevenDayChart";
import PartnerRevenueCard from "@/components/partner/dashboard/PartnerRevenueCard";
import PartnerHowTo from "@/components/partner/dashboard/PartnerHowTo";

export default function PartnerDashboardPage() {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      setData(await getPartnerDashboard());
    } catch (e) {
      setError(e?.message || "");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const partnerCode = data?.partner?.partner_code || "";
  const link = useMemo(() => (partnerCode ? buildPartnerLink(partnerCode) : ""), [partnerCode]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }
  if (error) {
    return <div className="min-h-screen px-4 py-10 text-center text-red-600">{error}</div>;
  }
  if (!data?.is_partner) {
    return (
      <div className="min-h-screen bg-slate-50 px-4 py-10">
        <div className="mx-auto max-w-xl text-center">
          <h1 className="text-2xl font-bold text-slate-800">{t("partner.dashboard")}</h1>
          <p className="mt-3 text-sm text-slate-600">{t("partner.dashNotPartner")}</p>
          <Link to="/partner/apply" className="mt-6 inline-block">
            <Button>{t("partner.joinCta")}</Button>
          </Link>
        </div>
      </div>
    );
  }
  if (data.partner.partner_status === "suspended") {
    return (
      <div className="min-h-screen bg-slate-50 px-4 py-10">
        <div className="mx-auto max-w-xl text-center">
          <h1 className="text-2xl font-bold text-slate-800">{t("partner.dashboard")}</h1>
          <p className="mt-3 text-sm text-red-600">{t("partner.dashSuspendedMsg")}</p>
        </div>
      </div>
    );
  }

  // 기존 getPartnerDashboard 응답만으로 클라이언트 산출 (백엔드 미수정)
  const s = data.stats;
  const referrals = Array.isArray(data.referrals) ? data.referrals : [];
  const totalReferrals = referrals.length;
  const premiumMembers = Number(s.paid_members || 0);
  const clicksTotal = Number(s.clicks_total || 0);
  const conversion = clicksTotal > 0 ? Math.round((totalReferrals / clicksTotal) * 1000) / 10 : 0;

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto max-w-4xl space-y-5">
        <PartnerDashHero partner={data.partner} />

        <PartnerDashKpi values={{ clicksTotal, totalReferrals, premiumMembers, conversion }} />

        <PartnerLinkCard link={link} />

        <div className="grid gap-4 lg:grid-cols-2">
          <PartnerShareButtons link={link} />
          <PartnerQrCard link={link} partnerCode={partnerCode} />
        </div>

        <PartnerFunnel clicks={clicksTotal} signups={totalReferrals} premium={premiumMembers} />

        <PartnerRecentReferrals referrals={referrals} />

        <PartnerSevenDayChart referrals={referrals} />

        <PartnerRevenueCard />

        <PartnerHowTo />

        <div className="pt-2">
          <Link to="/" className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline">
            <ArrowLeft className="h-4 w-4" /> {t("partner.backHome")}
          </Link>
        </div>
      </div>
    </div>
  );
}