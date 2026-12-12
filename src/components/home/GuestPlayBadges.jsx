import { Check } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

// 배지 문구는 공식 i18n(homeLanding.badge*)로 표시한다.
const BADGE_KEYS = ["badgeTrial", "badgeFree", "badgeMobile", "badgeInstant"];

export default function GuestPlayBadges({ className = "" }) {
  const { t } = useI18n();
  return (
    <ul className={`flex flex-wrap items-center gap-x-5 gap-y-2 ${className}`}>
      {BADGE_KEYS.map((key) => (
        <li key={key} className="flex items-center gap-1.5 text-sm font-medium text-slate-600">
          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white">
            <Check className="h-3 w-3" strokeWidth={3} />
          </span>
          <span className="break-keep">{t(`homeLanding.${key}`)}</span>
        </li>
      ))}
    </ul>
  );
}