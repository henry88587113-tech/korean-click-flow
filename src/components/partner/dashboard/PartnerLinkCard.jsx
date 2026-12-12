import React, { useState } from "react";
import { Copy, Check, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useI18n } from "@/i18n/I18nContext";

export default function PartnerLinkCard({ link }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast.success(t("partner.dashCopyDone"));
    } catch {}
  };

  return (
    <div className="rounded-2xl border border-blue-200 bg-white p-5 shadow-sm md:p-6">
      <div className="flex items-center gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
          <Link2 className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-base font-bold text-slate-900">{t("partner.dashLinkTitle")}</h2>
          <p className="mt-0.5 text-xs text-slate-500">{t("partner.dashLinkDesc")}</p>
        </div>
      </div>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <code
          className="flex-1 truncate rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700"
          title={link}
        >
          {link || "—"}
        </code>
        <Button onClick={handleCopy} disabled={!link} className="shrink-0">
          {copied ? <Check className="mr-1.5 h-4 w-4" /> : <Copy className="mr-1.5 h-4 w-4" />}
          {t("partner.dashCopyLink")}
        </Button>
      </div>
    </div>
  );
}