import React, { useState } from "react";
import { Loader2, AlertCircle, CheckCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { confirmBugResolved, requestBugFollowUp } from "@/services/bugReportService";
import { BUG_CATEGORY_LABELS, BUG_SEVERITY_LABELS } from "@/lib/faqLanguages";
import { getBugStatusLabel, getBugStatusTone, normalizeBugStatus, parseImageUrls, shortBugId } from "@/lib/bugReportUtils";
import BugImageLightbox from "@/components/student/BugImageLightbox";
import BugReportDateList from "@/components/student/BugReportDateList";
import { toast } from "sonner";
import { useI18n } from "@/i18n/I18nContext";

export default function BugReportDetail({ open, onOpenChange, bug, loading, error, onResolvedAction }) {
  const { t } = useI18n();
  const [confirming, setConfirming] = useState(false);
  const [followUpMode, setFollowUpMode] = useState(false);
  const [followUpMsg, setFollowUpMsg] = useState("");
  const [followUpSaving, setFollowUpSaving] = useState(false);
  const [lightbox, setLightbox] = useState({ open: false, idx: 0 });

  if (!open) return null;

  const close = () => onOpenChange?.(false);

  const handleConfirm = async () => {
    if (!bug) return;
    setConfirming(true);
    try {
      const res = await confirmBugResolved(bug.id);
      if (!res?.ok) throw new Error(res?.error || "failed");
      toast.success(t("bugReport.confirmSuccess"));
      onResolvedAction?.();
      close();
    } catch {
      toast.error(t("bugReport.errorToast"));
    } finally {
      setConfirming(false);
    }
  };

  const handleFollowUp = async () => {
    if (!bug) return;
    if (followUpMsg.trim().length < 2) {
      toast.error(t("bugReport.followUpMsgRequired"));
      return;
    }
    setFollowUpSaving(true);
    try {
      const res = await requestBugFollowUp(bug.id, followUpMsg.trim());
      if (!res?.ok) throw new Error(res?.error || "failed");
      toast.success(t("bugReport.followUpSuccess"));
      setFollowUpMode(false);
      setFollowUpMsg("");
      onResolvedAction?.();
      close();
    } catch {
      toast.error(t("bugReport.errorToast"));
    } finally {
      setFollowUpSaving(false);
    }
  };

  const canonical = bug ? normalizeBugStatus(bug.status) : "pending";
  const images = bug ? parseImageUrls(bug.image_urls_json || (Array.isArray(bug.image_urls) ? JSON.stringify(bug.image_urls) : "")) : [];
  const rs = bug ? (bug.resolution_summary || "").trim() : "";
  const pa = bug ? (bug.public_answer || "").trim() : "";
  const dupResolved = rs && pa && rs === pa;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" onClick={close}>
      <div
        className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-800">{t("bugReport.detailTitle")}</h2>
          <button onClick={close} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100" aria-label={t("bugReport.close")}>✕</button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
        ) : error || !bug ? (
          <div className="flex flex-col items-center py-10 text-center">
            <AlertCircle className="h-8 w-8 text-red-400" />
            <p className="mt-2 text-sm text-red-600">{t("bugReport.loadFail")}</p>
            <Button variant="outline" onClick={close} className="mt-3 h-10">{t("bugReport.close")}</Button>
          </div>
        ) : (
          <div className="space-y-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-slate-400">{t("bugReport.reportNumber")} {shortBugId(bug.id)}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${getBugStatusTone(bug.status)}`}>{getBugStatusLabel(bug.status)}</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{BUG_CATEGORY_LABELS[bug.category] || bug.category}</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{BUG_SEVERITY_LABELS[bug.severity] || bug.severity}</span>
            </div>

            <p className="break-words font-bold text-slate-800">{bug.title}</p>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="font-medium text-slate-600">{t("bugReport.descLabel")}</p>
              <p className="mt-1 whitespace-pre-wrap break-words text-slate-700">{bug.description}</p>
            </div>
            {bug.reproduction_steps && (
              <div className="rounded-xl bg-amber-50 p-3">
                <p className="font-medium text-amber-600">{t("bugReport.reproLabel")}</p>
                <p className="mt-1 whitespace-pre-wrap break-words text-slate-700">{bug.reproduction_steps}</p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 text-xs text-slate-500">
              <p>{t("bugReport.locationLabel")}: {bug.current_path || "-"}</p>
              <p>{t("bugReport.gameLabel")}: {bug.game_type || "-"}</p>
              <p>{t("bugReport.deviceLabel")}: {bug.device_type || "-"}</p>
              <p>{t("bugReport.browserLabel")}: {bug.browser_name || "-"}</p>
              <p>{t("bugReport.osLabel")}: {bug.operating_system || "-"}</p>
            </div>

            {images.length > 0 && (
              <div>
                <p className="font-medium text-slate-600">{t("bugReport.attachCount", { n: images.length })} <span className="text-xs font-normal text-slate-400">({t("bugReport.imageView")})</span></p>
                <div className="mt-1 flex gap-2 overflow-x-auto pb-1">
                  {images.map((url, i) => (
                    <button key={i} type="button" onClick={() => setLightbox({ open: true, idx: i })} className="shrink-0 cursor-pointer" aria-label={t("bugReport.imageZoom", { n: i + 1 })}>
                      <img src={url} alt={t("bugReport.attachAlt", { n: i + 1 })} className="h-24 w-24 rounded-lg border border-slate-200 object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 관리자 처리 결과 */}
            <div className="border-t border-slate-200 pt-3">
              <p className="font-bold text-slate-800">{t("bugReport.adminResultTitle")}</p>
              {canonical === "pending" && (
                <p className="mt-1 text-sm text-amber-700">{t("bugReport.pendingMsg")}</p>
              )}
              {canonical === "in_progress" && (
                <p className="mt-1 text-sm text-blue-700">{t("bugReport.inProgressMsg")}</p>
              )}
              {canonical === "resolved" && (
                <div className="mt-1 space-y-2">
                  <div className="rounded-xl bg-emerald-50 p-3">
                    {rs && !dupResolved && (
                      <>
                        <p className="mb-1 font-bold text-emerald-700">{t("bugReport.resultLabel")}</p>
                        <p className="whitespace-pre-wrap break-words text-slate-700">{bug.resolution_summary}</p>
                      </>
                    )}
                    {pa && (
                      <>
                        <p className={rs && !dupResolved ? "mt-2 text-xs font-medium text-emerald-700" : "mb-1 font-bold text-emerald-700"}>{t("bugReport.adminAnswerLabel")}</p>
                        <p className="mt-0.5 whitespace-pre-wrap break-words text-slate-700">{bug.public_answer}</p>
                      </>
                    )}
                    {bug.fixed_version && <p className="mt-2 text-xs text-slate-400">{t("bugReport.fixedVersion", { v: bug.fixed_version })}</p>}
                  </div>
                  {!bug.student_confirmed_resolved && !bug.follow_up_requested && (
                    <div className="space-y-2">
                      <p className="text-sm text-slate-600">{t("bugReport.resolvedQuestion")}</p>
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" disabled={confirming} onClick={handleConfirm} className="h-11 flex-1">
                          {confirming ? t("bugReport.processing") : t("bugReport.resolvedBtn")}
                        </Button>
                        <Button type="button" variant="outline" onClick={() => setFollowUpMode((v) => !v)} className="h-11 flex-1">
                          {t("bugReport.notResolvedBtn")}
                        </Button>
                      </div>
                      {followUpMode && (
                        <div className="space-y-2">
                          <Textarea
                            rows={3}
                            maxLength={1000}
                            placeholder={t("bugReport.followUpPlaceholder")}
                            value={followUpMsg}
                            onChange={(e) => setFollowUpMsg(e.target.value)}
                          />
                          <Button type="button" disabled={followUpSaving || followUpMsg.trim().length < 2} onClick={handleFollowUp} className="h-11 w-full">
                            {followUpSaving ? t("bugReport.sending") : t("bugReport.followUpBtn")}
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                  {bug.student_confirmed_resolved && (
                    <p className="inline-flex items-center gap-1 text-sm text-emerald-600"><CheckCircle className="h-4 w-4" />{t("bugReport.confirmedResolved")}{bug.student_confirmed_at ? ` · ${new Date(bug.student_confirmed_at).toLocaleString("ko-KR")}` : ""}</p>
                  )}
                  {bug.follow_up_requested && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                      <p className="inline-flex items-center gap-1 text-sm font-medium text-amber-700"><RotateCcw className="h-4 w-4" />{t("bugReport.followUpSent")}</p>
                      {bug.follow_up_message && <p className="mt-1 whitespace-pre-wrap break-words text-xs text-slate-600">{bug.follow_up_message}</p>}
                    </div>
                  )}
                </div>
              )}
              {canonical === "closed" && (
                <div className="mt-1 space-y-2">
                  <div className="rounded-xl bg-slate-100 p-3">
                    <p className="mb-1 font-bold text-slate-700">{t("bugReport.closedResultLabel")}</p>
                    {bug.closed_reason && <p className="whitespace-pre-wrap break-words text-slate-700">{bug.closed_reason}</p>}
                    {pa && (
                      <>
                        <p className="mt-2 text-xs font-medium text-slate-600">{t("bugReport.adminAnswerLabel")}</p>
                        <p className="mt-0.5 whitespace-pre-wrap break-words text-slate-700">{bug.public_answer}</p>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            <BugReportDateList bug={bug} />

            <div className="flex justify-end">
              <Button variant="outline" onClick={close} className="h-11">{t("bugReport.close")}</Button>
            </div>
          </div>
        )}
      </div>

      <BugImageLightbox
        open={lightbox.open}
        onOpenChange={(o) => setLightbox((s) => ({ ...s, open: o }))}
        images={images}
        startIndex={lightbox.idx}
      />
    </div>
  );
}