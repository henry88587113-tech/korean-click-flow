import React, { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { submitReviewReport } from "@/services/reviewService";
import { useI18n } from "@/i18n/I18nContext";

export function ReviewReportDialog({ open, onOpenChange, reviewId }) {
  const { t } = useI18n();
  const [reason, setReason] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");

  const REASONS = [
    { value: "spam", label: t("review.reportReasonSpam") },
    { value: "abuse", label: t("review.reportReasonAbuse") },
    { value: "false_information", label: t("review.reportReasonFalseInfo") },
    { value: "privacy", label: t("review.reportReasonPrivacy") },
    { value: "other", label: t("review.reportReasonOther") },
  ];

  const handleSubmit = async () => {
    setErr("");
    if (!reason) { setErr(t("review.reportReasonRequired")); return; }
    setSubmitting(true);
    try {
      await submitReviewReport({ review_id: reviewId, reason_type: reason, description: description.trim() });
      onOpenChange?.(false);
      setReason("");
      setDescription("");
    } catch (e) {
      const msg = e?.message || "";
      setErr(msg === "already_reported" ? t("review.reportAlreadyReported") : t("review.reportFail"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("review.reportTitle")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>{t("review.reportReason")}</Label>
            <div className="flex flex-col gap-2">
              {REASONS.map((r) => (
                <label key={r.value} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="reason"
                    value={r.value}
                    checked={reason === r.value}
                    onChange={(e) => setReason(e.target.value)}
                    className="h-4 w-4"
                  />
                  <span className="text-sm text-slate-600">{r.label}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <Label>{t("review.reportDescLabel")}</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value.slice(0, 500))}
              placeholder={t("review.reportDescPlaceholder")}
              rows={3}
              maxLength={500}
            />
          </div>
          {err && <p className="text-sm text-red-500">{err}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange?.(false)}>{t("review.cancel")}</Button>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting ? t("review.reportSubmitting") : t("review.reportSubmit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}