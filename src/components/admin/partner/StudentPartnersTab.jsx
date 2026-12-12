import React, { useEffect, useMemo, useState } from "react";
import { Loader2, Eye, Users, UserX, MousePointerClick, UserPlus, Crown, Save } from "lucide-react";
import PartnerEmptyState from "./PartnerEmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getAdminPartnerData, manageStudentPartner } from "@/services/partnerService";
import PartnerReferralMembersDialog from "./PartnerReferralMembersDialog";
import KpiCard from "./KpiCard";
import { PartnerStatusBadge, CountryBadge, CodeBadge } from "./partnerAdminHelpers";

function PartnerDisplayName({ p }) {
  const name = (p.applicant_name || "").trim();
  const email = (p.applicant_email || "").trim();
  const code = (p.partner_code || "").trim();
  const fallback = p.owner_user_id ? String(p.owner_user_id).slice(0, 8) : "—";
  const primary = name || email || code || fallback;
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-blue-600">
        {(primary || "?").charAt(0).toUpperCase()}
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-slate-800">{primary}</p>
        {email ? <p className="truncate text-xs text-slate-500">{email}</p> : null}
      </div>
    </div>
  );
}

export default function StudentPartnersTab() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [rateDraft, setRateDraft] = useState({});
  const [busyId, setBusyId] = useState("");
  const [detailPartner, setDetailPartner] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await getAdminPartnerData("partners");
      setData(res.partners || []);
      const map = {};
      (res.partners || []).forEach((p) => {
        map[p.id] = String(p.commission_rate || 0);
      });
      setRateDraft(map);
    } catch {} finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleAction = async (id, action, extra = {}) => {
    setBusyId(id);
    try {
      await manageStudentPartner(id, action, extra);
      await load();
    } catch {} finally {
      setBusyId("");
    }
  };

  const stats = useMemo(() => {
    const active = data.filter((p) => p.partner_status === "active").length;
    const inactive = data.length - active;
    const clicks = data.reduce((s, p) => s + Number(p.total_clicks || 0), 0);
    const signups = data.reduce((s, p) => s + Number(p.real_referral_count ?? p.total_signups ?? 0), 0);
    const premium = data.reduce((s, p) => s + Number(p.premium_conversions || 0), 0);
    return { active, inactive, clicks, signups, premium };
  }, [data]);

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <KpiCard icon={Users} title="활성 파트너" value={stats.active} tone="emerald" />
        <KpiCard icon={UserX} title="비활성 파트너" value={stats.inactive} tone="slate" />
        <KpiCard icon={MousePointerClick} title="전체 클릭" value={stats.clicks.toLocaleString()} tone="blue" />
        <KpiCard icon={UserPlus} title="전체 가입" value={stats.signups.toLocaleString()} tone="violet" />
        <KpiCard icon={Crown} title="Premium 전환" value={stats.premium.toLocaleString()} tone="amber" />
      </div>

      {data.length === 0 ? (
        <PartnerEmptyState icon={Users} title="등록된 파트너가 없습니다." />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full min-w-[1040px] text-sm">
            <thead className="bg-slate-50/70">
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                <th className="py-3 px-3">파트너</th>
                <th className="py-3 px-3">코드</th>
                <th className="py-3 px-3">국가</th>
                <th className="py-3 px-3">상태</th>
                <th className="py-3 px-3 text-center">클릭</th>
                <th className="py-3 px-3 text-center">가입</th>
                <th className="py-3 px-3 text-center">Premium</th>
                <th className="py-3 px-3">수수료(원)</th>
                <th className="py-3 px-3 text-right">예상 수익</th>
                <th className="py-3 px-3 text-right">관리</th>
              </tr>
            </thead>
            <tbody>
              {data.map((p) => (
                <tr key={p.id} className="border-b border-slate-100 hover:bg-slate-50/40">
                  <td className="py-3 px-3">
                    <PartnerDisplayName p={p} />
                  </td>
                  <td className="py-3 px-3">
                    <CodeBadge code={p.partner_code} />
                  </td>
                  <td className="py-3 px-3">
                    <CountryBadge name={p.country_name} code={p.country_code} />
                  </td>
                  <td className="py-3 px-3">
                    <PartnerStatusBadge status={p.partner_status} />
                  </td>
                  <td className="py-3 px-3 text-center tabular-nums text-slate-700">
                    {Number(p.total_clicks || 0).toLocaleString()}
                  </td>
                  <td className="py-3 px-3 text-center tabular-nums text-slate-700">
                    {Number(p.real_referral_count ?? p.total_signups ?? 0).toLocaleString()}
                  </td>
                  <td className="py-3 px-3 text-center tabular-nums text-slate-700">
                    {Number(p.premium_conversions ?? 0).toLocaleString()}
                  </td>
                  <td className="py-3 px-3">
                    <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-1">
                      <Input
                        type="number"
                        className="h-8 w-24 text-xs"
                        value={rateDraft[p.id] ?? ""}
                        onChange={(e) => setRateDraft((d) => ({ ...d, [p.id]: e.target.value }))}
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 px-2"
                        onClick={() => handleAction(p.id, "update_commission", { commission_rate: Number(rateDraft[p.id]) })}
                        disabled={busyId === p.id}
                      >
                        <Save className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums text-slate-700">
                    {Number(p.estimated_earnings || 0) > 0
                      ? Number(p.estimated_earnings).toLocaleString()
                      : "아직 정산 없음"}
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex justify-end gap-1.5">
                      <Button size="sm" variant="outline" className="h-8" onClick={() => setDetailPartner(p)}>
                        <Eye className="mr-1 h-3.5 w-3.5" />상세
                      </Button>
                      {p.partner_status === "active" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 border-slate-200 text-slate-600 hover:bg-slate-50"
                          onClick={() => handleAction(p.id, "suspend")}
                          disabled={busyId === p.id}
                        >
                          정지
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 border-emerald-200 text-emerald-600 hover:bg-emerald-50"
                          onClick={() => handleAction(p.id, "activate")}
                          disabled={busyId === p.id}
                        >
                          활성화
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <PartnerReferralMembersDialog
        open={!!detailPartner}
        onOpenChange={(o) => {
          if (!o) setDetailPartner(null);
        }}
        partner={detailPartner}
      />
    </div>
  );
}