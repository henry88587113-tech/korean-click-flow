import React from "react";
import { Wallet, Info } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 수익 안내 카드. 실결제/정산 연동 전이므로 금액 계산·가짜 수익 생성 금지.
 * 운영 정책 기반 확정 안내만 표시.
 */
export default function PartnerRevenueCard() {
  const { t } = useI18n();
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <Wallet className="h-5 w-5" />
          </span>
          <h3 className="text-sm font-bold text-slate-900">{t("partner.dashRevenueTitle")}</h3>
        </div>
        <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
          {t("partner.dashRevenueStatus")}
        </span>
      </div>
      <div className="mt-4 flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-3">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
        <div className="text-xs leading-5 text-slate-600">
          <p>{t("partner.revenueConfirm")}</p>
          <p className="mt-1 text-slate-400">{t("partner.refundNote")}</p>
        </div>
      </div>
    </div>
  );
}