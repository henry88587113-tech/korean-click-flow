import React, { useEffect, useState } from "react";
import { Loader2, ChevronDown, ChevronRight, Users } from "lucide-react";
import { getAdminPartnerData } from "@/services/partnerService";
import { CodeBadge, CountryBadge, formatDate } from "./partnerAdminHelpers";
import PartnerEmptyState from "./PartnerEmptyState";

/**
 * 추천회원관리 탭(본사 관리자 전용).
 * 전체 PartnerReferral 기반 추천회원 목록. 내부 user id는 기본 목록에서 숨기고
 * 행 확장(상세보기)에서만 노출한다. 조회 로직/데이터 필드 변경 없음.
 */
function MemberStatusBadge({ status }) {
  const s = String(status || "").toLowerCase();
  const map = {
    premium: "bg-amber-50 text-amber-700 border-amber-200",
    free: "bg-slate-50 text-slate-600 border-slate-200",
    expired: "bg-rose-50 text-rose-700 border-rose-200",
  };
  const cls = map[s] || "bg-slate-50 text-slate-600 border-slate-200";
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}>
      {status || "—"}
    </span>
  );
}

function PremiumStatusBadge({ label }) {
  const s = String(label || "").toLowerCase();
  const cls =
    s.includes("premium") || s === "유료"
      ? "bg-amber-50 text-amber-700 border-amber-200"
      : s.includes("만료") || s.includes("expired")
      ? "bg-rose-50 text-rose-700 border-rose-200"
      : "bg-slate-50 text-slate-600 border-slate-200";
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}>
      {label || "—"}
    </span>
  );
}

export default function PartnerReferralMembersTab() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState({});

  const load = async () => {
    setLoading(true);
    try {
      const res = await getAdminPartnerData("referral_members");
      setData(res.referral_members || []);
    } catch {} finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Users className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-slate-900">추천회원 관리</h3>
            <p className="text-xs text-slate-500">추천으로 가입한 전체 회원과 귀속 Partner</p>
          </div>
        </div>
        <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600">
          총 {data.length.toLocaleString()}명
        </span>
      </div>

      {data.length === 0 ? (
        <PartnerEmptyState
          icon={Users}
          title="추천회원 기록이 없습니다."
          sub="파트너 추천으로 가입한 회원이 발생하면 여기에 표시됩니다."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-slate-50/70">
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                <th className="w-10 py-3 px-3"></th>
                <th className="py-3 px-3">추천회원</th>
                <th className="py-3 px-3">귀속 Partner</th>
                <th className="py-3 px-3">Partner Code</th>
                <th className="py-3 px-3">국가</th>
                <th className="py-3 px-3">가입일</th>
                <th className="py-3 px-3">회원상태</th>
                <th className="py-3 px-3">Premium</th>
              </tr>
            </thead>
            <tbody>
              {data.map((m) => {
                const open = !!expanded[m.id];
                return (
                  <React.Fragment key={m.id}>
                    <tr className="border-b border-slate-100 hover:bg-slate-50/40">
                      <td className="py-3 px-3">
                        <button
                          onClick={() => setExpanded((e) => ({ ...e, [m.id]: !open }))}
                          className="text-slate-400 hover:text-slate-600"
                          aria-label="상세 펼치기"
                        >
                          {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        </button>
                      </td>
                      <td className="py-3 px-3">
                        <p className="text-sm font-semibold text-slate-800">{m.referred_user_name || "—"}</p>
                        <p className="truncate text-xs text-slate-500">{m.referred_user_email || "—"}</p>
                      </td>
                      <td className="py-3 px-3 text-slate-700">{m.partner_name || "—"}</td>
                      <td className="py-3 px-3"><CodeBadge code={m.partner_code} /></td>
                      <td className="py-3 px-3"><CountryBadge name={m.country} /></td>
                      <td className="py-3 px-3 text-xs text-slate-500">{formatDate(m.signup_at)}</td>
                      <td className="py-3 px-3"><MemberStatusBadge status={m.member_status} /></td>
                      <td className="py-3 px-3"><PremiumStatusBadge label={m.premium_status_label} /></td>
                    </tr>
                    {open && (
                      <tr className="bg-slate-50/50">
                        <td colSpan={8} className="px-6 py-3 text-xs text-slate-500">
                          <div className="flex flex-wrap gap-x-6 gap-y-1">
                            <span>내부 User ID: <span className="font-mono">{m.owner_user_id || "—"}</span></span>
                            <span>귀속 상태: {m.referral_status === "active" ? "귀속" : "변경됨"}</span>
                            <span>Lock: {m.locked ? "잠김" : "—"}</span>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}