import React, { useState } from "react";
import { Lock, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import PremiumBenefitDialog from "@/components/membership/PremiumBenefitDialog";
import { MEMBERSHIP_LABELS } from "@/lib/membershipAccess";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 프리미엄 잠금 카드. 문구는 번역 키 사용.
 * 잠금 해제 버튼은 결제 페이지가 없으므로 혜택 안내 Dialog를 표시한다.
 * 유료회원에게는 이 카드가 렌더링되지 않아야 한다(호출측에서 membership으로 제어).
 */
export default function PremiumLockCard({ feature, membership }) {
  const [benefitOpen, setBenefitOpen] = useState(false);
  const { t } = useI18n();
  if (!feature) return null;

  return (
    <>
      <div className="relative overflow-hidden rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-white p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
              <Lock className="h-5 w-5" />
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-bold text-white">
              <Sparkles className="h-3 w-3" />
              {t("membership.premium")}
            </span>
          </div>
        </div>

        <h3 className="mt-3 text-base font-bold text-slate-800">{feature.name}</h3>
        <p className="mt-1.5 break-keep text-sm leading-relaxed text-slate-600">
          {feature.benefit}
        </p>

        <Button
          onClick={() => setBenefitOpen(true)}
          className="mt-4 h-11 w-full rounded-xl bg-amber-500 text-sm font-bold text-white hover:bg-amber-600"
        >
          {t("membership.unlock")} · {t("membership.upgrade")}
        </Button>

        {membership && (
          <p className="mt-2 text-center text-xs text-slate-400">
            {t("mypage.memberStatus")}: {MEMBERSHIP_LABELS[membership] || membership}
          </p>
        )}
      </div>

      <PremiumBenefitDialog open={benefitOpen} onClose={() => setBenefitOpen(false)} />
    </>
  );
}