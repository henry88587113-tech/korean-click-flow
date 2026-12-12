import React, { useEffect, useMemo, useState } from "react";
import { Loader2, Users, MousePointerClick, UserPlus, Crown, Percent, Globe } from "lucide-react";
import PartnerEmptyState from "./PartnerEmptyState";
import { getAdminPartnerData } from "@/services/partnerService";
import KpiCard from "./KpiCard";
import { CountryBadge } from "./partnerAdminHelpers";

export default function PartnerCountryStatsTab() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await getAdminPartnerData("country_stats");
        setData(res.country_stats || []);
      } catch {} finally {
        setLoading(false);
      }
    })();
  }, []);

  const stats = useMemo(() => {
    const partners = data.reduce((s, c) => s + Number(c.partners || 0), 0);
    const clicks = data.reduce((s, c) => s + Number(c.clicks || 0), 0);
    const signups = data.reduce((s, c) => s + Number(c.signups || 0), 0);
    const conversion = clicks > 0 ? Math.round((signups / clicks) * 1000) / 10 : 0;
    return { partners, clicks, signups, conversion };
  }, [data]);

  const maxClicks = useMemo(() => Math.max(1, ...data.map((c) => Number(c.clicks || 0))), [data]);

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <PartnerEmptyState icon={Globe} title="아직 집계된 데이터가 없습니다." sub="파트너 활동이 시작되면 국가별 성과가 여기에 표시됩니다." />
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <KpiCard icon={Users} title="총 파트너" value={stats.partners.toLocaleString()} tone="blue" />
        <KpiCard icon={MousePointerClick} title="총 클릭" value={stats.clicks.toLocaleString()} tone="violet" />
        <KpiCard icon={UserPlus} title="총 가입" value={stats.signups.toLocaleString()} tone="emerald" />
        <KpiCard icon={Crown} title="Premium 전환" value="—" sub="국가별 집계 미제공" tone="slate" />
        <KpiCard icon={Percent} title="가입 전환율" value={`${stats.conversion}%`} sub="가입 / 클릭" tone="amber" />
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-slate-50/70">
            <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
              <th className="py-3 px-3">국가</th>
              <th className="py-3 px-3 text-center">파트너 수</th>
              <th className="py-3 px-3 w-[40%]">클릭 분포</th>
              <th className="py-3 px-3 text-center">클릭 수</th>
              <th className="py-3 px-3 text-center">가입 수</th>
            </tr>
          </thead>
          <tbody>
            {data.map((c, i) => {
              const clicks = Number(c.clicks || 0);
              const pct = Math.round((clicks / maxClicks) * 100);
              return (
                <tr key={i} className="border-b border-slate-100 hover:bg-slate-50/40">
                  <td className="py-3 px-3">
                    <CountryBadge name={c.country_name} code={c.country_code} />
                  </td>
                  <td className="py-3 px-3 text-center tabular-nums text-slate-700">
                    {Number(c.partners || 0).toLocaleString()}
                  </td>
                  <td className="py-3 px-3">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-blue-500" style={{ width: `${pct}%` }} />
                    </div>
                  </td>
                  <td className="py-3 px-3 text-center tabular-nums text-slate-700">{clicks.toLocaleString()}</td>
                  <td className="py-3 px-3 text-center tabular-nums text-slate-700">
                    {Number(c.signups || 0).toLocaleString()}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}