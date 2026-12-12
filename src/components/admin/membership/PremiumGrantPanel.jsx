import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Crown, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useI18n } from "@/i18n/I18nContext";

export default function PremiumGrantPanel() {
  const { t } = useI18n();
  const DURATION_OPTIONS = [
    { value: 1, label: t("premium.plan.oneMonth") },
    { value: 6, label: t("premium.plan.sixMonths") },
    { value: 12, label: t("premium.plan.twelveMonths") },
  ];

  const [userId, setUserId] = useState("");
  const [duration, setDuration] = useState(1);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const handleGrant = async () => {
    if (!userId.trim()) {
      setError(t("premium.admin.userIdRequired"));
      return;
    }
    setSubmitting(true);
    setError("");
    setResult(null);
    try {
      const res = await base44.functions.invoke("grantPremiumAdmin", {
        owner_user_id: userId.trim(),
        duration_months: duration,
        reason: reason.trim(),
      });
      const r = res?.data ?? res;
      if (r?.ok) {
        setResult(r);
      } else {
        setError(r?.error || t("premium.admin.grantFail"));
      }
    } catch (e) {
      setError(e?.message || t("premium.admin.grantFail"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-center gap-2">
        <Crown className="h-5 w-5 text-amber-500" />
        <h3 className="text-base font-bold text-slate-800">{t("premium.admin.grantTitle")}</h3>
      </div>
      <p className="mt-1 text-sm text-slate-500">
        {t("premium.admin.grantDesc")}
      </p>

      <div className="mt-4 space-y-4">
        <div>
          <Label className="text-sm font-medium text-slate-600">{t("premium.admin.userId")}</Label>
          <Input
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            placeholder={t("premium.admin.userIdPlaceholder")}
            className="mt-1"
          />
        </div>

        <div>
          <Label className="text-sm font-medium text-slate-600">{t("premium.admin.duration")}</Label>
          <div className="mt-1 flex gap-2">
            {DURATION_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDuration(opt.value)}
                className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition ${
                  duration === opt.value
                    ? "border-blue-500 bg-blue-50 text-blue-700"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <Label className="text-sm font-medium text-slate-600">{t("premium.admin.reason")}</Label>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t("premium.admin.reasonPlaceholder")}
            className="mt-1"
            maxLength={500}
            rows={2}
          />
        </div>

        <Button
          type="button"
          onClick={handleGrant}
          disabled={submitting}
          className="w-full rounded-xl bg-amber-500 hover:bg-amber-600"
        >
          {submitting ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <Crown className="me-2 h-4 w-4" />}
          {t("premium.admin.grantButton")}
        </Button>

        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
        )}
        {result && (
          <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
            <p className="font-semibold">{t("premium.admin.grantSuccess")}</p>
            <p className="mt-1 text-xs">
              {t("premium.admin.grantPeriod")}: {result.premium_started_at?.slice(0, 10)} ~ {result.premium_expires_at?.slice(0, 10)}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}