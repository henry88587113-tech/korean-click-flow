import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Lock, X } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 비회원이 회원 전용 게임을 시작할 때 표시되는 안내 모달.
 * 닫기(×) · Esc · 바깥 클릭으로 닫힌다(게임은 시작되지 않는다).
 */
export default function GuestGameBlockedDialog({ open, onClose }) {
  const navigate = useNavigate();
  const { t } = useI18n();

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const go = (path) => {
    onClose?.();
    navigate(path);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      data-testid="guest-game-blocked"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="guest-game-blocked-title"
        className="relative w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t("common.close")}
          className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
        >
          <X className="h-5 w-5" />
        </button>
        <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
          <Lock className="h-5 w-5" />
        </span>
        <h2 id="guest-game-blocked-title" className="mt-3 text-lg font-bold text-slate-800">
          {t("p2.game.guestGameTitle")}
        </h2>
        <p className="mt-2 break-keep text-sm text-slate-600">{t("p2.game.guestGameDesc")}</p>
        <div className="mt-5 flex flex-col gap-2">
          <Button
            onClick={() => go("/register")}
            className="h-12 w-full rounded-xl bg-blue-600 text-base font-bold text-white hover:bg-blue-700"
          >
            {t("p2.game.signUpFree")}
          </Button>
          <Button
            onClick={() => go("/login")}
            variant="outline"
            className="h-11 w-full rounded-xl"
          >
            {t("guest.loginPrompt")}
          </Button>
          <Button onClick={onClose} variant="ghost" className="h-11 w-full rounded-xl text-slate-500 hover:bg-slate-100">
            {t("common.close")}
          </Button>
        </div>
      </div>
    </div>
  );
}
