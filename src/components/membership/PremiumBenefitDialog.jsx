import React from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { X, Sparkles, Check } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 프리미엄 혜택 안내 Dialog. 결제 페이지가 아직 완성되지 않았으므로 혜택 안내만 표시.
 * 실제 결제 경로가 생기면 버튼을 연결한다.
 */
export default function PremiumBenefitDialog({ open, onClose }) {
  const navigate = useNavigate();
  const { t } = useI18n();
  if (!open) return null;

  const BENEFITS = [
    t("mypage.summary") + " · " + t("mypage.stats"),
    t("mypage.allRecords"),
    t("certificate.detailReport") + " · PDF",
    t("certificate.title") + " · " + t("certificate.issuable"),
    t("studentCard.title") + " · " + t("membership.premium"),
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-md flex-col overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
              <Sparkles className="h-5 w-5" />
            </span>
            <h2 className="text-lg font-bold text-slate-800">{t("membership.benefits")}</h2>
          </div>
          <button
            onClick={onClose}
            aria-label={t("common.close")}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-3 break-keep text-sm leading-relaxed text-slate-600">
          {t("membership.premiumFeatureDesc")}
        </p>

        <ul className="mt-4 space-y-2.5">
          {BENEFITS.map((b) => (
            <li key={b} className="flex items-start gap-2 text-sm text-slate-700">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                <Check className="h-3.5 w-3.5" />
              </span>
              <span className="break-keep">{b}</span>
            </li>
          ))}
        </ul>

        <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-700">
          {t("membership.paymentGuide")} — {t("game.comingSoon")}. {t("studentCard.title")}·{t("certificate.title")} {t("membership.premiumRequired")}.
        </div>

        <div className="mt-5 flex flex-col gap-2">
          <Button
            onClick={() => {
              onClose();
              navigate("/my-learning");
            }}
            className="h-12 w-full rounded-xl bg-amber-500 text-base font-bold text-white hover:bg-amber-600"
          >
            {t("nav.mypage")}
          </Button>
          <Button
            onClick={onClose}
            variant="ghost"
            className="h-11 w-full rounded-xl text-slate-500 hover:bg-slate-100"
          >
            {t("common.close")}
          </Button>
        </div>
      </div>
    </div>
  );
}