import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { IdCard, Loader2 } from "lucide-react";
import StudentEligibilityProgress from "@/components/student/StudentEligibilityProgress";
import { useI18n } from "@/i18n/I18nContext";

const STATUS_STYLES = {
  not_eligible: "bg-slate-100 text-slate-500 border-slate-200",
  gate_locked: "bg-slate-100 text-slate-500 border-slate-200",
  learning_in_progress: "bg-blue-50 text-blue-600 border-blue-200",
  eligible: "bg-emerald-50 text-emerald-600 border-emerald-200",
  application_submitted: "bg-amber-50 text-amber-600 border-amber-200",
  under_review: "bg-amber-50 text-amber-600 border-amber-200",
  issued: "bg-emerald-50 text-emerald-600 border-emerald-200",
  expired: "bg-red-50 text-red-600 border-red-200",
  revoked: "bg-slate-100 text-slate-500 border-slate-200",
};

/**
 * 학생증 발급 기준 보기 Dialog.
 * 안내 문구 + 개인 진행률 + 상태별 신청 버튼.
 */
export default function StudentEligibilityNoticeDialog({
  open,
  onOpenChange,
  data,
  onSubmit,
  submitting,
}) {
  const { t } = useI18n();
  const eligibility = data?.eligibility;
  const status = eligibility?.status || "gate_locked";

  const STATUS_LABELS = {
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

  const renderButton = () => {
    switch (status) {
      case "not_eligible":
      case "gate_locked":
        return (
          <Button disabled variant="outline" className="w-full">
            {t("p4.eligibility.premiumOnly")}
          </Button>
        );
      case "learning_in_progress":
        return (
          <Button disabled variant="outline" className="w-full">
            {t("p4.eligibility.qualifying")}
          </Button>
        );
      case "eligible":
        return (
          <Button onClick={onSubmit} disabled={submitting} className="w-full">
            {submitting ? <Loader2 className="me-1 h-4 w-4 animate-spin" /> : null}
            {t("p4.studentCard.apply")}
          </Button>
        );
      case "application_submitted":
      case "under_review":
        return (
          <Button disabled variant="outline" className="w-full">
            {t("p4.studentCard.status.underReview")}
          </Button>
        );
      case "issued":
        return (
          <Button disabled variant="outline" className="w-full">
            {t("p4.studentCard.stage.issued")}
          </Button>
        );
      case "expired":
        return (
          <Button disabled variant="outline" className="w-full">
            {t("p4.eligibility.renewalNeeded")}
          </Button>
        );
      default:
        return null;
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-800">
            <IdCard className="h-5 w-5 text-blue-600" />
            {t("p4.eligibility.title")}
          </DialogTitle>
          <DialogDescription>
            {t("p4.eligibility.desc")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded-lg bg-blue-50 px-4 py-3 text-sm text-blue-700">
            <ul className="space-y-1.5">
              <li>· {t("p4.eligibility.bullet1")}</li>
              <li>· {t("p4.eligibility.bullet2")}</li>
              <li>· {t("p4.eligibility.bullet3")}</li>
              <li>· {t("p4.eligibility.bullet4")}</li>
              <li>· {t("p4.eligibility.bullet5")}</li>
              <li>· {t("p4.eligibility.bullet6")}</li>
              <li>· {t("p4.eligibility.bullet7")}</li>
            </ul>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-600">{t("p4.eligibility.currentStatus")}</span>
            <Badge variant="outline" className={STATUS_STYLES[status] || STATUS_STYLES.gate_locked}>
              {STATUS_LABELS[status] || status}
            </Badge>
          </div>

          <StudentEligibilityProgress eligibility={eligibility} />
        </div>

        <DialogFooter>{renderButton()}</DialogFooter>
      </DialogContent>
    </Dialog>
  );
}