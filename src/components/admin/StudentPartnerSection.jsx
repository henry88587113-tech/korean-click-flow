import React, { useEffect, useMemo, useState } from "react";
import { Users, ClipboardList, MousePointerClick, UserPlus, Crown, Loader2, Handshake } from "lucide-react";
import KpiCard from "./partner/KpiCard";
import PartnerApplicationsTab from "./partner/PartnerApplicationsTab";
import StudentPartnersTab from "./partner/StudentPartnersTab";
import PartnerLinkManagementTab from "./partner/PartnerLinkManagementTab";
import PartnerReferralMembersTab from "./partner/PartnerReferralMembersTab";
import PartnerCountryStatsTab from "./partner/PartnerCountryStatsTab";
import { getAdminPartnerData } from "@/services/partnerService";

const TABS = [
  { key: "applications", label: "신청관리" },
  { key: "partners", label: "파트너관리" },
  { key: "referrals", label: "링크관리" },
  { key: "referral_members", label: "추천회원관리" },
  { key: "country", label: "국가별통계" },
];

export default function StudentPartnerSection() {
  const [tab, setTab] = useState("applications");
  const [partners, setPartners] = useState([]);
  const [applications, setApplications] = useState([]);
  const [kpiLoading, setKpiLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [pRes, aRes] = await Promise.all([
          getAdminPartnerData("partners"),
          getAdminPartnerData("applications", { status: "all" }),
        ]);
        setPartners(pRes.partners || []);
        setApplications(aRes.applications || []);
      } catch {} finally {
        setKpiLoading(false);
      }
    })();
  }, []);

  const summary = useMemo(() => {
    const total = partners.length;
    const active = partners.filter((p) => p.partner_status === "active").length;
    const inactive = total - active;
    const pending = applications.filter((a) => a.status === "pending").length;
    const totalClicks = partners.reduce((s, p) => s + Number(p.total_clicks || 0), 0);
    const totalSignups = partners.reduce(
      (s, p) => s + Number(p.real_referral_count ?? p.total_signups ?? 0),
      0
    );
    const premium = partners.reduce((s, p) => s + Number(p.premium_conversions || 0), 0);
    return { total, active, inactive, pending, totalClicks, totalSignups, premium };
  }, [partners, applications]);

  return (
    <div className="space-y-5">
      <div className="overflow-hidden rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50 via-white to-violet-50 p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white">
            <Handshake className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-xl font-bold text-slate-900">Student Partner</h2>
            <p className="mt-0.5 text-sm text-slate-500">파트너 신청과 운영 현황을 한눈에 관리하세요.</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {kpiLoading ? (
          <div className="col-span-full flex justify-center py-4">
            <Loader2 className="h-5 w-5 animate-spin text-slate-300" />
          </div>
        ) : (
          <>
            <KpiCard icon={Users} title="총 파트너" value={summary.total} sub={`활성 ${summary.active} · 비활성 ${summary.inactive}`} tone="blue" />
            <KpiCard icon={ClipboardList} title="대기 신청" value={summary.pending} sub="승인 대기 중" tone="amber" />
            <KpiCard icon={MousePointerClick} title="총 클릭" value={summary.totalClicks.toLocaleString()} sub="추천 링크 클릭 합계" tone="violet" />
            <KpiCard icon={UserPlus} title="가입 수" value={summary.totalSignups.toLocaleString()} sub="추천 가입 합계" tone="emerald" />
            <KpiCard icon={Crown} title="Premium 전환" value={summary.premium.toLocaleString()} sub="유료 전환 합계" tone="slate" />
          </>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex min-w-max border-b border-slate-100">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`-mb-px whitespace-nowrap border-b-2 px-4 py-3 text-sm transition ${
                tab === t.key
                  ? "border-blue-600 font-semibold text-blue-600"
                  : "border-transparent text-slate-500 hover:bg-slate-50 hover:text-slate-700"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        {tab === "applications" && <PartnerApplicationsTab />}
        {tab === "partners" && <StudentPartnersTab />}
        {tab === "referrals" && <PartnerLinkManagementTab />}
        {tab === "referral_members" && <PartnerReferralMembersTab />}
        {tab === "country" && <PartnerCountryStatsTab />}
      </div>
    </div>
  );
}