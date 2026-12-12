import React from "react";
import { Link } from "react-router-dom";
import { IdCard, Award, Trophy, BarChart3, BookOpen, Target } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n/I18nContext";

const BENEFIT_LINKS = [
  { key: "studentCard", icon: IdCard, to: "/my-learning?tab=achievements", color: "bg-blue-50 text-blue-600" },
  { key: "certificate", icon: Award, to: "/my-learning?tab=achievements", color: "bg-emerald-50 text-emerald-600" },
  { key: "battleLingo", icon: Trophy, to: "/games", color: "bg-amber-50 text-amber-600" },
  { key: "analysis", icon: BarChart3, to: "/my-learning?tab=growth", color: "bg-purple-50 text-purple-600" },
  { key: "history", icon: BookOpen, to: "/my-learning?tab=history", color: "bg-sky-50 text-sky-600" },
  { key: "mission", icon: Target, to: "/my-learning?tab=achievements", color: "bg-rose-50 text-rose-600" },
];

export default function PremiumBenefitCards() {
  const { t } = useI18n();
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {BENEFIT_LINKS.map((b) => {
        const Icon = b.icon;
        return (
          <Link
            key={b.key}
            to={b.to}
            className="flex flex-col items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 transition hover:border-blue-300 hover:shadow-sm"
          >
            <span className={cn("flex h-10 w-10 items-center justify-center rounded-lg", b.color)}>
              <Icon className="h-5 w-5" />
            </span>
            <span className="text-center text-xs font-medium text-slate-700">
              {t(`premium.dashboard.benefitCards.${b.key}`)}
            </span>
          </Link>
        );
      })}
    </div>
  );
}