import React from "react";
import { Download, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildQrImageUrl } from "@/services/partnerService";
import { useI18n } from "@/i18n/I18nContext";

export default function PartnerQrCard({ link, partnerCode }) {
  const { t } = useI18n();
  const qrUrl = link ? buildQrImageUrl(link, 240) : "";

  const handleDownload = () => {
    if (!qrUrl) return;
    const a = document.createElement("a");
    a.href = qrUrl;
    a.download = `partner-qr-${partnerCode}.png`;
    a.target = "_blank";
    a.click();
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
          <QrCode className="h-5 w-5" />
        </span>
        <h3 className="text-sm font-bold text-slate-900">{t("partner.dashQrTitle")}</h3>
      </div>
      <p className="mt-2 text-xs leading-5 text-slate-500">{t("partner.dashQrDesc")}</p>
      <div className="mt-4 flex flex-col items-center gap-3">
        {qrUrl ? (
          <img
            src={qrUrl}
            alt="QR"
            width={170}
            height={170}
            className="rounded-xl border border-slate-200 bg-white p-1"
          />
        ) : (
          <div className="flex h-[170px] w-[170px] items-center justify-center rounded-xl border border-dashed border-slate-200 text-slate-300">
            <QrCode className="h-10 w-10" />
          </div>
        )}
        <Button variant="outline" size="sm" onClick={handleDownload} disabled={!qrUrl}>
          <Download className="mr-1.5 h-4 w-4" /> {t("partner.dashQrDownload")}
        </Button>
      </div>
    </div>
  );
}