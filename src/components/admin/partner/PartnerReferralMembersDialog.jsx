import React, { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { getAdminPartnerData } from "@/services/partnerService";

function formatDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return isNaN(d.getTime()) ? "—" : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * 파트너관리 탭 "상세보기" Dialog.
 * 특정 파트너의 실제 PartnerReferral 기반 추천회원 목록(이름/이메일/가입일/회원상태).
 * 가입수 카운터가 아닌 실제 레코드 기준.
 */
export default function PartnerReferralMembersDialog({ open, onOpenChange, partner }) {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !partner?.id) return;
    setLoading(true);
    (async () => {
      try {
        const res = await getAdminPartnerData("referral_members", { partner_id: partner.id });
        setMembers(res.referral_members || []);
      } catch { setMembers([]); }
      finally { setLoading(false); }
    })();
  }, [open, partner?.id]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>추천회원 목록 — {partner?.partner_code || ""}</DialogTitle>
          <DialogDescription>
            {partner?.applicant_name || "(이름 없음)"} · 실제 PartnerReferral 기준 {members.length}명
          </DialogDescription>
        </DialogHeader>
        {loading ? (
          <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>
        ) : members.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">추천회원이 없습니다.</p>
        ) : (
          <div className="max-h-[60vh] overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white">
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="py-2 px-2">이름</th>
                  <th className="py-2 px-2">이메일</th>
                  <th className="py-2 px-2">가입일</th>
                  <th className="py-2 px-2">회원상태</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.id} className="border-b border-slate-100">
                    <td className="py-2 px-2 text-slate-800">{m.referred_user_name}</td>
                    <td className="py-2 px-2 text-slate-600">{m.referred_user_email}</td>
                    <td className="py-2 px-2">{formatDate(m.signup_at)}</td>
                    <td className="py-2 px-2">{m.member_status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}