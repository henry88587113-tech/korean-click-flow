import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { useUserProfile } from "@/hooks/useUserProfile";
import { computeWeekStatus } from "@/lib/autoStudy";
import { loadMyLearningLog, loadMyStudySchedule } from "@/lib/autoStudyService";
import { buildMissedAlertLines, needsMissedAlert } from "@/lib/studyAlert";
import { holderNameOf } from "@/lib/studentIdCard";

async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) { /* fallback */ }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-1000px";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch (e) {
    return false;
  }
}

/**
 * 🔔 초반 3주 이탈 방지 — 마이페이지 미접속 1줄 알림 카드
 *   · 주 3회 약속 요일을 놓친 학생에게만 보인다.
 *   · KO/EN 1줄 문구를 [복사] 한 번으로 보낼 준비(₩0 · 실제 자동 발송 없음).
 */
export default function MissedStudyAlertCard() {
  const { user, isAuthenticated } = useAuth();
  const { t, lang } = useI18n();
  const { profile } = useUserProfile();
  const uid = isAuthenticated ? user?.id || "" : "";
  const [state, setState] = useState({ loading: true, schedule: null, week: null });
  const [copied, setCopied] = useState("");

  const load = useCallback(async () => {
    if (!uid) { setState({ loading: false, schedule: null, week: null }); return; }
    try {
      const schedule = await loadMyStudySchedule(uid);
      const log = await loadMyLearningLog(uid, { startDate: (schedule && schedule.start_date) || "" });
      const week = computeWeekStatus({ schedule, log, nowMs: Date.now() });
      setState({ loading: false, schedule, week });
    } catch (e) {
      setState({ loading: false, schedule: null, week: null });
    }
  }, [uid]);

  useEffect(() => {
    setState((p) => ({ ...p, loading: true }));
    load();
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [load]);

  const show = useMemo(() => needsMissedAlert(state.week), [state.week]);
  const url = (() => {
    try { return `${window.location.origin}${window.location.pathname}#/auto-course`; } catch (e) { return ""; }
  })();
  const name = holderNameOf({ profile, user });
  const lines = useMemo(
    () => buildMissedAlertLines({ name, days: state.schedule?.days || [], missedDays: state.week?.missed?.length || 0, url }),
    [name, state.schedule, state.week, url]
  );

  if (state.loading || !show) return null;

  const handleCopy = async (which) => {
    const ok = await copyText(which === "ko" ? lines.ko : lines.en);
    setCopied(ok ? which : "");
    setTimeout(() => setCopied(""), 2200);
  };

  return (
    <section data-testid="missed-alert-card" className="mt-3 rounded-2xl border-2 border-rose-200 bg-gradient-to-br from-rose-50 via-white to-amber-50 p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-black text-rose-900">{t("p18.alert.title")}</h3>
        <span className="rounded-full bg-rose-500 px-2.5 py-0.5 text-[10.5px] font-black text-white">
          {state.week.doneCount} / {state.week.goal}
        </span>
      </div>
      <p className="mt-1 break-keep text-xs font-bold text-rose-800">
        {t("p18.alert.missedLine", { days: (state.schedule?.days || []).map((d) => t(`p15.autoStudy.dayShort${d}`)).join(lang === "ko" ? "·" : "/"), missed: state.week.missed.length })}
      </p>
      <div data-testid="missed-alert-line-ko" className="mt-2 rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-700 ring-1 ring-rose-100">{lines.ko}</div>
      <div data-testid="missed-alert-line-en" className="mt-1.5 rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-700 ring-1 ring-rose-100">{lines.en}</div>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" data-testid="missed-alert-copy-ko" onClick={() => handleCopy("ko")} className="min-h-[40px] rounded-xl border border-rose-300 bg-white px-3 text-xs font-black text-rose-700 hover:bg-rose-50">
          {copied === "ko" ? t("p18.alert.copied") : t("p18.alert.copyKo")}
        </button>
        <button type="button" data-testid="missed-alert-copy-en" onClick={() => handleCopy("en")} className="min-h-[40px] rounded-xl border border-rose-300 bg-white px-3 text-xs font-black text-rose-700 hover:bg-rose-50">
          {copied === "en" ? t("p18.alert.copied") : t("p18.alert.copyEn")}
        </button>
        <Link to="/auto-course" className="inline-flex min-h-[40px] items-center rounded-xl bg-rose-500 px-3 text-xs font-black text-white hover:bg-rose-600">
          🎯 {t("p18.certificate.goCourse")} →
        </Link>
      </div>
    </section>
  );
}
