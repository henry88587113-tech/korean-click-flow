import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { loadMyExamResults, readExamDraft } from "@/lib/levelExamService";
import { loadMyLearningLog, loadMyStudySchedule } from "@/lib/autoStudyService";
import { getMyCard } from "@/lib/studentIdService";
import { loadMyApproval2027 } from "@/lib/approval2027Service";
import { ID_CONDITIONS, analyzeEligibility, kstDateLabel } from "@/lib/studentIdCard";
import { EXAM_PASS_SCORE, gradeForScore } from "@/lib/levelExam";
import {
  kstWeekStart,
  makeThursdayRoomCode,
  nextThursdayKey,
  slotById,
} from "@/lib/thursdayEscape";

/**
 * 📝🪪🚪 2단계 원스톱 진입 카드 3장 — 마이페이지(#/my-learning) 1단계 자동 학습 카드 바로 아래
 *   ① 📝 레벨 종합 시험  ② 🪪 내 학생증  ③ 🚪 목요일 방탈출
 *   불빛 진행 상태·잠금 조건 게이지·다음 모임 시간을 한눈에.
 */
export default function Phase2EntryCards() {
  const { user, isAuthenticated } = useAuth();
  const { t, lang } = useI18n();
  const uid = isAuthenticated ? user?.id || "" : "";

  const [state, setState] = useState({ loading: true, results: [], eligibility: null, card: null, draft: null, schedule: null, approval: null });
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!uid) {
        setState({ loading: false, results: [], eligibility: null, card: null, draft: null, schedule: null, approval: null });
        return;
      }
      try {
        const [schedule, results, card, approval] = await Promise.all([
          loadMyStudySchedule(uid),
          loadMyExamResults(uid),
          getMyCard(uid),
          loadMyApproval2027(uid, user?.email || ""),
        ]);
        const log = await loadMyLearningLog(uid, { startDate: (schedule && schedule.start_date) || "" });
        const eligibility = analyzeEligibility({ examResults: results, log, schedule, nowMs: Date.now(), approved: approval.approved === true });
        const draft = readExamDraft(uid);
        if (alive) setState({ loading: false, results: results || [], eligibility, card, draft, schedule, approval });
        if (alive) setNowMs(Date.now());
      } catch (e) {
        if (alive) setState({ loading: false, results: [], eligibility: null, card: null, draft: null, schedule: null, approval: null });
      }
    })();
    return () => { alive = false; };
  }, [uid]);

  const { loading, results, eligibility, card, draft, schedule, approval } = state;

  // 📝 시험 카드 상태 — 최고 점수 기준(통과 여부·등급은 최고 기록으로 판단)
  const examStatus = useMemo(() => {
    if (draft) return { kind: "progress", done: Object.keys(draft.answers || {}).length, total: 120 };
    if (results && results.length) {
      const best = [...results].sort((a, b) => (Number(b.score100) || 0) - (Number(a.score100) || 0))[0];
      const g = gradeForScore(best.score100);
      return { kind: "done", score: best.score100, grade: g.id, label: t(g.nameKey), passed: !!best.passed || best.score100 >= EXAM_PASS_SCORE, date: kstDateLabel(best.finished_at || best.created_at) };
    }
    return { kind: "none" };
  }, [draft, results, t]);

  // 🪪 학생증 카드 상태
  const idStatus = useMemo(() => {
    if (card && card.status === "active") return { kind: "issued", card };
    if (card && card.status === "revoked") return { kind: "revoked", card };
    if (approval && approval.approved === false) return { kind: "not_approved", exam: null, study: null };
    return { kind: "locked", exam: eligibility?.conditions?.find((c) => c.id === "exam"), study: eligibility?.conditions?.find((c) => c.id === "study") };
  }, [card, eligibility, approval]);

  // 🚪 목요일 방탈출 — 다음(또는 오늘) 목요일·내 레벨 슬롯
  const thu = useMemo(() => {
    const nextKey = nextThursdayKey(nowMs);
    const weekStart = kstWeekStart(Date.parse(`${nextKey}T12:00:00+09:00`) || nowMs);
    const level = schedule?.level === "intermediate" ? "intermediate" : "beginner";
    const slot = slotById(level);
    const code = makeThursdayRoomCode(weekStart, slot.id);
    return { dateKey: nextKey, level, slot, code };
  }, [nowMs, schedule]);

  const thuHref = `/thursday-escape?room=${thu.code}&lang=${lang}`;
  const thuDateLabel = (() => {
    try {
      return new Date(`${thu.dateKey}T12:00:00+09:00`).toLocaleDateString(lang === "ko" ? "ko-KR" : undefined, { month: "long", day: "numeric", weekday: "short" });
    } catch (e) {
      return thu.dateKey;
    }
  })();

  return (
    <section data-testid="phase2-entry-cards" data-loaded={loading ? "0" : "1"} className="mt-4 grid gap-3 md:grid-cols-3">
      {/* ① 📝 레벨 종합 시험 */}
      <Link
        to="/level-exam"
        data-testid="entry-level-exam"
        data-status={examStatus.kind}
        className="group flex flex-col rounded-2xl border-2 border-indigo-200 bg-white p-4 shadow-sm transition hover:border-indigo-400 hover:shadow-md"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-2xl">📝</span>
          <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[10.5px] font-black text-indigo-700">6 × 20 = 120</span>
        </div>
        <h3 className="mt-2 text-base font-black text-slate-900">{t("p16.levelExam.entryTitle")}</h3>
        <p className="mt-0.5 break-keep text-[11.5px] font-bold text-slate-500">{t("p16.levelExam.entryDesc")}</p>
        <div className="mt-auto pt-3">
          {examStatus.kind === "progress" ? (
            <p data-testid="entry-exam-status" className="text-xs font-black text-amber-700">🟡 {t("p16.levelExam.entryStatusProgress", { done: examStatus.done, total: examStatus.total })}</p>
          ) : examStatus.kind === "done" ? (
            <p data-testid="entry-exam-status" className="text-xs font-black text-slate-800">
              {examStatus.passed ? "🟢" : "🔴"} {t("p16.levelExam.entryStatusDone", { score: examStatus.score, grade: examStatus.grade, label: examStatus.label })}
            </p>
          ) : (
            <p data-testid="entry-exam-status" className="text-xs font-black text-slate-500">⚪ {t("p16.levelExam.entryStatusNone")}</p>
          )}
          <p className="mt-1 text-xs font-black text-indigo-600 group-hover:underline">{t("p16.levelExam.entryStart")} →</p>
        </div>
      </Link>

      {/* ② 🪪 내 학생증 */}
      <Link
        to="/my-student-id"
        data-testid="entry-student-id"
        data-status={idStatus.kind}
        className={`group flex flex-col rounded-2xl border-2 p-4 shadow-sm transition hover:shadow-md ${
          idStatus.kind === "issued" ? "border-emerald-300 bg-gradient-to-br from-emerald-50 to-white hover:border-emerald-500" : "border-slate-200 bg-white hover:border-amber-400"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-2xl">🪪</span>
          <span className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-black ${idStatus.kind === "issued" ? "bg-emerald-500 text-white" : idStatus.kind === "not_approved" ? "bg-amber-500 text-white" : "bg-slate-100 text-slate-500"}`}>
            {idStatus.kind === "issued" ? t("p16.studentId.entryIssued") : idStatus.kind === "revoked" ? t("p16.studentId.statusRevoked") : idStatus.kind === "not_approved" ? t("p18.approved.lockBadge") : `🔒 ${t("p16.studentId.entryLocked")}`}
          </span>
        </div>
        <h3 className="mt-2 text-base font-black text-slate-900">{t("p16.studentId.entryTitle")}</h3>
        <p className="mt-0.5 break-keep text-[11.5px] font-bold text-slate-500">{t("p16.studentId.entryDesc")}</p>
        <div className="mt-auto pt-3">
          {idStatus.kind === "issued" ? (
            <p data-testid="entry-student-id-status" className="font-mono text-xs font-black text-emerald-700">{idStatus.card.card_no} · {idStatus.card.grade}</p>
          ) : idStatus.kind === "revoked" ? (
            <p data-testid="entry-student-id-status" className="text-xs font-black text-rose-700">⛔ {t("p16.studentId.statusRevoked")}</p>
          ) : idStatus.kind === "not_approved" ? (
            <p data-testid="entry-student-id-status" className="break-keep text-[11px] font-black text-amber-700">🔒 {t("p18.approved.lockedDesc")}</p>
          ) : (
            <div data-testid="entry-student-id-status" className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <span className="w-24 shrink-0 text-[10px] font-black text-slate-500">① {t("p16.studentId.cond1Short", { score: EXAM_PASS_SCORE })}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-400" style={{ width: `${idStatus.exam?.progressPct ?? 0}%` }} /></div>
                <span className="w-12 shrink-0 text-right text-[10px] font-black text-slate-600">{idStatus.exam?.hasAttempt ? `${idStatus.exam.current}/${EXAM_PASS_SCORE}` : `0/${EXAM_PASS_SCORE}`}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-24 shrink-0 text-[10px] font-black text-slate-500">② {t("p16.studentId.cond2Short", { need: ID_CONDITIONS.recentCoursesRequired })}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-amber-400" style={{ width: `${idStatus.study?.progressPct ?? 0}%` }} /></div>
                <span className="w-12 shrink-0 text-right text-[10px] font-black text-slate-600">{idStatus.study?.current ?? 0}/{ID_CONDITIONS.recentCoursesRequired}</span>
              </div>
            </div>
          )}
          <p className="mt-1.5 text-xs font-black text-emerald-600 group-hover:underline">{t("p16.studentId.entryOpen")} →</p>
        </div>
      </Link>

      {/* ③ 🚪 목요일 방탈출 */}
      <Link
        to={thuHref}
        data-testid="entry-thu-escape"
        data-room-code={thu.code}
        className="group flex flex-col rounded-2xl border-2 border-sky-200 bg-white p-4 shadow-sm transition hover:border-sky-400 hover:shadow-md"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-2xl">🚪</span>
          <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[10.5px] font-black text-sky-700">{t("p16.thuEscape.entryBadge")}</span>
        </div>
        <h3 className="mt-2 text-base font-black text-slate-900">{t("p16.thuEscape.entryTitle")}</h3>
        <p className="mt-0.5 break-keep text-[11.5px] font-bold text-slate-500">{t("p16.thuEscape.entryDesc")}</p>
        <div className="mt-auto pt-3">
          <p data-testid="entry-thu-escape-status" className="text-xs font-black text-slate-700">
            🗓️ {thuDateLabel} · {thu.level === "intermediate" ? "🚀" : "🌱"} {t(thu.slot.titleKey)} {thu.slot.timeLabel}
          </p>
          <p className="mt-0.5 text-[10.5px] font-bold text-slate-400">{t("p16.thuEscape.entryCodeLine", { code: thu.code })}</p>
          <p className="mt-1 text-xs font-black text-sky-600 group-hover:underline">{t("p16.thuEscape.entryGo")} →</p>
        </div>
      </Link>
    </section>
  );
}
