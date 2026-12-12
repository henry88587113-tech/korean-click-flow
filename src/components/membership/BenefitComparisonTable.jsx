import React from "react";
import { Check, X, Minus } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

// ROWS: labelKey, guest, free, premium 값 (true/false/"limited"/"mission")
const ROWS = [
  { labelKey: "premium.compare.allGames", guest: true, free: true, premium: true },
  { labelKey: "premium.compare.basicResult", guest: "limited", free: true, premium: true },
  { labelKey: "premium.compare.basicMyPage", guest: false, free: true, premium: true },
  { labelKey: "premium.compare.basicRanking", guest: false, free: true, premium: true },
  { labelKey: "premium.compare.basicAnalysis", guest: false, free: true, premium: true },
  { labelKey: "premium.compare.basicMission", guest: false, free: true, premium: true },
  { labelKey: "premium.compare.fullHistory", guest: false, free: false, premium: true },
  { labelKey: "premium.compare.detailedAnalysis", guest: false, free: false, premium: true },
  { labelKey: "premium.compare.premiumMission", guest: false, free: false, premium: true },
  { labelKey: "premium.compare.battleTicket", guest: false, free: false, premium: true },
  { labelKey: "premium.compare.studentCard", guest: false, free: false, premium: "mission" },
  { labelKey: "premium.compare.certificate", guest: false, free: false, premium: "mission" },
];

// "mission" 행에 대한 premiumLabel 키 매핑
const MISSION_LABEL_KEYS = {
  "premium.compare.studentCard": "premium.compare.missionRequired",
  "premium.compare.certificate": "premium.compare.certificateRequired",
};

const COLUMNS = [
  { key: "guest", labelKey: "premium.compare.guest" },
  { key: "free", labelKey: "premium.compare.free" },
  { key: "premium", labelKey: "premium.compare.premium" },
];

function CellIcon({ value, guestTrialLabel, missionLabel }) {
  if (value === "mission") {
    return <span className="text-xs font-semibold text-blue-600">{missionLabel}</span>;
  }
  if (value === "limited") {
    return <span className="text-xs font-medium text-amber-600">{guestTrialLabel}</span>;
  }
  if (value === true) return <Check className="h-4 w-4 text-emerald-500" />;
  if (value === false) return <X className="h-4 w-4 text-slate-300" />;
  return <Minus className="h-4 w-4 text-slate-300" />;
}

export default function BenefitComparisonTable() {
  const { t } = useI18n();
  const guestTrialLabel = t("premium.compare.guestTrial");

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
      <table className="w-full min-w-[480px] text-sm">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50">
            <th className="px-4 py-3 text-start font-semibold text-slate-700">{t("premium.compare.feature")}</th>
            {COLUMNS.map((col) => (
              <th
                key={col.key}
                className={`px-4 py-3 text-center font-semibold ${
                  col.key === "premium" ? "text-blue-700" : "text-slate-600"
                }`}
              >
                {t(col.labelKey)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row, idx) => {
            const missionLabel = row.premium === "mission"
              ? t(MISSION_LABEL_KEYS[row.labelKey] || "premium.compare.missionRequired")
              : "";
            return (
              <tr
                key={idx}
                className={idx % 2 === 0 ? "bg-white" : "bg-slate-50/50"}
              >
                <td className="px-4 py-3 font-medium text-slate-700">{t(row.labelKey)}</td>
                {COLUMNS.map((col) => (
                  <td key={col.key} className="px-4 py-3 text-center">
                    <div className="flex items-center justify-center">
                      <CellIcon
                        value={row[col.key]}
                        guestTrialLabel={guestTrialLabel}
                        missionLabel={missionLabel}
                      />
                    </div>
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}