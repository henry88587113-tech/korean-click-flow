import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { useUserProfile } from "@/hooks/useUserProfile";
import StudentIdCardArt from "@/components/student/StudentIdCardArt";
import {
  ensureStudentCard,
  getMyCard,
  loadMyEligibility,
  updateCardHolder,
} from "@/lib/studentIdService";
import { ID_CONDITIONS, kstDateLabel } from "@/lib/studentIdCard";
import { INQUIRY_EMAIL } from "@/lib/approval2027";

/**
 * 🪪 내 학생증 (#/my-student-id)
 *   · 조건 ① 레벨 종합 시험 60점 이상 + ② 최근 7일 코스 완주 3일 → 둘 다 되면 자동 발급!
 *   · 미달이면 잠금 + 남은 조건 게이지 · 어디서 채우는지 버튼
 *   · 발급 후: 카드(PNG 저장 · 인쇄) · 표시 이름 변경 · 검증 링크
 */
export default function MyStudentIdPage() {
  const { user, isAuthenticated } = useAuth();
  const { t, lang } = useI18n();
  const { profile, profileLoading } = useUserProfile();
  const uid = isAuthenticated ? user?.id || "" : "";

  const [loading, setLoading] = useState(true);
  const [card, setCard] = useState(null);
  const [eligibility, setEligibility] = useState(null);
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
      const res = await ensureStudentCard(uid, { user, profile });
      setCard(res.card || null);
      setEligibility(res.eligibility || null);
      setJustIssued(!!res.issued);
      setNeedsApproval(!!res.needsApproval || !!(res.approval && res.approval.approved === false));
      setNameDraft((res.card && res.card.holder_name) || "");
      if (res.error && res.error !== "no_uid") setError(res.error);
    } catch (e) {
      try {
        const [c, el] = await Promise.all([getMyCard(uid), loadMyEligibility(uid, { email: user?.email || "" })]);
        setCard(c);
        setEligibility(el.eligibility || null);
        setNeedsApproval(!!(el.approval && el.approval.approved === false));
      } catch (e2) {
        setError(t("p16.studentId.loadError"));
      }
    } finally {
      setLoading(false);
    }
  }, [uid, user, profile, t]);

  useEffect(() => {
    if (!uid) return;
    if (profileLoading) return; // 프로필(닉네임)이 오면 그 이름으로 발급
    if (ranRef.current) return;
    ranRef.current = true;
    load();
  }, [uid, profileLoading, load]);

  const handleSaveName = async () => {
    if (!card || busy) return;
    const name = nameDraft.trim();
    if (!name) return;
    setBusy(true);
    setNameSaved("");
    try {
      const res = await updateCardHolder(card.card_no, name);
      if (res.ok) {
        setCard({ ...card, holder_name: name });
        setNameSaved(t("p16.studentId.savedName"));
      } else {
        setError(t("p16.studentId.saveNameError"));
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
    if (!card) return "";
    try {
      return `${window.location.origin}${window.location.pathname}#/verify/student-id/${card.card_no}`;
    } catch (e) {
      return "";
    }
  })();

  const condExam = eligibility?.conditions?.find((c) => c.id === "exam");
  const condStudy = eligibility?.conditions?.find((c) => c.id === "study");
  const activeCard = card && card.status === "active";
  const revokedCard = card && card.status === "revoked";

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <SiteHeader />
      <div className="mx-auto max-w-3xl px-4 py-8 md:py-12">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link to="/my-learning" data-testid="student-id-back" className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-black text-slate-600 hover:border-emerald-300 hover:text-emerald-700">
            ← {t("p16.studentId.goMyLearning")}
          </Link>
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-800">{t("p16.studentId.badge")}</span>
        </div>
        <div className="mt-2 flex justify-end">
          <Link to="/my-certificate" data-testid="student-id-go-certificate" className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-black text-indigo-800 hover:bg-indigo-200">
            🎓 {t("p18.certificate.entryOpen")}
          </Link>
        </div>

        <div className="mt-4 text-center">
          <h1 className="text-2xl font-black tracking-tight text-slate-900 md:text-3xl">{t("p16.studentId.title")}</h1>
          <p className="mt-2 break-keep text-sm font-semibold text-slate-600">{t("p16.studentId.subtitle")}</p>
        </div>

        {error ? <p data-testid="student-id-error" className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700">{error}</p> : null}

        {loading ? (
          <div data-testid="student-id-loading" className="mt-6 rounded-3xl border-2 border-emerald-100 bg-white p-6">
            <div className="h-6 w-48 animate-pulse rounded bg-emerald-100" />
            <div className="mt-4 aspect-[1020/642] w-full animate-pulse rounded-2xl bg-slate-100" />
          </div>
        ) : null}

        {!loading && activeCard ? (
          <div data-testid="student-id-issued" data-card-no={card.card_no} className="mt-6 space-y-4">
            {justIssued ? (
              <p data-testid="student-id-just-issued" className="rounded-2xl border-2 border-emerald-300 bg-emerald-50 px-4 py-3 text-center text-sm font-black text-emerald-800">
                🎉 {t("p16.studentId.justIssued")}
              </p>
            ) : null}

            <div className="rounded-3xl border-2 border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-sky-50 p-3 shadow-md md:p-5">
              <StudentIdCardArt ref={cardRef} card={card} lang={lang} />
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-4 md:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2" data-testid="student-id-number-line">
                <div>
                  <p className="text-[11px] font-black text-slate-500">{t("p16.studentId.idNoLabel")}</p>
                  <p className="font-mono text-lg font-black text-slate-900" data-testid="student-id-number-text">{card.card_no}</p>
                </div>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-700">✔ {t("p16.studentId.verifiedMark")}</span>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-600">{t("p16.studentId.issuedAt")} {kstDateLabel(card.issued_at)}</span>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" data-testid="student-id-png" onClick={handlePng} className="min-h-[48px] rounded-2xl bg-emerald-600 px-4 text-sm font-black text-white shadow hover:bg-emerald-700">
                  ⬇️ {t("p16.studentId.downloadPng")}
                </button>
                <button type="button" data-testid="student-id-print" onClick={handlePrint} className="min-h-[48px] rounded-2xl border-2 border-emerald-300 bg-white px-4 text-sm font-black text-emerald-700 hover:bg-emerald-50">
                  🖨️ {t("p16.studentId.print")}
                </button>
              </div>

              <div className="mt-4 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200">
                <label className="text-[11px] font-black text-slate-500" htmlFor="student-id-holder">{t("p16.studentId.holderLabel")}</label>
                <div className="mt-1 flex flex-col gap-2 sm:flex-row">
                  <input
                    id="student-id-holder"
                    data-testid="student-id-holder-input"
                    value={nameDraft}
                    maxLength={24}
                    onChange={(e) => { setNameDraft(e.target.value); setNameSaved(""); }}
                    placeholder={t("p16.studentId.holderPlaceholder")}
                    className="min-h-[48px] flex-1 rounded-xl border-2 border-slate-200 bg-white px-3 text-sm font-bold text-slate-900 outline-none focus:border-emerald-400"
                  />
                  <button
                    type="button"
                    data-testid="student-id-holder-save"
                    onClick={handleSaveName}
                    disabled={busy || !nameDraft.trim() || nameDraft.trim() === card.holder_name}
                    className="min-h-[48px] rounded-xl bg-slate-900 px-4 text-sm font-black text-white disabled:opacity-40"
                  >
                    {t("p16.studentId.saveHolder")}
                  </button>
                </div>
                {nameSaved ? <p className="mt-1 text-[11px] font-bold text-emerald-700">{nameSaved}</p> : null}
              </div>

              {verifyUrl ? (
                <div className="mt-3 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200">
                  <p className="text-[11px] font-black text-slate-500">{t("p16.studentId.verifyLink")}</p>
                  <a href={verifyUrl} data-testid="student-id-verify-link" className="mt-1 block break-all font-mono text-[11px] font-bold text-indigo-600 underline">{verifyUrl}</a>
                </div>
              ) : null}

              <p className="mt-3 break-keep text-[11px] font-bold text-slate-400">{t("p16.studentId.sealNote")}</p>
            </div>
          </div>
        ) : null}

        {!loading && revokedCard ? (
          <div data-testid="student-id-revoked" className="mt-6 space-y-4">
            <p className="rounded-2xl border-2 border-rose-300 bg-rose-50 px-4 py-3 text-center text-sm font-black text-rose-800">
              {t("p16.studentId.revokedTitle")}
            </p>
            <div className="rounded-3xl border border-slate-200 bg-white p-3 md:p-5">
              <StudentIdCardArt card={card} lang={lang} />
            </div>
            <p className="break-keep text-center text-xs font-bold text-slate-500">
              {t("p16.studentId.revokedDesc")}
              {card.revocation_reason ? ` (${card.revocation_reason})` : ""}
            </p>
            <p className="break-keep text-center text-[11px] font-bold text-slate-400">{t("p16.studentId.adminNote")}</p>
          </div>
        ) : null}

        {!loading && !card && needsApproval ? (
          <div data-testid="student-id-not-approved" className="mt-6 space-y-4">
            <div className="rounded-3xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 via-white to-orange-50 p-5 text-center shadow-md md:p-7">
              <span data-testid="student-id-lock-badge" className="inline-flex rounded-full bg-amber-500 px-3 py-1 text-xs font-black text-white">
                {t("p18.approved.lockBadge")}
              </span>
              <p className="mt-3 text-3xl">🔒</p>
              <h2 className="mt-1 text-lg font-black text-amber-900">{t("p18.approved.lockedTitle")}</h2>
              <p className="mt-2 break-keep text-sm font-bold text-amber-800">{t("p18.approved.lockedDesc")}</p>
              <div className="mt-4 flex flex-col items-center justify-center gap-2 sm:flex-row">
                <Link to="/recruit-2027" data-testid="student-id-apply-inquiry" className="inline-flex min-h-[48px] items-center justify-center rounded-2xl bg-amber-500 px-5 text-sm font-black text-white shadow hover:bg-amber-600">
                  📩 {t("p18.approved.applyInquiry")} →
                </Link>
                <a href={`mailto:${INQUIRY_EMAIL}?subject=${encodeURIComponent("[코리언클릭 2027] 학생증 발급 문의")}`} data-testid="student-id-mail-inquiry" className="inline-flex min-h-[48px] items-center justify-center rounded-2xl border-2 border-amber-300 bg-white px-5 text-sm font-black text-amber-800 hover:bg-amber-50">
                  ✉️ {t("p18.approved.mailInquiry")}
                </a>
              </div>
              <p className="mt-3 break-keep text-xs font-bold text-amber-700">{t("p18.approved.applyInquiryDesc")}</p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-center">
              <p className="break-keep text-xs font-black text-emerald-800">📝 {t("p18.approved.examFreeNote")}</p>
              <div className="mt-2 flex flex-wrap justify-center gap-2">
                <Link to="/level-exam" className="rounded-full bg-white px-3 py-1.5 text-xs font-black text-emerald-700 ring-1 ring-emerald-200">{t("p16.studentId.goExam")} →</Link>
                <Link to="/topik-mock" className="rounded-full bg-white px-3 py-1.5 text-xs font-black text-emerald-700 ring-1 ring-emerald-200">🏛️ TOPIK Mock →</Link>
                <Link to="/recruit-2027" className="rounded-full bg-white px-3 py-1.5 text-xs font-black text-emerald-700 ring-1 ring-emerald-200">{t("p18.approved.goRecruit")} →</Link>
              </div>
            </div>
            <p className="break-keep text-center text-[11px] font-bold text-slate-400">{t("p18.approved.adminNote")}</p>
          </div>
        ) : null}

        {!loading && !card && !needsApproval && eligibility ? (
          <div data-testid="student-id-locked" className="mt-6 space-y-4">
            <div className="rounded-3xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 via-white to-orange-50 p-4 text-center shadow-md md:p-6">
              <p className="text-3xl">🔒</p>
              <h2 className="mt-1 text-lg font-black text-amber-900">{t("p16.studentId.lockedTitle")}</h2>
              <p className="mt-1 break-keep text-xs font-bold text-amber-800">{t("p16.studentId.lockedDesc")}</p>
            </div>

            {/* 조건 ① 시험 */}
            <div data-testid="student-id-cond-exam" data-met={condExam?.met ? "1" : "0"} className={`rounded-2xl border-2 p-4 ${condExam?.met ? "border-emerald-300 bg-emerald-50" : "border-slate-200 bg-white"}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-black text-slate-800">① {t("p16.studentId.cond1Title")}</p>
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-black ${condExam?.met ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-500"}`}>
                  {condExam?.met ? `✓ ${t("p16.studentId.met")}` : `${t("p16.studentId.need")} ${condExam?.remaining ?? ID_CONDITIONS.passScore}`}
                </span>
              </div>
              <p className="mt-1 break-keep text-xs font-bold text-slate-500">{t("p16.studentId.cond1Desc", { score: ID_CONDITIONS.passScore })}</p>
              <div className="mt-2 flex items-center gap-2">
                <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full rounded-full ${condExam?.met ? "bg-emerald-500" : "bg-indigo-400"}`} style={{ width: `${condExam?.progressPct ?? 0}%` }} />
                </div>
                <span className="w-24 shrink-0 text-right text-xs font-black text-slate-700" data-testid="student-id-cond-exam-value">
                  {condExam?.hasAttempt ? t("p16.studentId.cond1Value", { score: condExam.current, need: ID_CONDITIONS.passScore }) : t("p16.studentId.cond1None", { need: ID_CONDITIONS.passScore })}
                </span>
              </div>
              <Link to="/level-exam" data-testid="student-id-go-exam" className="mt-3 inline-flex min-h-[48px] items-center justify-center rounded-2xl bg-indigo-600 px-5 text-sm font-black text-white shadow hover:bg-indigo-700">
                📝 {t("p16.studentId.goExam")} →
              </Link>
            </div>

            {/* 조건 ② 학습 이행 */}
            <div data-testid="student-id-cond-study" data-met={condStudy?.met ? "1" : "0"} className={`rounded-2xl border-2 p-4 ${condStudy?.met ? "border-emerald-300 bg-emerald-50" : "border-slate-200 bg-white"}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-black text-slate-800">② {t("p16.studentId.cond2Title")}</p>
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-black ${condStudy?.met ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-500"}`}>
                  {condStudy?.met ? `✓ ${t("p16.studentId.met")}` : `${t("p16.studentId.need")} ${condStudy?.remaining ?? ID_CONDITIONS.recentCoursesRequired}`}
                </span>
              </div>
              <p className="mt-1 break-keep text-xs font-bold text-slate-500">{t("p16.studentId.cond2Desc", { days: ID_CONDITIONS.recentWindowDays, need: ID_CONDITIONS.recentCoursesRequired })}</p>
              <div className="mt-2 flex items-center gap-2">
                <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full rounded-full ${condStudy?.met ? "bg-emerald-500" : "bg-amber-400"}`} style={{ width: `${condStudy?.progressPct ?? 0}%` }} />
                </div>
                <span className="w-24 shrink-0 text-right text-xs font-black text-slate-700" data-testid="student-id-cond-study-value">
                  {t("p16.studentId.cond2Value", { n: condStudy?.current ?? 0, need: ID_CONDITIONS.recentCoursesRequired })}
                </span>
              </div>
              <Link to="/auto-course" data-testid="student-id-go-course" className="mt-3 inline-flex min-h-[48px] items-center justify-center rounded-2xl bg-amber-500 px-5 text-sm font-black text-white shadow hover:bg-amber-600">
                🎯 {t("p16.studentId.goCourse")} →
              </Link>
            </div>

            <p className="break-keep text-center text-[11px] font-bold text-slate-400">{t("p16.studentId.adminNote")}</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
