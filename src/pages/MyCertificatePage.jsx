import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { useUserProfile } from "@/hooks/useUserProfile";
import Certificate2027Art from "@/components/certificate/Certificate2027Art";
import { EXAM_PASS_SCORE } from "@/lib/levelExam";
import { GRADE_BANDS } from "@/lib/levelExam";
import { CERT_CONDITIONS } from "@/lib/certificate2027";
import { INQUIRY_EMAIL } from "@/lib/approval2027";
import {
  ensureCertificate2027,
  getMyCertificate2027,
  loadMyCertificateEligibility2027,
  updateCertificateHolder,
} from "@/lib/certificate2027Service";

/**
 * 🎓 내 1년 수료증 (#/my-certificate)
 *   · 2027 정식 승인 학생만: 조건 ① 12개월(D+365·관리자 예외) ② 종합 시험 60점+ ③ 주 3회 자동 코스 성실 이행 70%
 *   · 미승인(일반/외부 학생) → 🔒 2027 정식 학생 전용 + [발급 문의하기]
 *   · 조건 미달 → 잠금 + 남은 조건 게이지 · 충족 → 자동 발급(고유 번호 KC-CERT-2027-XXXX)
 */
export default function MyCertificatePage() {
  const { user, isAuthenticated } = useAuth();
  const { t, lang } = useI18n();
  const { profile, profileLoading } = useUserProfile();
  const uid = isAuthenticated ? user?.id || "" : "";

  const [loading, setLoading] = useState(true);
  const [cert, setCert] = useState(null);
  const [eligibility, setEligibility] = useState(null);
  const [approval, setApproval] = useState(null);
  const [justIssued, setJustIssued] = useState(false);
  const [needsApproval, setNeedsApproval] = useState(false);
  const [error, setError] = useState("");
  const [nameDraft, setNameDraft] = useState("");
  const [nameSaved, setNameSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const cardRef = useRef(null);
  const ranRef = useRef(false);

  const load = useCallback(async () => {
    if (!uid) return;
    setLoading(true);
    setError("");
    try {
      const res = await ensureCertificate2027(uid, { user, profile });
      setCert(res.cert || null);
      setEligibility(res.eligibility || null);
      setApproval(res.approval || null);
      setJustIssued(!!res.issued);
      setNeedsApproval(!!res.needsApproval || (res.approval && res.approval.approved === false));
      setNameDraft((res.cert && res.cert.holder_name) || "");
      if (res.error && res.error !== "no_uid") setError(res.error);
    } catch (e) {
      try {
        const [c, el] = await Promise.all([getMyCertificate2027(uid), loadMyCertificateEligibility2027(uid, { email: user?.email || "" })]);
        setCert(c);
        setEligibility(el.eligibility || null);
        setApproval(el.approval || null);
        setNeedsApproval(!(el.approval && el.approval.approved));
      } catch (e2) {
        setError(t("p18.certificate.loadError"));
      }
    } finally {
      setLoading(false);
    }
  }, [uid, user, profile, t]);

  useEffect(() => {
    if (!uid) return;
    if (profileLoading) return;
    if (ranRef.current) return;
    ranRef.current = true;
    load();
  }, [uid, profileLoading, load]);

  const handleSaveName = async () => {
    if (!cert || busy) return;
    const name = nameDraft.trim();
    if (!name) return;
    setBusy(true);
    setNameSaved("");
    try {
      const res = await updateCertificateHolder(cert.cert_no, name);
      if (res.ok) {
        setCert({ ...cert, holder_name: name });
        setNameSaved(t("p18.certificate.savedName"));
      } else {
        setError(t("p18.certificate.saveNameError"));
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePng = async () => {
    try { await cardRef.current?.exportPng(); } catch (e) { /* noop */ }
  };
  const handlePrint = async () => {
    try { await cardRef.current?.print(); } catch (e) { /* noop */ }
  };

  const verifyUrl = (() => {
    if (!cert) return "";
    try {
      return `${window.location.origin}${window.location.pathname}#/verify/certificate/${cert.cert_no}`;
    } catch (e) {
      return "";
    }
  })();

  const condMonths = eligibility?.conditions?.find((c) => c.id === "months");
  const condExam = eligibility?.conditions?.find((c) => c.id === "exam");
  const condAttendance = eligibility?.conditions?.find((c) => c.id === "attendance");
  const activeCert = cert && cert.status === "active";
  const revokedCert = cert && cert.status === "revoked";
  const approved = approval ? approval.approved === true : !needsApproval;

  const inquiryMailto = `mailto:${INQUIRY_EMAIL}?subject=${encodeURIComponent("[코리언클릭 2027] 학생증·수료증 발급 문의")}`;

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <SiteHeader />
      <div className="mx-auto max-w-3xl px-4 py-8 md:py-12">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link to="/my-learning" data-testid="certificate-back" className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-black text-slate-600 hover:border-indigo-300 hover:text-indigo-700">
            ← {t("p18.certificate.goMyLearning")}
          </Link>
          <Link to="/my-student-id" data-testid="certificate-go-student-id" className="rounded-full bg-sky-100 px-3 py-1 text-xs font-black text-sky-800 hover:bg-sky-200">
            🪪 {t("p18.certificate.goStudentId")}
          </Link>
        </div>

        <div className="mt-4 text-center">
          <h1 className="text-2xl font-black tracking-tight text-slate-900 md:text-3xl">{t("p18.certificate.title")}</h1>
          <p className="mt-2 break-keep text-sm font-semibold text-slate-600">{t("p18.certificate.subtitle")}</p>
        </div>

        {error ? <p data-testid="certificate-error" className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700">{error}</p> : null}

        {loading ? (
          <div data-testid="certificate-loading" className="mt-6 rounded-3xl border-2 border-indigo-100 bg-white p-6">
            <div className="h-6 w-48 animate-pulse rounded bg-indigo-100" />
            <div className="mt-4 aspect-[1020/642] w-full animate-pulse rounded-2xl bg-slate-100" />
          </div>
        ) : null}

        {!loading && activeCert ? (
          <div data-testid="certificate-issued" data-cert-no={cert.cert_no} className="mt-6 space-y-4">
            {justIssued ? (
              <p data-testid="certificate-just-issued" className="rounded-2xl border-2 border-indigo-300 bg-indigo-50 px-4 py-3 text-center text-sm font-black text-indigo-800">
                🎉 {t("p18.certificate.justIssued")}
              </p>
            ) : null}

            <div className="rounded-3xl border-2 border-indigo-200 bg-gradient-to-br from-indigo-50 via-white to-sky-50 p-3 shadow-md md:p-5">
              <Certificate2027Art ref={cardRef} cert={cert} lang={lang} />
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-4 md:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2" data-testid="certificate-number-line">
                <div>
                  <p className="text-[11px] font-black text-slate-500">{t("p18.certificate.certNoLabel")}</p>
                  <p className="font-mono text-lg font-black text-slate-900" data-testid="certificate-number-text">{cert.cert_no}</p>
                </div>
                <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-black text-indigo-700">✔ {t("p18.certificate.verifiedMark")}</span>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-600">{t("p18.certificate.issuedAt")} {cert.issued_at ? new Date(cert.issued_at).toLocaleDateString("ko-KR") : "—"}</span>
              </div>
              <p className="mt-1 text-xs font-bold text-slate-500">
                {cert.grade} {lang === "ko" ? cert.grade_label : ((GRADE_BANDS.find((b) => b.id === cert.grade) && t(GRADE_BANDS.find((b) => b.id === cert.grade).nameKey)) || cert.grade_label)}
              </p>

              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" data-testid="certificate-png" onClick={handlePng} className="min-h-[48px] rounded-2xl bg-indigo-600 px-4 text-sm font-black text-white shadow hover:bg-indigo-700">
                  ⬇️ {t("p18.certificate.downloadPng")}
                </button>
                <button type="button" data-testid="certificate-print" onClick={handlePrint} className="min-h-[48px] rounded-2xl border-2 border-indigo-300 bg-white px-4 text-sm font-black text-indigo-700 hover:bg-indigo-50">
                  🖨️ {t("p18.certificate.print")}
                </button>
              </div>

              <div className="mt-4 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200">
                <label className="text-[11px] font-black text-slate-500" htmlFor="certificate-holder">{t("p18.certificate.holderLabel")}</label>
                <div className="mt-1 flex flex-col gap-2 sm:flex-row">
                  <input
                    id="certificate-holder"
                    data-testid="certificate-holder-input"
                    value={nameDraft}
                    maxLength={24}
                    onChange={(e) => { setNameDraft(e.target.value); setNameSaved(""); }}
                    placeholder={t("p18.certificate.holderPlaceholder")}
                    className="min-h-[48px] flex-1 rounded-xl border-2 border-slate-200 bg-white px-3 text-sm font-bold text-slate-900 outline-none focus:border-indigo-400"
                  />
                  <button
                    type="button"
                    data-testid="certificate-holder-save"
                    onClick={handleSaveName}
                    disabled={busy || !nameDraft.trim() || nameDraft.trim() === cert.holder_name}
                    className="min-h-[48px] rounded-xl bg-slate-900 px-4 text-sm font-black text-white disabled:opacity-40"
                  >
                    {t("p18.certificate.saveHolder")}
                  </button>
                </div>
                {nameSaved ? <p className="mt-1 text-[11px] font-bold text-indigo-700">{nameSaved}</p> : null}
              </div>

              {verifyUrl ? (
                <div className="mt-3 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200">
                  <p className="text-[11px] font-black text-slate-500">{t("p18.certificate.verifyLink")}</p>
                  <a href={verifyUrl} data-testid="certificate-verify-link" className="mt-1 block break-all font-mono text-[11px] font-bold text-indigo-600 underline">{verifyUrl}</a>
                </div>
              ) : null}

              <p className="mt-3 break-keep text-[11px] font-bold text-slate-400">{t("p18.certificate.sealNote")}</p>
            </div>
          </div>
        ) : null}

        {!loading && revokedCert ? (
          <div data-testid="certificate-revoked" className="mt-6 space-y-4">
            <p className="rounded-2xl border-2 border-rose-300 bg-rose-50 px-4 py-3 text-center text-sm font-black text-rose-800">
              {t("p18.certificate.revokedTitle")}
            </p>
            <div className="rounded-3xl border border-slate-200 bg-white p-3 md:p-5">
              <Certificate2027Art cert={cert} lang={lang} />
            </div>
            <p className="break-keep text-center text-xs font-bold text-slate-500">
              {t("p18.certificate.revokedDesc")}
              {cert.revocation_reason ? ` (${cert.revocation_reason})` : ""}
            </p>
          </div>
        ) : null}

        {/* 미승인(일반/외부 학생) — 🔒 2027 정식 학생 전용 + 발급 문의하기 */}
        {!loading && !cert && !approved ? (
          <div data-testid="certificate-not-approved" className="mt-6 space-y-4">
            <div className="rounded-3xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 via-white to-orange-50 p-5 text-center shadow-md md:p-7">
              <span data-testid="certificate-lock-badge" className="inline-flex rounded-full bg-amber-500 px-3 py-1 text-xs font-black text-white">
                {t("p18.approved.lockBadge")}
              </span>
              <p className="mt-3 text-3xl">🔒</p>
              <h2 className="mt-1 text-lg font-black text-amber-900">{t("p18.approved.lockedTitle")}</h2>
              <p className="mt-2 break-keep text-sm font-bold text-amber-800">{t("p18.approved.lockedDesc")}</p>
              <div className="mt-4 flex flex-col items-center justify-center gap-2 sm:flex-row">
                <Link to="/recruit-2027" data-testid="certificate-apply-inquiry" className="inline-flex min-h-[48px] items-center justify-center rounded-2xl bg-amber-500 px-5 text-sm font-black text-white shadow hover:bg-amber-600">
                  📩 {t("p18.approved.applyInquiry")} →
                </Link>
                <a href={inquiryMailto} data-testid="certificate-mail-inquiry" className="inline-flex min-h-[48px] items-center justify-center rounded-2xl border-2 border-amber-300 bg-white px-5 text-sm font-black text-amber-800 hover:bg-amber-50">
                  ✉️ {t("p18.approved.mailInquiry")}
                </a>
              </div>
              <p className="mt-3 break-keep text-xs font-bold text-amber-700">{t("p18.approved.applyInquiryDesc")}</p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-center">
              <p className="break-keep text-xs font-black text-emerald-800">📝 {t("p18.approved.examFreeNote")}</p>
              <div className="mt-2 flex flex-wrap justify-center gap-2">
                <Link to="/level-exam" className="rounded-full bg-white px-3 py-1.5 text-xs font-black text-emerald-700 ring-1 ring-emerald-200">{t("p18.certificate.goExam")} →</Link>
                <Link to="/topik-mock" className="rounded-full bg-white px-3 py-1.5 text-xs font-black text-emerald-700 ring-1 ring-emerald-200">🏛️ TOPIK Mock →</Link>
                <Link to="/recruit-2027" className="rounded-full bg-white px-3 py-1.5 text-xs font-black text-emerald-700 ring-1 ring-emerald-200">{t("p18.approved.goRecruit")} →</Link>
              </div>
            </div>
            <p className="break-keep text-center text-[11px] font-bold text-slate-400">{t("p18.approved.adminNote")}</p>
          </div>
        ) : null}

        {/* 승인 학생이지만 조건 미달 — 잠금 + 조건 게이지 3개 */}
        {!loading && !cert && approved && eligibility ? (
          <div data-testid="certificate-locked" className="mt-6 space-y-4">
            <div className="rounded-3xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 via-white to-orange-50 p-4 text-center shadow-md md:p-6">
              <p className="text-3xl">🔒</p>
              <h2 className="mt-1 text-lg font-black text-amber-900">{t("p18.certificate.lockedTitle")}</h2>
              <p className="mt-1 break-keep text-xs font-bold text-amber-800">{t("p18.certificate.lockedDesc")}</p>
            </div>

            {/* 조건 ① 12개월 */}
            <div data-testid="certificate-cond-months" data-met={condMonths?.met ? "1" : "0"} className={`rounded-2xl border-2 p-4 ${condMonths?.met ? "border-emerald-300 bg-emerald-50" : "border-slate-200 bg-white"}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-black text-slate-800">① {t("p18.certificate.cond1Title")}</p>
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-black ${condMonths?.met ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-500"}`}>
                  {condMonths?.met ? `✓ ${t("p18.certificate.met")}` : `${t("p18.certificate.need")} ${condMonths?.remainingDays ?? 365}`}
                </span>
              </div>
              <p className="mt-1 break-keep text-xs font-bold text-slate-500">{t("p18.certificate.cond1Desc")}</p>
              <div className="mt-2 flex items-center gap-2">
                <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full rounded-full ${condMonths?.met ? "bg-emerald-500" : "bg-indigo-400"}`} style={{ width: `${condMonths?.progressPct ?? 0}%` }} />
                </div>
                <span className="w-28 shrink-0 text-right text-xs font-black text-slate-700" data-testid="certificate-cond-months-value">
                  {condMonths?.exception ? t("p18.certificate.cond1Exception") : condMonths?.startDate ? t("p18.certificate.cond1Value", { day: condMonths?.current ?? 0 }) : t("p18.certificate.cond1None")}
                </span>
              </div>
            </div>

            {/* 조건 ② 시험 */}
            <div data-testid="certificate-cond-exam" data-met={condExam?.met ? "1" : "0"} className={`rounded-2xl border-2 p-4 ${condExam?.met ? "border-emerald-300 bg-emerald-50" : "border-slate-200 bg-white"}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-black text-slate-800">② {t("p18.certificate.cond2Title")}</p>
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-black ${condExam?.met ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-500"}`}>
                  {condExam?.met ? `✓ ${t("p18.certificate.met")}` : `${t("p18.certificate.need")} ${condExam?.remaining ?? EXAM_PASS_SCORE}`}
                </span>
              </div>
              <p className="mt-1 break-keep text-xs font-bold text-slate-500">{t("p18.certificate.cond2Desc", { score: EXAM_PASS_SCORE })}</p>
              <div className="mt-2 flex items-center gap-2">
                <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full rounded-full ${condExam?.met ? "bg-emerald-500" : "bg-indigo-400"}`} style={{ width: `${condExam?.progressPct ?? 0}%` }} />
                </div>
                <span className="w-28 shrink-0 text-right text-xs font-black text-slate-700" data-testid="certificate-cond-exam-value">
                  {condExam?.hasAttempt ? t("p18.certificate.cond2Value", { score: condExam.current, need: EXAM_PASS_SCORE }) : t("p18.certificate.cond2None", { need: EXAM_PASS_SCORE })}
                </span>
              </div>
              <Link to="/level-exam" data-testid="certificate-go-exam" className="mt-3 inline-flex min-h-[48px] items-center justify-center rounded-2xl bg-indigo-600 px-5 text-sm font-black text-white shadow hover:bg-indigo-700">
                📝 {t("p18.certificate.goExam")} →
              </Link>
            </div>

            {/* 조건 ③ 주 3회 자동 코스 성실 이행 */}
            <div data-testid="certificate-cond-attendance" data-met={condAttendance?.met ? "1" : "0"} className={`rounded-2xl border-2 p-4 ${condAttendance?.met ? "border-emerald-300 bg-emerald-50" : "border-slate-200 bg-white"}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-black text-slate-800">③ {t("p18.certificate.cond3Title")}</p>
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-black ${condAttendance?.met ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-500"}`}>
                  {condAttendance?.met ? `✓ ${t("p18.certificate.met")}` : `${t("p18.certificate.need")} ${Math.max(0, CERT_CONDITIONS.attendanceRatePct - (condAttendance?.ratePct ?? 0))}%`}
                </span>
              </div>
              <p className="mt-1 break-keep text-xs font-bold text-slate-500">{t("p18.certificate.cond3Desc", { pct: CERT_CONDITIONS.attendanceRatePct })}</p>
              <div className="mt-2 flex items-center gap-2">
                <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full rounded-full ${condAttendance?.met ? "bg-emerald-500" : "bg-amber-400"}`} style={{ width: `${condAttendance?.progressPct ?? 0}%` }} />
                </div>
                <span className="w-36 shrink-0 text-right text-xs font-black text-slate-700" data-testid="certificate-cond-attendance-value">
                  {condAttendance?.hasSchedule ? t("p18.certificate.cond3Value", { done: condAttendance.current, expected: condAttendance.expected, rate: condAttendance.ratePct }) : t("p18.certificate.cond3None", { pct: CERT_CONDITIONS.attendanceRatePct })}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link to="/auto-course" data-testid="certificate-go-course" className="inline-flex min-h-[48px] items-center justify-center rounded-2xl bg-amber-500 px-5 text-sm font-black text-white shadow hover:bg-amber-600">
                  🎯 {t("p18.certificate.goCourse")} →
                </Link>
                <Link to="/my-learning" className="inline-flex min-h-[48px] items-center justify-center rounded-2xl border-2 border-amber-300 bg-white px-5 text-sm font-black text-amber-800 hover:bg-amber-50">
                  🗓️ {t("p18.certificate.goSchedule")}
                </Link>
              </div>
            </div>

            <p className="break-keep text-center text-[11px] font-bold text-slate-400">{t("p18.approved.adminNote")}</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
