import React, { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { StarRatingInput } from "./StarRating";
import { submitReview } from "@/services/reviewService";
import { GAME_TYPE_LABELS } from "@/lib/learningStatsUtils";
import { useToast } from "@/components/ui/use-toast";
import { useI18n } from "@/i18n/I18nContext";

const GAME_TYPES = Object.keys(GAME_TYPE_LABELS);

export function ReviewWriteDialog({ open, onOpenChange, preScope, preGameType, onSubmitted, existingReview }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const [scope, setScope] = useState(preScope || "service");
  const [gameType, setGameType] = useState(preGameType || "");
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [agree, setAgree] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (open) {
      setScope(preScope || existingReview?.review_scope || "service");
      setGameType(preGameType || existingReview?.game_type || "");
      setRating(existingReview?.rating || 0);
      setTitle(existingReview?.title || "");
      setContent(existingReview?.content || "");
      setAgree(false);
      setErr("");
    }
  }, [open, preScope, preGameType, existingReview]);

  const handleSubmit = async () => {
    setErr("");
    if (rating === 0) { setErr(t("review.ratingRequired")); return; }
    if (content.trim().length < 10) { setErr(t("review.contentTooShort")); return; }
    if (!agree) { setErr(t("review.agreeRequired")); return; }

    setSubmitting(true);
    try {
      const data = await submitReview({
        review_scope: scope,
        game_type: scope === "game" ? gameType : "",
        rating,
        title: title.trim(),
        content: content.trim(),
      });
      toast({
        title: data.action === "updated" ? t("review.updateSuccess") : t("review.createSuccess"),
        description: t("review.reviewPending"),
      });
      onOpenChange?.(false);
      onSubmitted?.();
    } catch (e) {
      const msg = e?.message || "";
      const friendly = {
        unauthenticated: t("review.unauthenticated"),
        no_learning_history: t("review.noLearningHistory"),
        game_not_played: t("review.gameNotPlayed"),
        invalid_rating: t("review.invalidRating"),
        content_too_short: t("review.contentTooShort2"),
        already_reported: t("review.alreadyReported"),
      }[msg] || t("review.submitFail");
      setErr(friendly);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("review.writeDialogTitle")}</DialogTitle>
          <DialogDescription>
            {t("review.writeDialogDesc")}
            <br />
            {t("review.privacyWarning")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {!existingReview && (
            <div className="space-y-2">
              <Label>{t("review.scopeLabel")}</Label>
              <div className="flex gap-2">
                <Button
                  variant={scope === "service" ? "default" : "outline"}
                  size="sm"
                  onClick={() => { setScope("service"); setGameType(""); }}
                >
                  {t("review.scopeService")}
                </Button>
                <Button
                  variant={scope === "game" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setScope("game")}
                >
                  {t("review.scopeGame")}
                </Button>
              </div>
            </div>
          )}

          {scope === "game" && !existingReview && (
            <div className="space-y-2">
              <Label>{t("review.gameLabel")}</Label>
              <select
                value={gameType}
                onChange={(e) => setGameType(e.target.value)}
                className="w-full rounded-lg border border-input px-3 py-2 text-sm"
              >
                <option value="">{t("review.gameSelectPlaceholder")}</option>
                {GAME_TYPES.map((g) => (
                  <option key={g} value={g}>{GAME_TYPE_LABELS[g]}</option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-2">
            <Label>{t("review.ratingLabel")}</Label>
            <StarRatingInput value={rating} onChange={setRating} />
          </div>

          <div className="space-y-2">
            <Label>{t("review.titleLabel")}</Label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value.slice(0, 80))}
              placeholder={t("review.titlePlaceholder")}
              maxLength={80}
            />
          </div>

          <div className="space-y-2">
            <Label>{t("review.contentLabel")}</Label>
            <Textarea
              value={content}
              onChange={(e) => setContent(e.target.value.slice(0, 1000))}
              placeholder={t("review.contentPlaceholder")}
              rows={5}
              maxLength={1000}
            />
            <p className="text-end text-xs text-slate-400">{t("review.contentCount", { count: content.length })}</p>
          </div>

          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              checked={agree}
              onChange={(e) => setAgree(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300"
            />
            <span className="text-xs text-slate-500">
              {t("review.agreeText")}
            </span>
          </label>

          {err && (
            <p className="text-sm text-red-500">{err}</p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange?.(false)}>{t("review.cancel")}</Button>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting ? t("review.submitting") : existingReview ? t("review.editSubmit") : t("review.submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}