import React from "react";
import { Globe, Lock, Crown } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

// 교재 접근 권한 badge — access_type별 색상/아이콘만 다르고 구조는 동일.
const BADGE_CONFIG = {
  public: {
    key: "p2.textbooks.accessPublic",
    icon: Globe,
    className: "bg-emerald-50 text-emerald-700",
  },
  member: {
    key: "p2.textbooks.accessMember",
    icon: Lock,
    className: "bg-blue-50 text-blue-700",
  },
  premium: {
    key: "p2.textbooks.accessPremium",
    icon: Crown,
    className: "bg-amber-50 text-amber-700",
  },
};

export default function TextbookAccessBadge({ accessType }) {
  const { t } = useI18n();
  const config = BADGE_CONFIG[accessType] || BADGE_CONFIG.public;
  const Icon = config.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${config.className}`}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      {t(config.key)}
    </span>
  );
}