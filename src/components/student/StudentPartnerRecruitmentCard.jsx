import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BadgeDollarSign,
  CheckCircle2,
  Clock3,
  Handshake,
  RotateCcw,
  Share2,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import usePartnerStatus from "@/hooks/usePartnerStatus";
import { getMyPartnerApplication } from "@/services/partnerService";
import { useI18n } from "@/i18n/I18nContext";

export default function StudentPartnerRecruitmentCard() {
  const partnerStatus = usePartnerStatus();
  const { t } = useI18n();
  const [applications, setApplications] = useState([]);
  const [applicationLoading, setApplicationLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    if (partnerStatus.loading) return () => { mounted = false; };
    if (partnerStatus.isPartner) {
      setApplicationLoading(false);
      return () => { mounted = false; };
    }

    (async () => {
      try {
        const list = await getMyPartnerApplication();
        if (mounted) setApplications(Array.isArray(list) ? list : []);
      } catch {
        if (mounted) setApplications([]);
      } finally {
        if (mounted) setApplicationLoading(false);
      }
    })();

    return () => { mounted = false; };
  }, [partnerStatus.loading, partnerStatus.isPartner]);

  const latest = useMemo(() => applications[0] || null, [applications]);
  const loading = partnerStatus.loading || applicationLoading;
  const isPending = latest?.status === "pending";
  const isRejected = latest?.status === "rejected";
  const isApprovedApplication = latest?.status === "approved";

  if (loading) {
    return (
      <div className="mt-4 animate-pulse rounded-2xl border border-slate-200 bg-white p-5">
        <div className="h-5 w-44 rounded bg-slate-200" />
        <div className="mt-3 h-4 w-full rounded bg-slate-100" />
        <div className="mt-2 h-4 w-3/4 rounded bg-slate-100" />
      </div>
    );
  }

  if (partnerStatus.isPartner || isApprovedApplication) {
    return (
      <div className="mt-4 rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50 to-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
              <Handshake className="h-5 w-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">{t("partner.title")}</h2>
                <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-700">{t("partner.statusApproved")}</span>
              </div>
              <p className="mt-1 break-keep text-sm text-slate-600">
                {t("partner.approvedDesc")}
              </p>
            </div>
          </div>
          <Button asChild className="shrink-0">
            <Link to="/partner/dashboard">
              {t("partner.dashboard")} <ArrowRight className="ml-1 h-4 w-4" />
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <section className="mt-4 overflow-hidden rounded-2xl border border-violet-200 bg-white shadow-sm">
      <div className="bg-gradient-to-r from-violet-50 via-white to-blue-50 p-5 md:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-600 text-white">
                <Handshake className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-violet-600">{t("partner.eyebrow")}</p>
                <h2 className="text-lg font-extrabold text-slate-900">{t("partner.recruitTitle")}</h2>
              </div>
            </div>

            <p className="mt-4 break-keep text-sm leading-6 text-slate-600 md:text-[15px]">
              {t("partner.recruitDesc")}
            </p>

            <div className="mt-4 grid gap-2 sm:grid-cols-3">
              <div className="flex items-center gap-2 rounded-xl bg-white/80 px-3 py-2 text-xs font-medium text-slate-700">
                <Share2 className="h-4 w-4 text-violet-500" /> {t("partner.benefitLink")}
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-white/80 px-3 py-2 text-xs font-medium text-slate-700">
                <BadgeDollarSign className="h-4 w-4 text-violet-500" /> {t("partner.benefitRevenueShort")}
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-white/80 px-3 py-2 text-xs font-medium text-slate-700">
                <ShieldCheck className="h-4 w-4 text-violet-500" /> {t("partner.benefitApprovalShort")}
              </div>
            </div>

            <p className="mt-3 break-keep text-[11px] leading-5 text-slate-500">
              {t("partner.revenueNote")}
            </p>
          </div>

          <div className="shrink-0 lg:w-52">
            {isPending ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-center">
                <Clock3 className="mx-auto h-6 w-6 text-amber-500" />
                <p className="mt-2 text-sm font-bold text-amber-800">{t("partner.statusPending")}</p>
                <p className="mt-1 text-xs leading-5 text-amber-700">{t("partner.pendingDesc")}</p>
                <Button asChild variant="outline" size="sm" className="mt-3 w-full bg-white">
                  <Link to="/partner/apply">{t("partner.viewStatus")}</Link>
                </Button>
              </div>
            ) : isRejected ? (
              <div className="rounded-xl border border-slate-200 bg-white p-4 text-center">
                <RotateCcw className="mx-auto h-6 w-6 text-slate-500" />
                <p className="mt-2 text-sm font-bold text-slate-800">{t("partner.reapplyTitle")}</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">{t("partner.reapplyDesc")}</p>
                <Button asChild size="sm" className="mt-3 w-full">
                  <Link to="/partner/apply">{t("partner.reapply")}</Link>
                </Button>
              </div>
            ) : (
              <div className="rounded-xl border border-violet-200 bg-white p-4 text-center">
                <CheckCircle2 className="mx-auto h-6 w-6 text-violet-600" />
                <p className="mt-2 text-sm font-bold text-slate-900">{t("partner.joinCta")}</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">{t("partner.joinDesc")}</p>
                <Button asChild size="sm" className="mt-3 w-full">
                  <Link to="/partner/apply">
                    {t("partner.joinBtn")} <ArrowRight className="ml-1 h-4 w-4" />
                  </Link>
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}