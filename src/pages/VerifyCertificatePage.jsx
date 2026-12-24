import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import { useI18n } from "@/i18n/I18nContext";
import Certificate2027Art from "@/components/certificate/Certificate2027Art";
import { getCertificate2027ByCode } from "@/lib/certificate2027Service";
import { GRADE_BANDS } from "@/lib/levelExam";
import { certDateLabel, normalizeCertificateNumber } from "@/lib/certificate2027";

/**
 * 🔎 1년 수료증 진위 확인 (#/verify/certificate/:code) — 수료증 번호만으로 확인(공개)
 *   이름·등급·발급일만 보여 준다. 이메일 등 개인정보는 저장하지도 보여 주지도 않는다.
 */
export default function VerifyCertificatePage() {
  const { code } = useParams();
  const { t, lang } = useI18n();
  const [state, setState] = useState({ loading: true, cert: null });

  useEffect(() => {
    let alive = true;
    (async () => {
      const cert = await getCertificate2027ByCode(normalizeCertificateNumber(code));
      if (alive) setState({ loading: false, cert });
    })();
    return () => { alive = false; };
  }, [code]);

  const cert = state.cert;

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <SiteHeader />
      <div className="mx-auto max-w-2xl px-4 py-10">
        <h1 className="text-center text-2xl font-black text-slate-900">{t("p18.certificate.verifyTitle")}</h1>
        <p className="mt-1 text-center font-mono text-xs font-bold text-slate-500">{normalizeCertificateNumber(code)}</p>

        {state.loading ? (
          <div className="mt-6 rounded-3xl border border-slate-200 bg-white p-6 text-center text-sm font-bold text-slate-400">…</div>
        ) : !cert ? (
          <div data-testid="verify-cert-not-found" className="mt-6 rounded-3xl border-2 border-rose-200 bg-rose-50 p-6 text-center">
            <p className="text-3xl">❌</p>
            <p className="mt-2 text-base font-black text-rose-800">{t("p18.certificate.verifyNotFound")}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Link to="/career-center" className="rounded-xl border border-rose-300 bg-white px-4 py-2 text-xs font-black text-rose-700">{t("p18.career.myCardTitle")}</Link>
              <Link to="/" className="rounded-xl border border-rose-300 bg-white px-4 py-2 text-xs font-black text-rose-700">{t("p18.certificate.goMyLearning")}</Link>
            </div>
          </div>
        ) : cert.status === "revoked" ? (
          <div data-testid="verify-cert-revoked" className="mt-6 space-y-3">
            <div className="rounded-3xl border-2 border-rose-200 bg-rose-50 p-5 text-center">
              <p className="text-3xl">⛔</p>
              <p className="mt-2 text-base font-black text-rose-800">{t("p18.certificate.verifyRevoked")}</p>
            </div>
            <div className="rounded-3xl border border-slate-200 bg-white p-3"><Certificate2027Art cert={cert} lang={lang} /></div>
          </div>
        ) : (
          <div data-testid="verify-cert-ok" className="mt-6 space-y-3">
            <div className="rounded-3xl border-2 border-emerald-300 bg-emerald-50 p-4 text-center">
              <p className="text-2xl font-black text-emerald-800">✔ {t("p18.certificate.verifyOk")}</p>
            </div>
            <div className="rounded-3xl border border-slate-200 bg-white p-3"><Certificate2027Art cert={cert} lang={lang} /></div>
            <dl className="grid grid-cols-2 gap-3 rounded-3xl border border-slate-200 bg-white p-4 text-sm">
              <div><dt className="text-xs font-bold text-slate-500">{t("p18.certificate.verifyNo")}</dt><dd className="mt-0.5 font-mono font-black text-slate-900">{cert.cert_no}</dd></div>
              <div><dt className="text-xs font-bold text-slate-500">{t("p18.certificate.verifyHolder")}</dt><dd className="mt-0.5 font-black text-slate-900">{cert.holder_name}</dd></div>
              <div><dt className="text-xs font-bold text-slate-500">{t("p18.certificate.verifyGrade")}</dt><dd className="mt-0.5 font-black text-slate-900">{cert.grade} {lang === "ko" ? cert.grade_label : ((GRADE_BANDS.find((b) => b.id === cert.grade) && t(GRADE_BANDS.find((b) => b.id === cert.grade).nameKey)) || cert.grade_label)}</dd></div>
              <div><dt className="text-xs font-bold text-slate-500">{t("p18.certificate.verifyIssued")}</dt><dd className="mt-0.5 font-black text-slate-900">{certDateLabel(cert.issued_at)}</dd></div>
              <div><dt className="text-xs font-bold text-slate-500">{t("p18.certificate.verifyStatus")}</dt><dd className="mt-0.5 font-black text-emerald-700">{t("p18.certificate.verifyActive")}</dd></div>
              <div><dt className="text-xs font-bold text-slate-500">{t("p18.certificate.verifyIssuer")}</dt><dd className="mt-0.5 font-black text-slate-900">{t("p18.certificate.verifyIssuerValue")}</dd></div>
            </dl>
          </div>
        )}
      </div>
    </div>
  );
}
