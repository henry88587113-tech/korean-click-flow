import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { ensureBankKey } from "@/api/migratedBank";
import { getMigratedBank } from "@/api/questions";
import {
  AI_BUDDY,
  BUDDY_CHEERS,
  BUDDY_SECONDS,
  BUDDY_WEEKLY_GOAL,
  buddyTimerLabel,
  buildBuddySentences,
  countBuddySessionsThisWeek,
} from "@/lib/buddyChat";
import { completeBuddySession, loadMyBuddyData } from "@/lib/buddyChatService";

function speakKorean(text) {
  try {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(String(text || ""));
    u.lang = "ko-KR";
    u.rate = 0.9;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  } catch (e) { /* noop */ }
}

/**
 * 💬 짝꿍 2분 대화 (#/buddy-chat)
 *   · 같은 레벨 + 비슷한 스케줄의 2027 학생 자동 매칭 (없으면 AI 연습 짝꿍 민준 쌤 · 규칙 기반 ₩0)
 *   · 오늘의 3문장 대화 카드(기존 문장은행 재사용) + 2분 타이머
 *   · 끝나면 서로 응원 + 완료 체크 → learning_logs 자동 기록(buddy:{date}:{uid})
 */
export default function BuddyChatPage() {
  const { user, isAuthenticated } = useAuth();
  const { t } = useI18n();
  const uid = isAuthenticated ? user?.id || "" : "";

  const [state, setState] = useState({ loading: true, error: "", data: null, sentences: [] });
  const [seconds, setSeconds] = useState(BUDDY_SECONDS);
  const [running, setRunning] = useState(false);
  const [timerFinished, setTimerFinished] = useState(false);
  const [cheer, setCheer] = useState("");
  const [saving, setSaving] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [notice, setNotice] = useState("");
  const tickRef = useRef(null);

  const load = useCallback(async () => {
    if (!uid) return;
    setState((p) => ({ ...p, loading: true, error: "" }));
    try {
      await ensureBankKey("sentence_order");
      const so = getMigratedBank("sentence_order") || {};
      const banks = {
        orderRows: so.beginner || [],
        orderRowsIntermediate: so.intermediate || so.beginner || [],
      };
      const data = await loadMyBuddyData(uid, user?.email || "");
      const sentences = buildBuddySentences({ level: data.me.level, dateKey: data.dateKey, uid, banks });
      setState({ loading: false, error: "", data, sentences });
      setCompleted(!!(data.todaySession && data.todaySession.completed));
      if (data.todaySession && data.todaySession.completed) {
        setSeconds(BUDDY_SECONDS);
        setTimerFinished(false);
        setRunning(false);
      }
    } catch (e) {
      setState((p) => ({ ...p, loading: false, error: t("p18.buddy.loadError") }));
    }
  }, [uid, user?.email, t]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!running) return undefined;
    tickRef.current = setInterval(() => {
      setSeconds((s) => {
        if (s <= 1) {
          setRunning(false);
          setTimerFinished(true);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => { if (tickRef.current) clearInterval(tickRef.current); };
  }, [running]);

  const data = state.data;
  const partner = data?.partner || null;
  const partnerType = partner ? "student" : "ai";
  const partnerName = partner ? partner.name : t(AI_BUDDY.nameKey);
  const weekly = useMemo(() => countBuddySessionsThisWeek(data?.sessions || []), [data?.sessions]);

  const startTimer = () => {
    if (seconds <= 0) { setSeconds(BUDDY_SECONDS); setTimerFinished(false); }
    setRunning(true);
    setNotice("");
  };
  const handleComplete = async () => {
    if (saving || !data) return;
    setSaving(true);
    setNotice("");
    try {
      const res = await completeBuddySession({
        uid,
        level: data.me.level,
        partner,
        partnerName,
        sentences: state.sentences.map((s) => s.sentence),
        cheer: cheer || "clap",
        timerSeconds: BUDDY_SECONDS - seconds,
      });
      if (res.ok) {
        setCompleted(true);
        setRunning(false);
        setNotice("");
        await load();
        setCompleted(true);
      } else {
        setNotice(t("p18.buddy.loadError"));
      }
    } finally {
      setSaving(false);
    }
  };
  const resetTimer = () => {
    setRunning(false);
    setSeconds(BUDDY_SECONDS);
    setTimerFinished(false);
    setNotice("");
  };

  const progPct = Math.max(0, Math.min(100, Math.round(((BUDDY_SECONDS - seconds) / BUDDY_SECONDS) * 100)));

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <SiteHeader />
      <div data-testid="buddy-page" data-loaded={state.loading ? "0" : "1"} data-partner-type={partnerType} className="mx-auto max-w-3xl px-4 py-8 md:py-12">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link to="/my-learning" data-testid="buddy-back" className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-black text-slate-600 hover:border-sky-300 hover:text-sky-700">
            ← {t("p18.buddy.goMyLearning")}
          </Link>
          <span className="rounded-full bg-sky-100 px-3 py-1 text-xs font-black text-sky-800">{t("p18.buddy.weeklyGoal", { n: weekly.count, goal: BUDDY_WEEKLY_GOAL })}</span>
        </div>

        <div className="mt-4 text-center">
          <h1 className="text-2xl font-black tracking-tight text-slate-900 md:text-3xl">{t("p18.buddy.title")}</h1>
          <p className="mt-2 break-keep text-sm font-semibold text-slate-600">{t("p18.buddy.subtitle")}</p>
        </div>

        {state.loading ? (
          <div data-testid="buddy-loading" className="mt-6 rounded-3xl border-2 border-sky-100 bg-white p-6">
            <div className="h-6 w-48 animate-pulse rounded bg-sky-100" />
            <div className="mt-4 h-24 animate-pulse rounded-2xl bg-slate-100" />
          </div>
        ) : null}

        {!state.loading && state.error ? (
          <p data-testid="buddy-error" className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700">{state.error}</p>
        ) : null}

        {!state.loading && !state.error && data ? (
          <div className="mt-6 space-y-4">
            {data.approval && data.approval.approved === false ? (
              <p data-testid="buddy-not-approved" className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-black text-amber-800">🔒 {t("p18.buddy.notApprovedNote")}</p>
            ) : null}
            {!data.schedule || !data.schedule.valid ? (
              <p data-testid="buddy-no-schedule" className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs font-bold text-slate-600">🗓️ {t("p18.buddy.noScheduleNote")}</p>
            ) : null}

            {/* 오늘의 짝꿍 */}
            <div className={`rounded-3xl border-2 p-4 shadow-sm md:p-5 ${partner ? "border-sky-300 bg-gradient-to-br from-sky-50 via-white to-indigo-50" : "border-amber-300 bg-gradient-to-br from-amber-50 via-white to-orange-50"}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-black text-slate-500">{t("p18.buddy.partnerLabel")}</p>
                <span data-testid="buddy-partner-badge" className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-black ${partner ? "bg-sky-500 text-white" : "bg-amber-500 text-white"}`}>
                  {partner ? t("p18.buddy.partnerStudent") : t("p18.buddy.aiFallbackBadge")}
                </span>
              </div>
              <div data-testid="buddy-partner" data-type={partnerType} data-uid={partner ? partner.uid : AI_BUDDY.uid} className="mt-2 flex items-center gap-3">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white text-3xl shadow ring-1 ring-slate-200">{partner ? "🙋" : AI_BUDDY.emoji}</span>
                <div className="min-w-0">
                  <p className="truncate text-base font-black text-slate-900">{partnerName}</p>
                  {partner ? (
                    <p className="mt-0.5 text-xs font-bold text-slate-600">
                      {t("p18.buddy.partnerSameLevel")} · {t("p18.buddy.partnerOverlap", { n: partner.overlap })} · {data.partnerSession?.completed ? t("p18.buddy.partnerDoneToday") : t("p18.buddy.partnerNotYet")}
                    </p>
                  ) : (
                    <p className="mt-0.5 break-keep text-xs font-bold text-amber-800">{t("p18.buddy.aiDesc")}</p>
                  )}
                </div>
              </div>
            </div>

            {/* 오늘의 3문장 */}
            <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
              <h2 className="text-base font-black text-slate-900">🗣️ {t("p18.buddy.sentencesTitle")}</h2>
              <ol className="mt-3 space-y-2">
                {state.sentences.map((s, i) => (
                  <li key={s.id || i} data-testid="buddy-sentence" data-n={s.no} className="flex items-start gap-3 rounded-2xl border-2 border-sky-100 bg-sky-50/60 px-3 py-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-500 text-sm font-black text-white">{s.no}</span>
                    <div className="min-w-0 flex-1">
                      <p className="break-keep text-base font-black text-slate-900">{s.sentence}</p>
                      {s.meaning ? <p className="mt-0.5 break-keep text-xs font-bold text-slate-500">{s.meaning}</p> : null}
                    </div>
                    <button
                      type="button"
                      data-testid="buddy-sentence-listen"
                      onClick={() => speakKorean(s.sentence)}
                      className="min-h-[40px] shrink-0 rounded-xl border border-sky-300 bg-white px-2.5 text-xs font-black text-sky-700 hover:bg-sky-50"
                    >
                      🔊 {t("p18.buddy.listen")}
                    </button>
                  </li>
                ))}
              </ol>
            </div>

            {/* 2분 타이머 */}
            <div className="rounded-3xl border-2 border-indigo-200 bg-white p-4 shadow-sm md:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-black text-slate-900">⏱️ {t("p18.buddy.timerTitle")}</h2>
                <span data-testid="buddy-timer" data-seconds={seconds} data-done={timerFinished ? "1" : "0"} data-running={running ? "1" : "0"} className="font-mono text-3xl font-black text-indigo-700">
                  {buddyTimerLabel(seconds)}
                </span>
              </div>
              <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-slate-100">
                <div className={`h-full rounded-full transition-all ${timerFinished ? "bg-emerald-500" : "bg-indigo-500"}`} style={{ width: `${timerFinished ? 100 : progPct}%` }} />
              </div>
              <p data-testid="buddy-timer-status" className="mt-2 break-keep text-xs font-bold text-slate-600">
                {timerFinished ? `🎉 ${t("p18.buddy.timerDone")}` : running ? `🗣️ ${t("p18.buddy.timerRunning", { time: buddyTimerLabel(seconds) })}` : "👇"}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {!running ? (
                  <button type="button" data-testid="buddy-start" onClick={startTimer} disabled={timerFinished} className="min-h-[48px] rounded-2xl bg-indigo-600 px-5 text-sm font-black text-white shadow hover:bg-indigo-700 disabled:opacity-40">
                    ▶️ {t("p18.buddy.timerStart")}
                  </button>
                ) : (
                  <button type="button" data-testid="buddy-pause" onClick={() => setRunning(false)} className="min-h-[48px] rounded-2xl border-2 border-indigo-300 bg-white px-5 text-sm font-black text-indigo-700 hover:bg-indigo-50">
                    ⏸️ {t("p18.buddy.timerPause")}
                  </button>
                )}
                {!running && seconds < BUDDY_SECONDS && !timerFinished ? (
                  <button type="button" data-testid="buddy-resume" onClick={() => setRunning(true)} className="min-h-[48px] rounded-2xl border-2 border-indigo-300 bg-white px-5 text-sm font-black text-indigo-700 hover:bg-indigo-50">
                    ▶️ {t("p18.buddy.timerResume")}
                  </button>
                ) : null}
                <button type="button" data-testid="buddy-reset" onClick={resetTimer} className="min-h-[48px] rounded-2xl border border-slate-200 bg-white px-4 text-sm font-black text-slate-600 hover:bg-slate-50">
                  ↺ {t("p18.buddy.timerReset")}
                </button>
              </div>
            </div>

            {/* 응원 + 완료 체크 */}
            <div className="rounded-3xl border-2 border-emerald-200 bg-white p-4 shadow-sm md:p-5">
              <h2 className="text-base font-black text-slate-900">🎉 {t("p18.buddy.cheerTitle")}</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {BUDDY_CHEERS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    data-testid={`buddy-cheer-${c.id}`}
                    onClick={() => setCheer(c.id)}
                    className={`min-h-[48px] rounded-2xl border-2 px-4 text-sm font-black transition ${cheer === c.id ? "border-emerald-500 bg-emerald-50 text-emerald-800" : "border-slate-200 bg-white text-slate-700 hover:border-emerald-300"}`}
                  >
                    {c.emoji} {t(c.key)}
                  </button>
                ))}
              </div>
              <p className="mt-2 break-keep text-[11px] font-bold text-slate-400">{t("p18.buddy.logNote")}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="buddy-complete"
                  onClick={handleComplete}
                  disabled={saving}
                  className="min-h-[52px] rounded-2xl bg-emerald-600 px-6 text-base font-black text-white shadow hover:bg-emerald-700 disabled:opacity-50"
                >
                  {saving ? "…" : `✅ ${t("p18.buddy.completeBtn")}`}
                </button>
                <Link to="/auto-course" className="min-h-[52px] inline-flex items-center rounded-2xl border-2 border-emerald-300 bg-white px-5 text-sm font-black text-emerald-700 hover:bg-emerald-50">
                  🎯 {t("p18.buddy.goCourse")} →
                </Link>
              </div>
              {completed ? (
                <div data-testid="buddy-completed" data-logged="1" className="mt-3 rounded-2xl border-2 border-emerald-300 bg-emerald-50 px-4 py-3 text-center">
                  <p className="text-sm font-black text-emerald-800">{t("p18.buddy.completedTitle")}</p>
                  <p className="mt-0.5 text-xs font-bold text-emerald-700">{t("p18.buddy.completedDesc", { n: weekly.count, goal: BUDDY_WEEKLY_GOAL })}</p>
                </div>
              ) : null}
              {notice ? <p className="mt-2 text-xs font-bold text-rose-600">{notice}</p> : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
