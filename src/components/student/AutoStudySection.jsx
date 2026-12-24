import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import {
  computeGrowthReport,
  computeWeekStatus,
  todayCourseStatus,
} from "@/lib/autoStudy";
import {
  loadMyLearningLog,
  loadMyStudySchedule,
  saveMyStudySchedule,
} from "@/lib/autoStudyService";
import AutoStudyScheduleCard from "./AutoStudyScheduleCard";
import TodayAutoCourseCard from "./TodayAutoCourseCard";
import AutoStudyGrowthReportCard from "./AutoStudyGrowthReportCard";

/**
 * 🎓 2027 자동 학습 섹션 — 학생 마이페이지(#/my-learning) 맨 위
 *   ① 스케줄(레벨 + 요일 3개)  →  ② 오늘의 15분 자동 코스  →  ③ 3·6·9·12개월 성장 리포트
 * 한 번 불러온 스케줄·기록(log)을 세 카드가 함께 쓴다(조회 1회).
 */
export default function AutoStudySection() {
  const { user, isAuthenticated } = useAuth();
  const { t } = useI18n();
  const uid = isAuthenticated ? user?.id || "" : "";

  const [schedule, setSchedule] = useState(null);
  const [log, setLog] = useState({ start_date: "", entries: [], days: {} });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const load = useCallback(async () => {
    try {
      const s = await loadMyStudySchedule(uid);
      const l = await loadMyLearningLog(uid, { startDate: (s && s.start_date) || "" });
      setSchedule(s);
      setLog(l);
      setNowMs(Date.now());
    } catch (e) {
      setNowMs(Date.now());
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useEffect(() => {
    setLoading(true);
    load();
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [load]);

  const handleSave = useCallback(async ({ level, days }) => {
    if (saving) return;
    setSaving(true);
    setSaveNotice(null);
    try {
      const res = await saveMyStudySchedule(uid, { level, days });
      if (!res.ok) return;
      setSchedule(res.schedule);
      const s = res.schedule;
      const daysText = s.days.map((d) => t(`p15.autoStudy.dayShort${d}`)).join("·");
      const levelKey = s.level === "intermediate" ? "p15.autoStudy.levelIntermediate" : "p15.autoStudy.levelBeginner";
      setSaveNotice({
        synced: !!res.synced,
        text: t("p15.autoStudy.savedNotice", { level: t(levelKey), days: daysText, date: s.start_date }),
      });
      const l = await loadMyLearningLog(uid, { startDate: s.start_date });
      setLog(l);
      setNowMs(Date.now());
    } finally {
      setSaving(false);
    }
  }, [saving, uid, t]);

  const todayStatus = useMemo(() => todayCourseStatus(log, schedule, nowMs), [log, schedule, nowMs]);
  const weekStatus = useMemo(() => computeWeekStatus({ schedule, log, nowMs }), [schedule, log, nowMs]);
  const report = useMemo(() => computeGrowthReport({ schedule, log, nowMs }), [schedule, log, nowMs]);

  return (
    <section
      data-testid="auto-study-section"
      data-loaded={loading ? "0" : "1"}
      className="mt-6 overflow-hidden rounded-3xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 via-white to-orange-50 p-4 shadow-md md:p-6"
    >
      <style>{`
        @keyframes kcfAutoBulb { 0%, 100% { transform: scale(1); opacity: 1; } 50% { transform: scale(1.18); opacity: .75; } }
        .kcf-auto-bulb { animation: kcfAutoBulb 1.2s ease-in-out infinite; display: inline-block; }
      `}</style>

      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-black tracking-tight text-slate-900 md:text-xl">{t("p15.autoStudy.sectionTitle")}</h2>
            <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-black text-white">🎓 2027</span>
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-black text-emerald-700">{t("p15.autoStudy.freeBadge")}</span>
          </div>
          <p className="mt-1 break-keep text-sm font-semibold text-slate-600">{t("p15.autoStudy.sectionSub")}</p>
        </div>
      </div>

      {/* 1 → 2 → 3 한 줄 안내 (초등학생도 한눈에) */}
      <ol className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] font-black text-slate-600 md:text-xs" data-testid="auto-study-guide">
        <li className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200">1️⃣ {t("p15.autoStudy.guide1")}</li>
        <li className="text-amber-500" aria-hidden="true">→</li>
        <li className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200">2️⃣ {t("p15.autoStudy.guide2")}</li>
        <li className="text-amber-500" aria-hidden="true">→</li>
        <li className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200">3️⃣ {t("p15.autoStudy.guide3")}</li>
      </ol>

      <div className="mt-4 space-y-3">
        <AutoStudyScheduleCard schedule={schedule} saving={saving} onSave={handleSave} saveNotice={saveNotice} />
        <TodayAutoCourseCard schedule={schedule} todayStatus={todayStatus} weekStatus={weekStatus} nowMs={nowMs} />
        <AutoStudyGrowthReportCard report={report} loading={loading} />
      </div>
    </section>
  );
}
