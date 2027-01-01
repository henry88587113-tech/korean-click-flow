import React, { useState } from "react";
import { useI18n } from "@/i18n/I18nContext";
import { copyTextToClipboard, detectInAppBrowser, currentShareUrl } from "@/lib/googleAuth";

/**
 * 인앱 브라우저(카카오톡·인스타그램·페이스북·왓츠앱·라인) 안내 배너.
 *
 * 카카오톡 같은 앱 안의 브라우저에서는 Google 이 OAuth 를 막아(disallowed_useragent)
 * 구글 로그인 팝업/리디렉트가 모두 실패한다. 그래서 1탭으로 지금 주소를 복사해
 * Chrome/Safari 에 붙여넣어 열도록 안내한다. (게임은 로그인 없이 그대로 무료)
 */
export default function InAppBrowserBanner() {
  const { t } = useI18n();
  const browser = detectInAppBrowser();
  const [state, setState] = useState("idle"); // idle | ok | fail
  if (!browser) return null;

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(currentShareUrl());
    setState(ok ? "ok" : "fail");
  };

  return (
    <div
      data-testid="inapp-open-banner"
      data-browser={browser}
      role="alert"
      className="mb-5 rounded-2xl border-2 border-amber-300 bg-amber-50 p-3 text-left"
    >
      <p className="text-sm font-extrabold leading-snug text-amber-950">
        <span aria-hidden="true">📌 </span>
        {t("p32.googleAuth.inAppTitle")}
      </p>
      <p className="mt-1 text-xs font-semibold leading-relaxed text-amber-900">
        {t("p32.googleAuth.inAppBody")}
      </p>
      <button
        type="button"
        onClick={handleCopy}
        data-testid="inapp-copy-btn"
        className="mt-2.5 flex min-h-[52px] w-full items-center justify-center rounded-xl bg-amber-500 px-3 text-[15px] font-black leading-snug text-white shadow-[0_3px_0_#b45309] active:translate-y-[1px] active:shadow-none"
      >
        {t("p32.googleAuth.copyBtn")}
      </button>
      {state === "ok" && (
        <p data-testid="inapp-copy-msg" className="mt-2 rounded-lg bg-emerald-50 px-2 py-1.5 text-xs font-extrabold leading-relaxed text-emerald-800">
          {t("p32.googleAuth.copiedMsg")}
        </p>
      )}
      {state === "fail" && (
        <p data-testid="inapp-copy-msg" className="mt-2 rounded-lg bg-red-50 px-2 py-1.5 text-xs font-extrabold leading-relaxed text-red-700">
          {t("p32.googleAuth.copyFailMsg")}
        </p>
      )}
    </div>
  );
}
