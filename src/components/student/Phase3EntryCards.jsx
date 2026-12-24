import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { getMyCertificate2027, loadMyCertificateEligibility2027 } from "@/lib/certificate2027Service";
import { loadMyBuddyData } from "@/lib/buddyChatService";
import { countBuddySessionsThisWeek } from "@/lib/buddyChat";
import { loadMyCareerProfile } from "@/lib/careerCenterService";

/**
 * 🎓💬💼 3단계 원스톱 진입 카드 3장 — 마이페이지(#/my-learning) 2단계 카드 아래
 *   ① 🎓 1년 수료증  ② 💬 짝꿍 2분 대화  ③ 💼 말문클릭 취업센터 (인재 카드 공개 동의 상태 표시)
 */
export default function Phase3EntryCards() {
  const { user, isAuthenticated } = useAuth();
  const { t } = useI18n();
  const uid = isAuthenticated ? user?.id || "" : "";

  const [state, setState] = useState({ loading: true, cert: null, certEligibility: null, approval: null, buddy: null, career: null });

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!uid) {
        setState({ loading: false, cert: null, certEligibility: null, approval: null, buddy: null, career: null });
        return;
      }
      try {
        const [cert, certData, buddy, career] = await Promise.all([
          getMyCertificate2027(uid),
          loadMyCertificateEligibility2027(uid, { email: user?.email || "" }),
          loadMyBuddyData(uid, user?.email || "").catch(() => null),
          loadMyCareerProfile(uid).catch(() => null),
        ]);
        if (alive) {
          setState({
            loading: false,
            cert: cert || null,
            certEligibility: certData.eligibility || null,
            approval: certData.approval || null,
            buddy: buddy || null,
            career: career || null,
          });
        }
      } catch (e) {
        if (alive) setState({ loading: false, cert: null, certEligibility: null, approval: null, buddy: null, career: null });
      }
    })();
    return () => { alive = false; };
  }, [uid, user?.email]);

  const { loading, cert, certEligibility, approval, buddy, career } = state;

  const certStatus = useMemo(() => {
    if (cert && cert.status === "active") return { kind: "issued", cert };
    if (cert && cert.status === "revoked") return { kind: "revoked", cert };
    if (approval && approval.approved === false) return { kind: "not_approved" };
    if (certEligibility && certEligibility.eligible) return { kind: "eligible" };
    return { kind: "locked", eligibility: certEligibility };
  }, [cert, certEligibility, approval]);

  const buddyDoneToday = !!(buddy && buddy.todaySession && buddy.todaySession.completed);
  const buddyWeekly = buddy ? countBuddySessionsThisWeek(buddy.sessions || []) : { count: 0, goal: 2 };
  const careerConsent = !!(career && career.public_consent);

  return (
    <section data-testid="phase3-entry-cards" data-loaded={loading ? "0" : "1"} className="mt-3 grid gap-3 md:grid-cols-3">
      {/* ① 🎓 1년 수료증 */}
      <Link
        to="/my-certificate"
        data-testid="entry-certificate"
        data-status={certStatus.kind}
        className={`group flex flex-col rounded-2xl border-2 p-4 shadow-sm transition hover:shadow-md ${
          certStatus.kind === "issued" ? "border-indigo-300 bg-gradient-to-br from-indigo-50 to-white hover:border-indigo-500" : certStatus.kind === "not_approved" ? "border-amber-200 bg-white hover:border-amber-400" : "border-slate-200 bg-white hover:border-indigo-300"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-2xl">🎓</span>
          <span className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-black ${
            certStatus.kind === "issued" ? "bg-indigo-600 text-white" : certStatus.kind === "not_approved" ? "bg-amber-500 text-white" : "bg-slate-100 text-slate-500"
          }`}>
            {certStatus.kind === "issued" ? t("p18.certificate.entryIssued") : certStatus.kind === "not_approved" ? t("p18.approved.lockBadge") : `🔒 ${t("p18.certificate.entryLocked")}`}
          </span>
        </div>
        <h3 className="mt-2 text-base font-black text-slate-900">{t("p18.certificate.entryTitle")}</h3>
        <p className="mt-0.5 break-keep text-[11.5px] font-bold text-slate-500">{t("p18.certificate.entryDesc")}</p>
        <div className="mt-auto pt-3">
          {certStatus.kind === "issued" ? (
            <p data-testid="entry-certificate-status" className="font-mono text-xs font-black text-indigo-700">{certStatus.cert.cert_no} · {certStatus.cert.grade}</p>
          ) : certStatus.kind === "not_approved" ? (
            <p data-testid="entry-certificate-status" className="text-xs font-black text-amber-700">🔒 {t("p18.approved.lockedTitle")}</p>
          ) : certStatus.kind === "revoked" ? (
            <p data-testid="entry-certificate-status" className="text-xs font-black text-rose-700">⛔ {t("p18.certificate.statusRevoked")}</p>
          ) : (
            <p data-testid="entry-certificate-status" className="text-xs font-black text-slate-600">
              {t("p18.certificate.cond1Title")} · {t("p18.certificate.cond2Title")}
            </p>
          )}
          <p className="mt-1 text-xs font-black text-indigo-600 group-hover:underline">{t("p18.certificate.entryOpen")} →</p>
        </div>
      </Link>

      {/* ② 💬 짝꿍 2분 대화 */}
      <Link
        to="/buddy-chat"
        data-testid="entry-buddy"
        data-status={buddyDoneToday ? "done" : "open"}
        data-partner={(buddy && buddy.partner) ? "student" : "ai"}
        className={`group flex flex-col rounded-2xl border-2 p-4 shadow-sm transition hover:shadow-md ${
          buddyDoneToday ? "border-emerald-300 bg-gradient-to-br from-emerald-50 to-white hover:border-emerald-500" : "border-sky-200 bg-white hover:border-sky-400"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-2xl">💬</span>
          <span className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-black ${buddyDoneToday ? "bg-emerald-500 text-white" : "bg-sky-100 text-sky-700"}`}>
            {buddyDoneToday ? t("p18.buddy.entryDone") : t("p18.buddy.entryWeekly", { n: buddyWeekly.count, goal: buddyWeekly.goal })}
          </span>
        </div>
        <h3 className="mt-2 text-base font-black text-slate-900">{t("p18.buddy.entryTitle")}</h3>
        <p className="mt-0.5 break-keep text-[11.5px] font-bold text-slate-500">{t("p18.buddy.entryDesc")}</p>
        <div className="mt-auto pt-3">
          <p data-testid="entry-buddy-status" className="text-xs font-black text-slate-700">
            {buddy && buddy.partner ? `👥 ${buddy.partner.name}` : `🤖 ${t("p18.buddy.aiFallbackBadge")}`} · {t("p18.buddy.weeklyGoal", { n: buddyWeekly.count, goal: buddyWeekly.goal })}
          </p>
          <p className="mt-1 text-xs font-black text-sky-600 group-hover:underline">{t("p18.buddy.entryOpen")} →</p>
        </div>
      </Link>

      {/* ③ 💼 말문클릭 취업센터 */}
      <Link
        to="/career-center"
        data-testid="entry-career"
        data-consent={careerConsent ? "on" : "off"}
        className={`group flex flex-col rounded-2xl border-2 p-4 shadow-sm transition hover:shadow-md ${
          careerConsent ? "border-violet-300 bg-gradient-to-br from-violet-50 to-white hover:border-violet-500" : "border-violet-200 bg-white hover:border-violet-400"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-2xl">💼</span>
          <span className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-black ${careerConsent ? "bg-violet-600 text-white" : "bg-slate-100 text-slate-500"}`}>
            {careerConsent ? t("p18.career.entryConsentOn") : t("p18.career.entryConsentOff")}
          </span>
        </div>
        <h3 className="mt-2 text-base font-black text-slate-900">{t("p18.career.entryTitle")}</h3>
        <p className="mt-0.5 break-keep text-[11.5px] font-bold text-slate-500">{t("p18.career.entryDesc")}</p>
        <div className="mt-auto pt-3">
          <p data-testid="entry-career-status" className="text-xs font-black text-slate-700">
            {careerConsent ? t("p18.career.myCardConsentOn") : t("p18.career.myCardConsentOff")}
          </p>
          <p className="mt-1 text-xs font-black text-violet-600 group-hover:underline">{t("p18.career.entryOpen")} →</p>
        </div>
      </Link>
    </section>
  );
}
