import React from "react";
import { Check, X } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 학생증 진행률 카드.
 * 기존 useStudentCardEligibility 훅의 eligibility 객체를 READ ONLY로 받아
 * 진행률만 표시. 발급 로직은 전혀 수정하지 않는다.
 *
 * @param {object} eligibility - useStudentCardEligibility().data.eligibility
 * @param {boolean} issued - 카드가 이미 발급되었는지 여부
 */
export default function StudentCardProgressCard({ eligibility, issued }) {
  const { t } = useI18n();

  const reqs = Array.isArray(eligibility?.requirements)
    ? eligibility.requirements.filter((r) => r.key !== "gate")
    : [];
  const total = reqs.length || 1;
  const met = reqs.filter((r) => r.met).length;
  const progress = issued ? 100 : Math.round((met / total) * 100);
  const missing = reqs.filter((r) => !r.met);

  // 표시용 핵심 조건 추출 (출석률/미션/평균점수를 대표로)
  const findReq = (keys) => reqs.find((r) => keys.includes(r.key));
  const attendance = findReq(["days180", "days30", "signup"]);
  const mission = findReq(["games", "questions"]);
  const avgScore = findReq(["accuracy", "recentAccuracy"]);

  const rows = [
    { label: t("premium.dashboard.studentCardProgress.attendance"), met: attendance?.met },
    { label: t("premium.dashboard.studentCardProgress.mission"), met: mission?.met },
    { label: t("premium.dashboard.studentCardProgress.avgScore"), met: avgScore?.met },
  ];

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <span>🎓</span> {t("premium.dashboard.studentCardProgress.title")}
        </h3>
        <span className="text-lg font-bold text-blue-600">{progress}%</span>
      </div>

      {/* 진행률 바 */}
      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-blue-500 transition-all" style={{ width: `${progress}%` }} />
      </div>

      {/* 조건 요약 */}
      <div className="mt-4 space-y-1.5">
        <p className="text-xs font-medium text-slate-500">{t("premium.dashboard.studentCardProgress.conditions")}</p>
        {rows.map((r, i) => (
          <div key={i} className="flex items-center justify-between text-xs">
            <span className="text-slate-600">{r.label}</span>
            {r.met ? (
              <span className="flex items-center gap-1 text-emerald-600">
                <Check className="h-3.5 w-3.5" /> {t("premium.dashboard.studentCardProgress.issued")}
              </span>
            ) : (
              <span className="flex items-center gap-1 text-slate-400">
                <X className="h-3.5 w-3.5" />
              </span>
            )}
          </div>
        ))}
      </div>

      {/* 남은 조건 */}
      {!issued && missing.length > 0 && (
        <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2">
          <p className="text-xs text-slate-500">{t("premium.dashboard.studentCardProgress.remaining")}</p>
          <p className="mt-0.5 text-xs font-medium text-slate-700">
            {missing.map((m) => m.label).join(", ")}
          </p>
        </div>
      )}

      {issued && (
        <div className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-center">
          <p className="text-xs font-semibold text-emerald-600">{t("premium.dashboard.studentCardProgress.issued")}</p>
        </div>
      )}
    </div>
  );
}