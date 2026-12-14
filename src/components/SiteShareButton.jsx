import React, { useCallback, useState } from "react";
import { Share2, Check } from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/i18n/I18nContext";

/**
 * SiteShareButton — 사이트 공유하기 버튼 (홈·마이페이지 공용)
 *
 * · 모바일·지원 브라우저: navigator.share 로 기기 공유 시트(카카오톡·문자·SNS)를 연다.
 * · PC 등 미지원 브라우저: 페이지 주소를 클립보드에 복사하고 토스트로 안내한다.
 */

/** 사이트 주소(해시 라우트·추적 파라미터 제외) — 공유는 항상 홈 주소로 보낸다. */
export function getSiteUrl() {
  if (typeof window === "undefined") return "";
  const { origin, pathname } = window.location;
  return `${origin}${pathname.replace(/index\.html?$/i, "")}`;
}

async function copyToClipboard(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* 아래 예비 방법으로 넘어간다 */
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-1000px";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

/** 공유 실행 — "shared" | "copied" | "cancelled" | "failed" */
export async function shareLink({ title, text, url }) {
  const target = url || getSiteUrl();
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url: target });
      return "shared";
    } catch (err) {
      if (err?.name === "AbortError") return "cancelled";
      /* 공유 시트를 못 열면 복사로 대체 */
    }
  }
  return (await copyToClipboard(target)) ? "copied" : "failed";
}

export default function SiteShareButton({ url, title, text, label, className = "", size = "md" }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  const handleShare = useCallback(async () => {
    const result = await shareLink({
      title: title || t("share.title"),
      text: text || t("share.text"),
      url: url || getSiteUrl(),
    });
    if (result === "copied") {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast.success(t("share.copied"));
    } else if (result === "failed") {
      toast.error(t("share.failed"));
    }
  }, [t, title, text, url]);

  const sizeClass = size === "sm" ? "h-10 px-4 text-sm" : "h-12 px-5 text-base";

  return (
    <button
      type="button"
      onClick={handleShare}
      data-testid="share-button"
      aria-label={t("share.button")}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-bold transition ${sizeClass} ${className}`}
    >
      {copied ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
      <span>{label || t("share.button")}</span>
    </button>
  );
}
