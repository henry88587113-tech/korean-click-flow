import React from "react";
import { useI18n } from "@/i18n/I18nContext";

const STATUS_STYLE = {
  in_progress: "bg-amber-100 text-amber-800 ring-amber-300",
  upcoming: "bg-slate-100 text-slate-500 ring-slate-200",
  reached: "bg-emerald-100 text-emerald-700 ring-emerald-300",
};

const BORDER_STYLE = {
  in_progress: "border-amber-300",
  upcoming: "border-slate-200",
  reached: "border-emerald-300",
};

function pct(v) {
  return v == null ? "—" : `${v}%`;
}

function signed(v) {
  if (v == null) return "—";
  return v > 0 ? `+${v}` : `${v}`;
}

/**
 * 📈 3·6·9·12개월 성장 리포트 (학생 마이페이지 #/my-learning)
 *  · 시작일 기준 3·6·9·12개월 칸마다: 학습 일수 · 완료 코스 수 · 누적 문제 수 · 정답률 변화 · 오답 감소율 · 영역별 평균 점수
 *  · 아직 기간 전이면 "진행 중(D+n / 총일)" 또는 "예정"으로만 표시 — 가짜 더미 수치는 절대 넣지 않는다.
 */
export default function AutoStudyGrowthReportCard({ report, loading }) {
  const { t } = useI18n();

  if (loading || !report) {
    return (
      <div data-testid="growth-report" data-loaded="0" className="rounded-2xl border-2 border-emerald-200 bg-white/90 p-4 md:p-5">
        <div className="h-5 w-44 animate-pulse rounded bg-emerald-100" />
        <div className="mt-3 grid gap-3 md:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-36 animate-pulse rounded-2xl bg-slate-100" />)}
        </div>
      </div>
    );
  }

  const startLabel = report.startDate || "—";

  return (
    <div
      data-testid="growth-report"
      data-loaded="1"
      data-start-date={report.startDate || ""}
      data-day-index={String(report.dayIndex || 0)}
      className="rounded-2xl border-2 border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-sky-50 p-4 shadow-sm md:p-5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-base font-black tracking-tight text-slate-900 md:text-lg">{t("p15.autoStudy.reportTitle")}</h3>
        <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-black text-emerald-700 ring-1 ring-emerald-200" data-testid="growth-report-start">
          {t("p15.autoStudy.reportStart", { date: startLabel, day: report.dayIndex || 0 })}
        </span>
      </div>
      <p className="mt-1 break-keep text-xs font-semibold text-slate-600 md:text-sm">{t("p15.autoStudy.reportSub")}</p>

      <ol className="mt-3 grid gap-3 md:grid-cols-4">
        {report.milestones.map((m) => {
          const isUpcoming = m.status === "upcoming";
          const metrics = m.metrics || {};
          const change = m.change || {};
          const areaAvg = metrics.areaAvg || {};
          return (
            <li
              key={m.id}
              data-testid={`growth-report-${m.id}`}
              data-status={m.status}
              data-metrics-visible={isUpcoming ? "0" : "1"}
              className={`flex flex-col rounded-2xl border-2 bg-white p-3.5 ${BORDER_STYLE[m.status] || "border-slate-200"}`}
            >
              <div className="flex items-center justify-between gap-1">
                <h4 className="text-sm font-black text-slate-900">{t("p15.autoStudy.monthsN", { n: m.months })}</h4>
                <span
                  data-testid={`growth-report-${m.id}-status`}
                  className={`rounded-full px-2 py-0.5 text-[10px] font-black ring-1 ${STATUS_STYLE[m.status] || ""}`}
                >
                  {m.status === "reached"
                    ? t("p15.autoStudy.statusReached")
                    : m.status === "in_progress"
                      ? t("p15.autoStudy.statusInProgress")
                      : t("p15.autoStudy.statusUpcoming")}
                </span>
              </div>

              {isUpcoming ? (
                <div className="mt-3 flex flex-1 flex-col items-center justify-center rounded-xl bg-slate-50 px-2 py-4 text-center">
                  <span className="text-2xl" aria-hidden="true">🗓️</span>
                  <p className="mt-1 text-xs font-black text-slate-500" data-testid={`growth-report-${m.id}-date`}>
                    {t("p15.autoStudy.upcomingOn", { date: m.date })}
                  </p>
                  <p className="mt-1 break-keep text-[11px] font-semibold text-slate-400">{t("p15.autoStudy.upcomingDesc")}</p>
                </div>
              ) : (
                <>
                  {/* 진행 막대 */}
                  <div className="mt-2">
                    <div className="flex items-center justify-between text-[10.5px] font-black text-slate-500">
                      <span data-testid={`growth-report-${m.id}-progress`}>
                        {m.reached
                          ? t("p15.autoStudy.reachedLine", { date: m.date })
                          : t("p15.autoStudy.progressLine", { day: m.elapsedDays, total: m.totalDays })}
                      </span>
                      <span>{m.reached ? "100%" : `${m.progressPct}%`}</span>
                    </div>
                    <div className="mt-1 h-2 w-full rounded-full bg-slate-100">
                      <div
                        className={`h-2 rounded-full ${m.reached ? "bg-emerald-500" : "bg-amber-400"}`}
                        style={{ width: `${m.reached ? 100 : Math.max(2, m.progressPct)}%` }}
                      />
                    </div>
                    {!m.reached ? (
                      <p className="mt-1 text-[10px] font-bold text-amber-700">{t("p15.autoStudy.soFarLabel")}</p>
                    ) : null}
                  </div>

                  {/* 실제 수치 */}
                  <dl className="mt-2 space-y-1 text-[11.5px] font-bold text-slate-600">
                    <div className="flex justify-between gap-1">
                      <dt>{t("p15.autoStudy.mStudyDays")}</dt>
                      <dd className="font-black text-slate-900" data-testid={`growth-report-${m.id}-study-days`}>{metrics.studyDays ?? 0}</dd>
                    </div>
                    <div className="flex justify-between gap-1">
                      <dt>{t("p15.autoStudy.mCourses")}</dt>
                      <dd className="font-black text-slate-900" data-testid={`growth-report-${m.id}-courses`}>{metrics.courses ?? 0}</dd>
                    </div>
                    <div className="flex justify-between gap-1">
                      <dt>{t("p15.autoStudy.mQuestions")}</dt>
                      <dd className="font-black text-slate-900" data-testid={`growth-report-${m.id}-questions`}>{metrics.questions ?? 0}</dd>
                    </div>
                    <div className="flex justify-between gap-1">
                      <dt>{t("p15.autoStudy.mAccuracy")}</dt>
                      <dd className="font-black text-slate-900" data-testid={`growth-report-${m.id}-accuracy`}>{pct(metrics.accuracy)}</dd>
                    </div>
                    <div className="flex justify-between gap-1">
                      <dt>{t("p15.autoStudy.mAccuracyDelta")}</dt>
                      <dd className="font-black text-slate-900" data-testid={`growth-report-${m.id}-accuracy-delta`}>
                        {change.accuracyDelta == null
                          ? t("p15.autoStudy.notEnoughYet")
                          : `${change.earlyAcc}% → ${change.lateAcc}% (${signed(change.accuracyDelta)}%p)`}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-1">
                      <dt>{t("p15.autoStudy.mWrongReduction")}</dt>
                      <dd className="font-black text-slate-900" data-testid={`growth-report-${m.id}-wrong-reduction`}>
                        {change.wrongReductionPct == null ? t("p15.autoStudy.notEnoughYet") : t("p15.autoStudy.wrongReductionValue", { n: change.wrongReductionPct })}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-2 border-t border-slate-100 pt-2">
                    <p className="text-[10.5px] font-black text-slate-500">{t("p15.autoStudy.mAreaAvg")}</p>
                    <div className="mt-1 flex flex-wrap gap-1.5 text-[10.5px] font-black">
                      <span data-testid={`growth-report-${m.id}-area-typing`} className="rounded-lg bg-amber-50 px-1.5 py-0.5 text-amber-800 ring-1 ring-amber-200">
                        ⌨️ {pct(areaAvg.typing)}
                      </span>
                      <span data-testid={`growth-report-${m.id}-area-sentence`} className="rounded-lg bg-sky-50 px-1.5 py-0.5 text-sky-800 ring-1 ring-sky-200">
                        🧩 {pct(areaAvg.sentence)}
                      </span>
                      <span data-testid={`growth-report-${m.id}-area-speaking`} className="rounded-lg bg-emerald-50 px-1.5 py-0.5 text-emerald-800 ring-1 ring-emerald-200">
                        🎤 {pct(areaAvg.speaking)}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
