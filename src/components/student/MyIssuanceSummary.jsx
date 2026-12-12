import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CreditCard, Award, CheckCircle2, Lock, Loader2 } from "lucide-react";
import { useStudentCardEligibility } from "@/hooks/useStudentCardEligibility";
import { useMyCertificates } from "@/hooks/useMyCertificates";
import { useI18n } from "@/i18n/I18nContext";

export default function MyIssuanceSummary() {
  const { t } = useI18n();
  const cardState = useStudentCardEligibility();
  const certState = useMyCertificates();

  const STUDENT_CARD_STATUS_LABELS = {
    not_eligible: t("p4.studentCard.status.notEligible"),
    gate_locked: t("p4.studentCard.status.gateLocked"),
    learning_in_progress: t("p4.studentCard.status.learningInProgress"),
    eligible: t("p4.studentCard.status.eligible"),
    application_submitted: t("p4.studentCard.status.applicationSubmitted"),
    under_review: t("p4.studentCard.status.underReview"),
    issued: t("p4.studentCard.status.issued"),
    expired: t("p4.studentCard.status.expired"),
    revoked: t("p4.studentCard.status.revoked"),
  };

  const cardElig = cardState.data?.eligibility;
  const cardStatus = cardElig?.status || "gate_locked";
  const metCount = cardElig?.metCount ?? 0;
  const totalReq = cardElig?.totalRequirements ?? 0;
  const progress = totalReq > 0 ? Math.round((metCount / totalReq) * 100) : 0;
  const cardIssued = cardStatus === "issued";
  const cardCanApply = cardStatus === "eligible";

  const templates = certState.data?.templates || [];
  const records = certState.data?.records || [];
  const activeCourses = templates.length;
  const issuableCount = templates.filter(
    (t) => t.eligibilityStatus === "eligible" || t.eligibilityStatus === "application_available"
  ).length;
  const issuedCount = templates.filter((t) => t.myRecord).length;
  const downloadableCount = records.filter((r) => r.status === "active").length;
  const premiumRequired = !!certState.data?.premiumRequired;

  if (cardState.loading || certState.loading) {
    return (
      <div className="grid gap-3 md:grid-cols-2">
        <Card>
          <CardContent className="flex items-center gap-2 py-6 text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin" /> {t("p4.issuance.loading")}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-2 py-6 text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin" /> {t("p4.issuance.loading")}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {/* 학생증 요약 */}
      <Card className="border-blue-100">
        <CardContent className="space-y-3 p-5">
          <div className="flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-800">{t("p4.studentCard.title") || t("studentCard.title")}</h2>
            <Badge variant="outline" className="ms-auto">
              {STUDENT_CARD_STATUS_LABELS[cardStatus] || cardStatus}
            </Badge>
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-lg bg-slate-50 p-2.5">
              <div className="text-xs text-slate-500">{t("p4.issuance.completedMissions") || t("studentCard.completedMissions")}</div>
              <div className="font-semibold text-slate-800">{metCount} / {totalReq}</div>
            </div>
            <div className="rounded-lg bg-slate-50 p-2.5">
              <div className="text-xs text-slate-500">{t("p4.issuance.progress") || t("studentCard.progress")}</div>
              <div className="font-semibold text-slate-800">{progress}%</div>
            </div>
            <div className="flex items-center gap-1.5 rounded-lg bg-slate-50 p-2.5">
              {cardCanApply ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              ) : (
                <Lock className="h-4 w-4 text-slate-400" />
              )}
              <span className="text-slate-700">{cardCanApply ? t("p4.studentCard.canApply") : t("p4.studentCard.cannotApply")}</span>
            </div>
            <div className="flex items-center gap-1.5 rounded-lg bg-slate-50 p-2.5">
              {cardIssued ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              ) : (
                <Lock className="h-4 w-4 text-slate-400" />
              )}
              <span className="text-slate-700">{cardIssued ? t("p4.studentCard.status.issued") : t("p4.studentCard.notIssued")}</span>
            </div>
          </div>
          {cardStatus === "gate_locked" && (
            <p className="text-xs text-amber-600">
              {t("p4.studentCard.lockedNote")}
            </p>
          )}
        </CardContent>
      </Card>

      {/* 수료증 요약 */}
      <Card className="border-blue-100">
        <CardContent className="space-y-3 p-5">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-800">{t("certificate.title") || t("p4.certificate.title") || t("p2.certificate.courseName")}</h2>
            {premiumRequired && (
              <Badge variant="outline" className="ms-auto bg-amber-50 text-amber-600 border-amber-200">
                {t("p4.premium.requiredShort")}
              </Badge>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-lg bg-slate-50 p-2.5">
              <div className="text-xs text-slate-500">{t("p4.issuance.activeCourses")}</div>
              <div className="font-semibold text-slate-800">{activeCourses}</div>
            </div>
            <div className="rounded-lg bg-slate-50 p-2.5">
              <div className="text-xs text-slate-500">{t("p4.issuance.issuable")}</div>
              <div className="font-semibold text-slate-800">{issuableCount}</div>
            </div>
            <div className="rounded-lg bg-slate-50 p-2.5">
              <div className="text-xs text-slate-500">{t("p4.issuance.issued")}</div>
              <div className="font-semibold text-slate-800">{issuedCount}</div>
            </div>
            <div className="rounded-lg bg-slate-50 p-2.5">
              <div className="text-xs text-slate-500">{t("p4.issuance.downloadable")}</div>
              <div className="font-semibold text-slate-800">{downloadableCount}</div>
            </div>
          </div>
          {premiumRequired && (
            <p className="text-xs text-amber-600">{t("p4.issuance.premiumBenefit")}</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}