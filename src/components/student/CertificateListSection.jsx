import { useRef, useState } from "react";
import { Loader2, Award, Download, FileText, CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { base44 } from "@/api/base44Client";
import { useMyCertificates } from "@/hooks/useMyCertificates";
import CertificateRenderer from "@/components/certificate/CertificateRenderer";
import { useI18n } from "@/i18n/I18nContext";

export default function CertificateListSection() {
  const { t } = useI18n();
  const STATUS_META = {
    issued: { label: t("certificate.issued"), cls: "bg-emerald-50 text-emerald-600 border-emerald-200" },
    eligible: { label: t("certificate.issuable"), cls: "bg-blue-50 text-blue-600 border-blue-200" },
    application_available: { label: t("p2.certificate.applyBtn"), cls: "bg-amber-50 text-amber-600 border-amber-200" },
    premium_required: { label: t("certificate.premiumRequired"), cls: "bg-amber-50 text-amber-600 border-amber-200" },
    not_eligible: { label: t("p2.certificate.conditionNotMet"), cls: "bg-slate-100 text-slate-500 border-slate-200" },
    template_no_file: { label: t("p2.certificate.templatePending"), cls: "bg-slate-100 text-slate-500 border-slate-200" },
  };
  const { data, loading, refetch } = useMyCertificates();
  const { toast } = useToast();
  const [issuing, setIssuing] = useState(false);
  const [preview, setPreview] = useState(null);
  const rendererRef = useRef(null);

  const templates = data?.templates || [];
  const records = data?.records || [];

  const handleIssue = async (t2) => {
    setIssuing(true);
    try {
      const res = await base44.functions.invoke("issueMyCertificate", { template_id: t2.id });
      if (res?.data?.error) throw new Error(res.data.error);
      toast({ title: t("certificate.issued") });
      await refetch();
    } catch (e) {
      toast({ title: t("common.error"), description: e?.message || "", variant: "destructive" });
    } finally {
      setIssuing(false);
    }
  };

  const buildVerifyUrl = (code) => `${window.location.origin}/verify/certificate/${code}`;

  if (loading) {
    return (
      <Card><CardContent className="flex items-center gap-2 py-8 text-slate-400">
        <Loader2 className="h-5 w-5 animate-spin" /> {t("common.loading")}
      </CardContent></Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="border-blue-100">
        <CardContent className="space-y-3 p-5">
          <div className="flex items-center gap-2">
            <Award className="h-6 w-6 text-blue-600" />
            <div>
              <h2 className="text-base font-bold text-slate-800">{t("certificate.title")}</h2>
              <p className="mt-1 text-xs text-slate-500">
                {t("p2.certificate.sectionDesc")}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {data?.premiumRequired && (
        <div className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-700">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{t("p2.certificate.premiumLockDesc")}</span>
        </div>
      )}

      {templates.length === 0 && (
        <Card><CardContent className="py-10 text-center text-sm text-slate-400">
          {t("p2.certificate.noCourse")}
        </CardContent></Card>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        {templates.map((tp) => {
          const meta = STATUS_META[tp.eligibilityStatus] || STATUS_META.not_eligible;
          const issued = !!tp.myRecord;
          return (
            <Card key={tp.id} className="flex flex-col">
              <CardContent className="flex flex-1 flex-col gap-3 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-slate-800">{tp.courseName}</h3>
                    <p className="mt-0.5 text-xs text-slate-500">{tp.name} · {tp.language?.toUpperCase()}</p>
                  </div>
                  <Badge variant="outline" className={meta.cls}>{meta.label}</Badge>
                </div>

                {tp.fileUrl ? (
                  <div className="overflow-hidden rounded-lg border border-slate-100 bg-slate-50">
                    <img src={tp.fileUrl} alt={tp.courseName} className="max-h-40 w-full object-contain" />
                  </div>
                ) : (
                  <div className="flex items-center gap-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-400">
                    <Lock className="h-4 w-4" /> {t("p2.certificate.noFile")}
                  </div>
                )}

                {/* 조건 요약 */}
                <div className="space-y-1 text-xs">
                  {tp.conditionResult?.details?.length > 0 ? (
                    tp.conditionResult.details.map((d) => (
                      <div key={d.key} className="flex items-center justify-between">
                        <span className="text-slate-500">{d.label}</span>
                        <span className={d.met ? "text-emerald-600" : "text-slate-400"}>
                          {d.met ? <CheckCircle2 className="inline h-3.5 w-3.5" /> : `${d.current} / ${d.target}`}
                        </span>
                      </div>
                    ))
                  ) : (
                    <span className="text-slate-400">{t("common.empty")}</span>
                  )}
                </div>

                {/* 발급된 경우 */}
                {issued && tp.myRecord && (
                  <div className="rounded-lg border border-emerald-100 bg-emerald-50/60 p-3 text-xs text-emerald-700">
                    <div className="font-semibold">{t("p2.certificate.issueNumber")} {tp.myRecord.certificate_number}</div>
                    <div className="mt-0.5">{t("p2.certificate.issueDate")} {tp.myRecord.issued_at ? new Date(tp.myRecord.issued_at).toLocaleDateString() : "—"}</div>
                    {tp.myRecord.grade && <div>{t("p2.certificate.grade")}: {tp.myRecord.grade}</div>}
                  </div>
                )}

                <div className="mt-auto flex flex-wrap gap-2">
                  {issued ? (
                    <>
                      <Button size="sm" className="h-9 min-h-[44px]" onClick={() => setPreview(tp)}>
                        <Download className="me-1 h-4 w-4" /> {t("certificate.downloadPdf")}
                      </Button>
                      <Button size="sm" variant="outline" className="h-9 min-h-[44px]" asChild>
                        <a href={buildVerifyUrl(tp.myRecord.verification_code)} target="_blank" rel="noreferrer">
                          <ShieldCheck className="me-1 h-4 w-4" /> {t("p2.certificate.verify")}
                        </a>
                      </Button>
                    </>
                  ) : (
                    <Button
                      size="sm"
                      className="h-9 min-h-[44px]"
                      disabled={issuing || tp.eligibilityStatus !== "eligible" || !tp.usable}
                      onClick={() => handleIssue(tp)}
                    >
                      {issuing ? <Loader2 className="me-1 h-4 w-4 animate-spin" /> : null}
                      {tp.eligibilityStatus === "application_available" ? t("p2.certificate.applyBtn") : t("p2.certificate.issueBtn")}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* 과거 발급 이력 */}
      {records.length > 0 && (
        <Card>
          <CardContent className="p-5">
            <h3 className="mb-3 text-sm font-semibold text-slate-800">{t("p2.certificate.history")}</h3>
            <div className="space-y-2">
              {records.map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-xs">
                  <div>
                    <span className="font-medium text-slate-700">{r.course_name}</span>
                    <span className="ms-2 text-slate-400">{r.certificate_number}</span>
                  </div>
                  <Badge variant="outline" className={r.status === "active" ? "bg-emerald-50 text-emerald-600 border-emerald-200" : "bg-slate-100 text-slate-500 border-slate-200"}>
                    {r.status === "active" ? t("certificate.statusActive") : r.status === "revoked" ? t("certificate.statusRevoked") : r.status === "superseded" ? t("certificate.statusSuperseded") : t("certificate.statusExpired")}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* 미리보기/다운로드 Dialog */}
      <Dialog open={!!preview} onOpenChange={(o) => { if (!o) setPreview(null); }}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{preview?.courseName} {t("certificate.title")}</DialogTitle>
          </DialogHeader>
          {preview?.myRecord && (
            <div className="space-y-4">
              <CertificateRenderer
                ref={rendererRef}
                template={preview}
                record={preview.myRecord}
                verifyUrl={preview.myRecord.verification_url || buildVerifyUrl(preview.myRecord.verification_code)}
              />
              <div className="flex flex-wrap gap-2">
                <Button className="h-11 min-h-[44px]" onClick={() => rendererRef.current?.exportPdf()}>
                  <FileText className="me-1 h-4 w-4" /> {t("certificate.downloadPdf")}
                </Button>
                <Button variant="outline" className="h-11 min-h-[44px]" onClick={() => rendererRef.current?.exportPng()}>
                  <Download className="me-1 h-4 w-4" /> {t("certificate.downloadPng")}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}