import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  BadgeDollarSign,
  CheckCircle2,
  Clock,
  Handshake,
  Loader2,
  Share2,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { submitPartnerApplication, getMyPartnerApplication } from "@/services/partnerService";
import CountrySelector from "@/components/partner/CountrySelector";
import { useI18n } from "@/i18n/I18nContext";

const CHANNEL_VALUES = ["instagram", "tiktok", "youtube", "facebook", "naver_cafe", "community", "other"];

export default function PartnerApplyPage() {
  const { t } = useI18n();
  const [motivation, setMotivation] = useState("");
  const [countryCode, setCountryCode] = useState("");
  const [countryName, setCountryName] = useState("");
  const [otherCountryName, setOtherCountryName] = useState("");
  const [promotionChannel, setPromotionChannel] = useState("");
  const [promotionChannelInfo, setPromotionChannelInfo] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const statusLabel = (s) =>
    s === "pending" ? t("partner.statusPendingLabel")
    : s === "approved" ? t("partner.statusApprovedLabel")
    : s === "rejected" ? t("partner.statusRejectedLabel")
    : s;

  const load = async () => {
    setLoading(true);
    try {
      setApplications(await getMyPartnerApplication());
    } catch (e) {
      setError(e?.message || "");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleSubmit = async () => {
    if (!countryCode) { setError(t("partner.errCountry")); return; }
    if (countryCode === "OTHER" && otherCountryName.trim().length < 2) {
      setError("국가명을 입력해 주세요.");
      return;
    }
    if (!promotionChannel) { setError(t("partner.errChannel")); return; }
    if (promotionChannelInfo.trim().length < 2) { setError(t("partner.errChannelInfo")); return; }
    if (motivation.trim().length < 10) { setError(t("partner.errMotivation")); return; }

    const finalCountryName = countryCode === "OTHER"
      ? otherCountryName.trim()
      : countryName;

    setSubmitting(true);
    setError("");
    setSuccess(false);
    try {
      const res = await submitPartnerApplication({
        motivation,
        countryCode,
        countryName: finalCountryName,
        promotionChannel,
        promotionChannelInfo: promotionChannelInfo.trim(),
      });
      if (res.ok) {
        setSuccess(true);
        setMotivation("");
        setCountryCode("");
        setCountryName("");
        setOtherCountryName("");
        setPromotionChannel("");
        setPromotionChannelInfo("");
        await load();
      } else {
        setError(res.error || "");
      }
    } catch (e) {
      setError(e?.message || "");
    } finally {
      setSubmitting(false);
    }
  };

  const hasOpen = applications.some(a => a.status === "pending" || a.status === "approved");
  const latest = applications[0];

  return (
    <div className="min-h-screen bg-slate-50">
      <SiteHeader />
      <div className="mx-auto max-w-3xl px-4 py-10 md:py-14">
        <Link to="/my-learning" className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-blue-600">
          <ArrowLeft className="h-4 w-4" /> {t("partner.backToMypage")}
        </Link>

        <section className="mt-4 overflow-hidden rounded-3xl border border-violet-200 bg-white shadow-sm">
          <div className="bg-gradient-to-br from-violet-50 via-white to-blue-50 p-6 md:p-8">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-600 text-white">
                <Handshake className="h-6 w-6" />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-violet-600">{t("partner.eyebrow")}</p>
                <h1 className="text-2xl font-extrabold text-slate-900">{t("partner.applyTitle")}</h1>
              </div>
            </div>

            <p className="mt-5 break-keep text-sm leading-7 text-slate-600 md:text-[15px]">
              {t("partner.applyIntro")}
            </p>

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-white bg-white/80 p-4">
                <Share2 className="h-5 w-5 text-violet-600" />
                <p className="mt-2 text-sm font-bold text-slate-800">{t("partner.step1")}</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">{t("partner.step1Desc")}</p>
              </div>
              <div className="rounded-2xl border border-white bg-white/80 p-4">
                <ShieldCheck className="h-5 w-5 text-violet-600" />
                <p className="mt-2 text-sm font-bold text-slate-800">{t("partner.step2")}</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">{t("partner.step2Desc")}</p>
              </div>
              <div className="rounded-2xl border border-white bg-white/80 p-4">
                <BadgeDollarSign className="h-5 w-5 text-violet-600" />
                <p className="mt-2 text-sm font-bold text-slate-800">{t("partner.step3")}</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">{t("partner.step3Desc")}</p>
              </div>
            </div>

            <p className="mt-4 break-keep text-[11px] leading-5 text-slate-500">
              {t("partner.revenueNote")}
            </p>
          </div>
        </section>

        {loading ? (
          <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
        ) : (
          <>
            {latest && (
              <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
                <div className="flex items-center gap-2">
                  {latest.status === "pending" && <Clock className="h-5 w-5 text-amber-500" />}
                  {latest.status === "approved" && <CheckCircle2 className="h-5 w-5 text-emerald-500" />}
                  {latest.status === "rejected" && <XCircle className="h-5 w-5 text-red-500" />}
                  <h3 className="text-sm font-bold text-slate-800">{t("partner.latestStatus")}</h3>
                </div>
                <p className="mt-2 text-sm text-slate-600">{t("partner.statusLabel")}: <span className="font-semibold">{statusLabel(latest.status)}</span></p>
                {latest.promotion_channel && (
                  <p className="mt-1 text-xs text-slate-500">
                    {t("partner.channelLabel")}: {t(`partner.channel.${latest.promotion_channel}`)}
                    {latest.promotion_channel_info ? ` · ${latest.promotion_channel_info}` : ""}
                  </p>
                )}
                {latest.status === "pending" && (
                  <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-700">
                    {t("partner.pendingNotice")}
                  </p>
                )}
                {latest.status === "approved" && (
                  <Link to="/partner/dashboard" className="mt-3 inline-block"><Button>{t("partner.goDashboard")}</Button></Link>
                )}
                {latest.status === "rejected" && latest.review_note && (
                  <p className="mt-2 text-xs text-slate-500">{t("partner.reviewNoteLabel")}: {latest.review_note}</p>
                )}
              </div>
            )}

            {!hasOpen && (
              <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
                <h2 className="text-base font-bold text-slate-900">{t("partner.formTitle")}</h2>
                <p className="mt-1 text-xs leading-5 text-slate-500">{t("partner.formGuide")}</p>

                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-slate-700">{t("partner.formCountry")} <span className="text-red-500">*</span></p>
                    <CountrySelector
                      value={countryCode}
                      onChange={(code, name) => {
                        setCountryCode(code);
                        setCountryName(name);
                        if (code !== "OTHER") setOtherCountryName("");
                      }}
                      otherCountryName={otherCountryName}
                      onOtherCountryNameChange={setOtherCountryName}
                      disabled={submitting}
                    />
                    <p className="text-[11px] text-slate-500">{t("partner.formCountryHint")}</p>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-slate-700">{t("partner.formChannel")} <span className="text-red-500">*</span></p>
                    <Select value={promotionChannel} onValueChange={setPromotionChannel} disabled={submitting}>
                      <SelectTrigger><SelectValue placeholder={t("partner.formChannelPlaceholder")} /></SelectTrigger>
                      <SelectContent>
                        {CHANNEL_VALUES.map((v) => (
                          <SelectItem key={v} value={v}>{t(`partner.channel.${v}`)}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="mt-4 space-y-2">
                  <p className="text-xs font-medium text-slate-700">{t("partner.formChannelInfo")} <span className="text-red-500">*</span></p>
                  <Input
                    value={promotionChannelInfo}
                    onChange={(e) => setPromotionChannelInfo(e.target.value)}
                    placeholder={t("partner.formChannelInfoPlaceholder")}
                    maxLength={500}
                    disabled={submitting}
                  />
                  <p className="text-[11px] text-slate-500">{t("partner.formChannelInfoHint")}</p>
                </div>

                <div className="mt-4 space-y-2">
                  <p className="text-xs font-medium text-slate-700">{t("partner.formMotivation")} <span className="text-red-500">*</span></p>
                  <Textarea
                    className="min-h-[130px]"
                    placeholder={t("partner.formMotivationPlaceholder")}
                    value={motivation}
                    onChange={(e) => setMotivation(e.target.value)}
                    maxLength={1000}
                    disabled={submitting}
                  />
                </div>

                {error && <p className="mt-3 text-xs font-medium text-red-600">{error}</p>}
                <Button className="mt-4 w-full sm:w-auto" onClick={handleSubmit} disabled={submitting}>
                  {submitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> {t("partner.applying")}</> : t("partner.applyBtn")}
                </Button>
              </div>
            )}

            {success && (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
                {t("partner.applyDoneNotice")}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}