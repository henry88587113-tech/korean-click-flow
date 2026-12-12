import React, { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getAdminPartnerData, reassignPartnerReferral } from "@/services/partnerService";

function formatDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return isNaN(d.getTime()) ? "—" : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function PartnerReferralsTab() {
  const [data, setData] = useState([]);
  const [partners, setPartners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reassignTarget, setReassignTarget] = useState({});
  const [busyId, setBusyId] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const [r1, r2] = await Promise.all([getAdminPartnerData("referrals"), getAdminPartnerData("partners")]);
      setData(r1.referrals || []);
      setPartners(r2.partners || []);
    } catch {} finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const handleReassign = async (id) => {
    const newPid = reassignTarget[id];
    if (!newPid) return;
    setBusyId(id);
    try { await reassignPartnerReferral(id, newPid); await load(); }
    catch {} finally { setBusyId(""); }
  };

  if (loading) return <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>;

  return (
    <div className="overflow-x-auto">
      {data.length === 0 ? (
        <p className="text-sm text-slate-500">추천 귀속 기록이 없습니다.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
              <th className="py-2 px-2">추천받은 사용자</th><th className="py-2 px-2">귀속 파트너</th><th className="py-2 px-2">사용 코드</th>
              <th className="py-2 px-2">상태</th><th className="py-2 px-2">가입일</th><th className="py-2 px-2">귀속 변경</th>
            </tr>
          </thead>
          <tbody>
            {data.map(r => (
              <tr key={r.id} className="border-b border-slate-100">
                <td className="py-2 px-2 font-mono text-xs">{r.owner_user_id?.slice(0, 8)}</td>
                <td className="py-2 px-2 font-mono text-xs">{r.partner_user_id?.slice(0, 8)}</td>
                <td className="py-2 px-2 font-mono text-xs">{r.partner_code}</td>
                <td className="py-2 px-2">
                  <span className={r.status === "active" ? "text-emerald-600" : "text-amber-600"}>{r.status === "active" ? "귀속" : "변경됨"}</span>
                </td>
                <td className="py-2 px-2">{formatDate(r.signup_at)}</td>
                <td className="py-2 px-2">
                  <div className="flex gap-1">
                    <select className="rounded border border-slate-200 px-1 py-0.5 text-xs" value={reassignTarget[r.id] || ""} onChange={e => setReassignTarget({ ...reassignTarget, [r.id]: e.target.value })}>
                      <option value="">파트너 선택</option>
                      {partners.map(p => <option key={p.id} value={p.id}>{p.partner_code} ({p.owner_user_id?.slice(0, 6)})</option>)}
                    </select>
                    <Button size="sm" variant="outline" onClick={() => handleReassign(r.id)} disabled={busyId === r.id || !reassignTarget[r.id]}>변경</Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}