import React, { useEffect, useState } from "react";
import { useI18n } from "@/i18n/I18nContext";
import {
  DEFAULT_SCHEDULE,
  STUDY_LEVELS,
  WEEKDAY_ORDER,
  WEEKLY_GOAL,
  toggleStudyDay,
} from "@/lib/autoStudy";

/**
 * 📅 주 3회 자동 학습 스케줄 카드 (학생 마이페이지 #/my-learning 맨 위)
 *  · ① 레벨(초급/중급) 고르기  ② 공부할 요일 3개 콕콕  ③ [저장하기]
 *  · 초등학생 1학년도 누를 수 있게 큰 버튼 · 1→2→3 순서 안내 · 요일 변경 가능
 */
export default function AutoStudyScheduleCard({ schedule, saving, onSave, saveNotice }) {
  const { t } = useI18n();
  const [level, setLevel] = useState((schedule && schedule.level) || DEFAULT_SCHEDULE.level);
  const [days, setDays] = useState((schedule && schedule.days && schedule.days.length === WEEKLY_GOAL) ? schedule.days : DEFAULT_SCHEDULE.days);
  const [blockedHint, setBlockedHint] = useState(false);

  // 저장된 스케줄이 바뀌면(처음 불러오기·저장 완료) 편집 상태를 맞춘다.
  useEffect(() => {
    if (!schedule) return;
    setLevel(schedule.level || DEFAULT_SCHEDULE.level);
    if (Array.isArray(schedule.days) && schedule.days.length === WEEKLY_GOAL) setDays(schedule.days);
  }, [schedule]);

  const dirty =
    !schedule ||
    schedule.level !== level ||
    schedule.days.length !== days.length ||
    schedule.days.some((d) => !days.includes(d));
  const canSave = days.length === WEEKLY_GOAL && !saving;

  const clickDay = (d) => {
    const res = toggleStudyDay(days, d);
    if (res.blocked) {
      setBlockedHint(true);
      return;
    }
    setBlockedHint(false);
    setDays(res.days);
  };

  const clickSave = () => {
    if (!canSave) return;
    onSave({ level, days });
  };

  return (
    <div
      data-testid="auto-study-schedule"
      data-saved={schedule && schedule.valid ? "1" : "0"}
      className="rounded-2xl border-2 border-amber-200 bg-white/90 p-4 shadow-sm md:p-5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-base font-black tracking-tight text-slate-900 md:text-lg">{t("p15.autoStudy.scheduleTitle")}</h3>
        <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-black text-white">🎓 2027</span>
        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-black text-amber-800">
          {t("p15.autoStudy.weeklyGoalBadge", { n: WEEKLY_GOAL })}
        </span>
      </div>
      <p className="mt-1 break-keep text-xs font-semibold text-slate-600 md:text-sm">{t("p15.autoStudy.scheduleSub")}</p>

      {/* ① 레벨 */}
      <div className="mt-4">
        <p className="text-sm font-black text-slate-800">
          <span className="mr-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-amber-500 text-xs text-white">1</span>
          {t("p15.autoStudy.stepPickLevel")}
        </p>
        <div className="mt-2 grid grid-cols-2 gap-2.5">
          {STUDY_LEVELS.map((lv) => {
            const on = level === lv.id;
            return (
              <button
                key={lv.id}
                type="button"
                data-testid={`schedule-level-${lv.id}`}
                data-selected={on ? "1" : "0"}
                aria-pressed={on}
                onClick={() => setLevel(lv.id)}
                className={`flex min-h-[60px] items-center justify-center gap-2 rounded-2xl border-2 px-3 py-3 text-base font-black transition active:scale-[0.98] ${
                  on
                    ? "border-amber-500 bg-amber-400 text-white shadow-md"
                    : "border-slate-200 bg-white text-slate-700 hover:border-amber-300"
                }`}
              >
                <span className="text-2xl" aria-hidden="true">{lv.emoji}</span>
                <span>{t(lv.nameKey)}</span>
                <span className={`text-xs font-black ${on ? "text-white/90" : "text-slate-400"}`}>{on ? "✓" : ""}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ② 요일 3개 */}
      <div className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-black text-slate-800">
            <span className="mr-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-amber-500 text-xs text-white">2</span>
            {t("p15.autoStudy.stepPickDays")}
          </p>
          <span
            data-testid="schedule-days-count"
            className={`rounded-full px-2.5 py-0.5 text-xs font-black ${
              days.length === WEEKLY_GOAL ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"
            }`}
          >
            {t("p15.autoStudy.daysCount", { n: days.length, goal: WEEKLY_GOAL })}
          </span>
        </div>
        <div className="mt-2 grid grid-cols-7 gap-1.5 sm:gap-2" role="group" aria-label={t("p15.autoStudy.stepPickDays")}>
          {WEEKDAY_ORDER.map((d) => {
            const on = days.includes(d);
            const full = !on && days.length >= WEEKLY_GOAL;
            return (
              <button
                key={d}
                type="button"
                data-testid={`schedule-day-${d}`}
                data-selected={on ? "1" : "0"}
                aria-pressed={on}
                onClick={() => clickDay(d)}
                className={`flex h-12 flex-col items-center justify-center rounded-2xl border-2 text-sm font-black transition active:scale-95 sm:h-14 sm:text-base ${
                  on
                    ? "border-amber-500 bg-amber-400 text-white shadow-md"
                    : full
                      ? "border-slate-200 bg-slate-50 text-slate-400"
                      : "border-slate-200 bg-white text-slate-600 hover:border-amber-300"
                }`}
              >
                <span>{t(`p15.autoStudy.dayShort${d}`)}</span>
                <span className="text-[10px] leading-none">{on ? "✓" : "○"}</span>
              </button>
            );
          })}
        </div>
        {blockedHint ? (
          <p data-testid="schedule-days-blocked" className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
            {t("p15.autoStudy.daysFullHint", { n: WEEKLY_GOAL })}
          </p>
        ) : null}
      </div>

      {/* ③ 저장 */}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <button
          type="button"
          data-testid="schedule-save"
          onClick={clickSave}
          disabled={!canSave}
          className={`min-h-[52px] flex-1 rounded-2xl px-4 py-3 text-base font-black text-white shadow-md transition active:scale-[0.99] ${
            canSave
              ? dirty
                ? "bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-105"
                : "bg-emerald-500 hover:brightness-105"
              : "cursor-not-allowed bg-slate-300"
          }`}
        >
          {saving ? t("p15.autoStudy.saving") : dirty ? t("p15.autoStudy.saveSchedule") : t("p15.autoStudy.savedSchedule")}
        </button>
      </div>

      {saveNotice ? (
        <p
          data-testid="schedule-saved"
          data-synced={saveNotice.synced ? "1" : "0"}
          className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-black text-emerald-800"
        >
          ✅ {saveNotice.text}
        </p>
      ) : null}
      {!schedule ? (
        <p data-testid="schedule-not-saved" className="mt-2 text-xs font-bold text-slate-500">{t("p15.autoStudy.scheduleNotSaved")}</p>
      ) : null}
    </div>
  );
}
