import React, { useState } from "react";
import { Eye, Users, Crown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { formatDate, maskEmail } from "./dashboardUtils";
import { useI18n } from "@/i18n/I18nContext";

function PremiumBadge({ status }) {
  const { t } = useI18n();
  if (status === "premium") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
        <Crown className="h-3 w-3" /> {t("partner.badgePremium")}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-500">
      {t("partner.badgeFree")}
    </span>
  );
}

function Row({ r }) {
  return (
    <tr className="border-b border-slate-100">
      <td className="py-2.5 px-2 text-sm text-slate-700">{r.referred_user_name || "—"}</td>
      <td className="py-2.5 px-2 text-xs text-slate-500">{maskEmail(r.referred_user_email)}</td>
      <td className="py-2.5 px-2 text-xs text-slate-500">{formatDate(r.signup_at)}</td>
      <td className="py-2.5 px-2"><PremiumBadge status={r.premium_status} /></td>
    </tr>
  );
}

function THead() {
  const { t } = useI18n();
  return (
    <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
      <th className="py-2 px-2">{t("partner.colMember")}</th>
      <th className="py-2 px-2">Email</th>
      <th className="py-2 px-2">{t("partner.colSignupDate")}</th>
      <th className="py-2 px-2">{t("partner.colPremium")}</th>
    </tr>
  );
}

export default function PartnerRecentReferrals({ referrals }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const sorted = [...(Array.isArray(referrals) ? referrals : [])].sort(
    (a, b) => new Date(b.signup_at || 0) - new Date(a.signup_at || 0)
  );
  const recent5 = sorted.slice(0, 5);

  if (recent5.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-bold text-slate-900">{t("partner.dashRecentTitle")}</h3>
        <div className="mt-4 flex flex-col items-center gap-1 py-6 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <Users className="h-6 w-6" />
          </span>
          <p className="mt-2 text-sm text-slate-500">{t("partner.dashRecentEmpty")}</p>
          <p className="mt-1 text-xs text-slate-400">{t("partner.dashRecentEmptySub")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-slate-900">{t("partner.dashRecentTitle")}</h3>
        <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
          <Eye className="mr-1 h-4 w-4" /> {t("partner.dashViewAll")}
        </Button>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-sm">
          <thead><THead /></thead>
          <tbody>{recent5.map((r, i) => <Row key={i} r={r} />)}</tbody>
        </table>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("partner.dashAllReferrals")}</DialogTitle>
            <DialogDescription>{t("partner.dashTotalCountFmt", { count: sorted.length })}</DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white"><THead /></thead>
              <tbody>{sorted.map((r, i) => <Row key={i} r={r} />)}</tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}