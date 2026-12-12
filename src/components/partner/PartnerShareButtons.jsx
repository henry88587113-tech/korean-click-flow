import React, { useState } from "react";
import { Copy, Check, Share2, MessageCircle, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useI18n } from "@/i18n/I18nContext";

export default function PartnerShareButtons({ link }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  const openShare = (url) => {
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleCopy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast.success(t("partner.dashCopyDone"));
    } catch {}
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: "MalmonClick", text: t("partner.shareText"), url: link });
      } catch {}
    } else {
      handleCopy();
    }
  };

  const enc = encodeURIComponent(link);
  const encText = encodeURIComponent(t("partner.shareText"));

  const Btn = ({ onClick, icon: Icon, label, variant = "outline" }) => (
    <Button size="sm" variant={variant} onClick={onClick} className="gap-1.5">
      <Icon className="h-4 w-4" /> {label}
    </Button>
  );

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
          <Share2 className="h-5 w-5" />
        </span>
        <h3 className="text-sm font-bold text-slate-900">{t("partner.dashShareTitle")}</h3>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Btn onClick={handleNativeShare} icon={Share2} label={t("partner.shareNative")} variant="default" />
        <Btn onClick={() => openShare(`https://story.kakao.com/share?url=${enc}`)} icon={MessageCircle} label={t("partner.shareKakao")} />
        <Btn onClick={() => openShare(`https://social-plugins.line.me/lineit/share?url=${enc}`)} icon={Send} label={t("partner.shareLine")} />
        <Btn onClick={() => openShare(`https://twitter.com/intent/tweet?url=${enc}&text=${encText}`)} icon={Share2} label={t("partner.shareX")} />
        <Btn onClick={() => openShare(`https://www.facebook.com/sharer/sharer.php?u=${enc}`)} icon={Share2} label={t("partner.shareFacebook")} />
        <Btn onClick={handleCopy} icon={copied ? Check : Copy} label={t("partner.shareCopy")} />
      </div>
    </div>
  );
}