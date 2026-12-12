import React from "react";
import { Check } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

/**
 * Next Goal 카드.
 * 기존 자격 데이터(학생증 requirements, 수료증 conditionResult)를 READ ONLY로 받아
 * 다음 목표까지 남은 단계와 예상 달성 일수를 표시만 한다.
 *
 * @param {object} eligibility - useStudentCardEligibility().data.eligibility
 * @param {Array} templates - useMyCertificates().data.templates
 */
export default function NextGoalCard({ eligibility, templates }) {
  const { t } = useI18n();

  const studentReqs = Array.isArray(eligibility?.requirements)
    ? eligibility.requirements.filter((r) => r.key !== "gate")
    : [];
  const studentMissing = studentReqs.filter((r) => !r.met);
  const studentSteps = studentMissing.length;

  // 학생증 대표 지표 (평균점수 / 출석률 / 미션)
  const findReq = (keys) => studentReqs.find((r) => keys.includes(r.key));
  const avgScore = findReq(["accuracy", "recentAccuracy"]);
  const attendance = findReq(["days180", "days30"]);
  const mission = findReq(["games", "questions"]);

  const attendanceDone = attendance?.met || false;
  const avgCurrent = avgScore?.current ?? 0;
  const avgTarget = avgScore?.target ?? 80;
  const missionCurrent = mission?.current ?? 0;
  const missionTarget = mission?.target ?? 30;

  // 예상 달성 일수: 부족한 항목 수 × 평균 4일 (단순 추정, 표시 전용)
  const estimated = studentSteps > 0 ? studentSteps * 4 : 0;

  return (
    <div className="rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50 to-white p-5">
      <div className="flex items-center gap-2">
        <span className="text-lg">🎯</span>
        <h3 className="text-sm font-bold text-slate-800">{t("premium.dashboard.nextGoal.title")}</h3>
      </div>

      <p className="mt-2 text-sm font-semibold text-blue-700">
        {studentSteps > 0
          ? t("premium.dashboard.nextGoal.studentCardSteps", { steps: studentSteps })
          : t("premium.dashboard.nextGoal.achieved")}
      </p>

      {/* 지표 표시 */}
      <div className="mt-4 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-600">{t("premium.dashboard.nextGoal.avgScore")}</span>
          <span className="font-medium text-slate-700">
            {Number(avgCurrent)} / {Number(avgTarget)}
          </span>
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-600">{t("premium.dashboard.nextGoal.attendance")}</span>
          {attendanceDone ? (
            <span className="flex items-center gap-1 font-medium text-emerald-600">
              <Check className="h-3.5 w-3.5" /> {t("premium.dashboard.nextGoal.completed")}
            </span>
          ) : (
            <span className="font-medium text-slate-400">—</span>
          )}
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-600">{t("premium.dashboard.nextGoal.mission")}</span>
          <span className="font-medium text-slate-700">
            {Number(missionCurrent)} / {Number(missionTarget)}
          </span>
        </div>
      </div>

      {/* 예상 달성 */}
      {studentSteps > 0 && estimated > 0 && (
        <div className="mt-3 rounded-lg bg-blue-100/60 px-3 py-2">
          <p className="text-xs font-medium text-blue-700">
            {t("premium.dashboard.nextGoal.estimatedDays", { days: estimated })}
          </p>
        </div>
      )}
    </div>
  );
}