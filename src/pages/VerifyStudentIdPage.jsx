import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import { useI18n } from "@/i18n/I18nContext";
import StudentIdCardArt from "@/components/student/StudentIdCardArt";
import { getCardByNumber } from "@/lib/studentIdService";
import { kstDateLabel, normalizeCardNumber } from "@/lib/studentIdCard";
import { GRADE_BANDS } from "@/lib/levelExam";

/**
 * 🔎 학생증 진위 확인 (#/verify/student-id/KC-ID-2027-XXXX) — 고유 번호만으로 확인(공개)
 *   이름·등급·발급일만 보여 준다. 이메일 등 개인정보는 저장하지도 보여 주지도 않는다.
 */
export default function VerifyStudentIdPage() {
  const { code } = useParams();
  const { t, lang } = useI18n();
  const [state, setState] = useState({ loading: true, card: null });
  const gradeLabelOf = (card) => {
    if (!card) return "";
    const band = GRADE_BANDS.find((b) => b.id === card.grade);
    return lang === "ko" ? (card.grade_label || (band ? band.label : "")) : (band ? t(band.nameKey) : card.grade_label || "");
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      const card = await getCardByNumber(normalizeCardNumber(code));
      if (alive) setState({ loading: false, card });
    })();
    return () => { alive = false; };
  }, [code]);

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <SiteHeader />
      <div className="mx-auto max-w-2xl px-4 py-10">
        <h1 className="text-center text-2xl font-black text-slate-900">{t("p16.studentId.verifyTitle")}</h1>
        <p className="mt-1 text-center font-mono text-xs font-bold text-slate-500">{normalizeCardNumber(code)}</p>

        {state.loading ? (
          <div className="mt-6 rounded-3xl border border-slate-200 bg-white p-6 text-center text-sm font-bold text-slate-400">…</div>
        ) : !state.card ? (
          <div data-testid="verify-not-found" className="mt-6 rounded-3xl border-2 border-rose-200 bg-rose-50 p-6 text-center">
            <p className="text-3xl">❌</p>
            <p className="mt-2 text-base font-black text-rose-800">{t("p16.studentId.verifyNotFound")}</p>
            <Link to="/" className="mt-4 inline-flex rounded-xl border border-rose-300 bg-white px-4 py-2 text-xs font-black text-rose-700">{t("p16.levelExam.goMyLearning")}</Link>
          </div>
        ) : state.card.status === "revoked" ? (
          <div data-testid="verify-revoked" className="mt-6 space-y-3">
            <div className="rounded-3xl border-2 border-rose-200 bg-rose-50 p-5 text-center">
              <p className="text-3xl">⛔</p>
              <p className="mt-2 text-base font-black text-rose-800">{t("p16.studentId.verifyRevoked")}</p>
            </div>
            <div className="rounded-3xl border border-slate-200 bg-white p-3"><StudentIdCardArt card={state.card} lang={lang} /></div>
          </div>
        ) : (
          <div data-testid="verify-ok" className="mt-6 space-y-3">
            <div className="rounded-3xl border-2 border-emerald-300 bg-emerald-50 p-4 text-center">
              <p className="text-2xl font-black text-emerald-800">✔ {t("p16.studentId.verifyOk")}</p>
              <p className="mt-1 text-xs font-bold text-emerald-700">{state.card.holder_name} · {state.card.grade} {gradeLabelOf(state.card)} · {kstDateLabel(state.card.issued_at)}</p>
            </div>
            <div className="rounded-3xl border border-slate-200 bg-white p-3"><StudentIdCardArt card={state.card} lang={lang} /></div>
          </div>
        )}
      </div>
    </div>
  );
}
