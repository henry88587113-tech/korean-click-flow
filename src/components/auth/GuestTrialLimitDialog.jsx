import React from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 비회원 무료 체험 5회 도달 시 표시되는 안내 모달.
 * 닫아도 게임이 시작되지 않음 (호출측에서 제어).
 */
export default function GuestTrialLimitDialog({ open, onClose }) {
  const navigate = useNavigate();
  const { t } = useI18n();

  if (!open) return null;

  const handleRegister = () => {
    onClose();
    navigate("/register");
  };

  const handleLogin = () => {
    onClose();
    navigate("/login");
  };

  const handleHome = () => {
    onClose();
    navigate("/");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-sm flex-col overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        {/* 헤더 + 닫기 */}
        <div className="flex items-start justify-between">
          <h2 className="pr-8 text-lg font-bold text-slate-800">
            {t("guest.limitTitle")}
          </h2>
          <button
            onClick={onClose}
            aria-label={t("common.close")}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 설명 */}
        <p className="mt-3 text-sm text-slate-600">
          {t("guest.limitDesc")}
        </p>

        {/* 사용량 표시 */}
        <div className="mt-4 flex items-center justify-center gap-4 rounded-lg bg-slate-50 px-4 py-3">
          <div className="text-center">
            <p className="text-xs text-slate-500">{t("guest.usedPlays", { count: 5 })}</p>
            <p className="mt-0.5 text-sm font-bold text-slate-700">5/5</p>
          </div>
          <div className="h-8 w-px bg-slate-200" />
          <div className="text-center">
            <p className="text-xs text-slate-500">{t("guest.remainingPlays", { count: 0 })}</p>
            <p className="mt-0.5 text-sm font-bold text-slate-700">0</p>
          </div>
        </div>

        {/* 버튼 */}
        <div className="mt-5 flex flex-col gap-2">
          <Button
            onClick={handleRegister}
            className="h-12 w-full rounded-xl bg-blue-600 text-base font-bold hover:bg-blue-700 text-white"
          >
            {t("guest.limitSignup")}
          </Button>
          <Button
            onClick={handleLogin}
            variant="outline"
            className="h-11 w-full rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50"
          >
            {t("guest.limitLogin")}
          </Button>
          <Button
            onClick={handleHome}
            variant="ghost"
            className="h-11 w-full rounded-xl text-slate-500 hover:bg-slate-100"
          >
            {t("result.backToHome")}
          </Button>
        </div>
      </div>
    </div>
  );
}