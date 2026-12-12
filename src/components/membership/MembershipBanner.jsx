import React from "react";
import { Sparkles, UserCircle2, Gift, Crown } from "lucide-react";
import { MEMBERSHIP_TYPES } from "@/lib/membershipAccess";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 회원 유형별 상단 안내 배너. 문구는 번역 키 사용.
 * 말문클릭은 서비스 고유명으로 문구에 직접 포함해도 무방하다.
 */
export default function MembershipBanner({ membership, profileComplete = true, guestRemaining = null, guestCompleted = null }) {
  const { t } = useI18n();
  let icon;
  let title;
  let desc;
  let tone;

  switch (membership) {
    case MEMBERSHIP_TYPES.GUEST:
      icon = <Gift className="h-5 w-5" />;
      title = t("guest.badge") + " 5";
      desc = t("guest.trialEndedDesc");
      tone = "bg-slate-100 text-slate-700 border-slate-200";
      break;
    case MEMBERSHIP_TYPES.PREMIUM:
      icon = <Crown className="h-5 w-5" />;
      title = t("membership.premium");
      desc = t("membership.premiumFeatureDesc");
      tone = "bg-amber-50 text-amber-800 border-amber-200";
      break;
    case MEMBERSHIP_TYPES.FREE_EDUCATION:
      icon = <Sparkles className="h-5 w-5" />;
      title = t("membership.freeEducation");
      desc = t("membership.freeEducationApproved");
      tone = "bg-emerald-50 text-emerald-800 border-emerald-200";
      break;
    case MEMBERSHIP_TYPES.ADMIN:
      icon = <Crown className="h-5 w-5" />;
      title = t("nav.admin");
      desc = t("membership.available");
      tone = "bg-slate-100 text-slate-700 border-slate-200";
      break;
    case MEMBERSHIP_TYPES.FREE:
    default:
      if (!profileComplete) {
        icon = <UserCircle2 className="h-5 w-5" />;
        title = t("profile.incompleteTitle");
        desc = t("profile.incompleteDesc");
        tone = "bg-blue-50 text-blue-800 border-blue-200";
      } else {
        icon = <Sparkles className="h-5 w-5" />;
        title = t("membership.free");
        desc = t("membership.available");
        tone = "bg-slate-100 text-slate-700 border-slate-200";
      }
      break;
  }

  return (
    <div className={`flex items-start gap-3 rounded-2xl border px-4 py-3 ${tone}`}>
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/70">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold">{title}</p>
        <p className="mt-0.5 break-keep text-xs leading-relaxed opacity-90">{desc}</p>
        {membership === MEMBERSHIP_TYPES.GUEST && guestCompleted !== null && guestRemaining !== null && (
          <p className="mt-1 text-xs font-semibold">
            {t("guest.usedPlays", { count: guestCompleted })} · {t("guest.remainingPlays", { count: guestRemaining })}
          </p>
        )}
      </div>
    </div>
  );
}