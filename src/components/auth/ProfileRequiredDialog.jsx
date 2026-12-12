import React from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { X, UserCircle2 } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import { isSafeGameReturnPath } from "@/lib/gamePlayPaths";

// 프로필 필드 키 → 번역 키
const FIELD_TKEY = {
  profile_image: "profile.photo",
  official_name: "profile.officialName",
  country: "profile.country",
  nickname: "profile.nickname",
  native_language: "profile.nativeLanguage",
  ui_language: "profile.uiLanguage",
};

/**
 * 프로필 미완료 회원에게 게임 시작을 차단하고 필수 필드를 안내하는 모달.
 * "프로필 완성하기" 버튼은 마이페이지(/my-learning)로 이동해 기존 ProfileEditModal을 유도.
 * 닫기 버튼으로 닫아도 게임은 시작되지 않는다(호출측에서 제어).
 */
export default function ProfileRequiredDialog({ open, onClose, missingFields = [], returnTo }) {
  const navigate = useNavigate();
  const { t } = useI18n();
  if (!open) return null;

  const fields = missingFields.length > 0 ? missingFields : ["profile_image", "official_name", "country"];
  const labels = fields.map((k) => (FIELD_TKEY[k] ? t(FIELD_TKEY[k]) : k));

  // 프로필 저장을 마치면 원래 시작하려던 게임으로 돌아갈 수 있도록 경로를 전달한다.
  const handleEditProfile = () => {
    onClose();
    const from =
      returnTo || `${window.location.pathname}${window.location.search || ""}`;
    const params = new URLSearchParams({ tab: "overview", openProfile: "1" });
    if (isSafeGameReturnPath(from)) params.set("returnTo", from);
    navigate(`/my-learning?${params.toString()}`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-sm flex-col overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <UserCircle2 className="h-6 w-6" />
          </div>
          <button
            onClick={onClose}
            aria-label={t("common.close")}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <h2 className="mt-4 pr-8 text-lg font-bold text-slate-800">
          {t("profile.incompleteTitle")}
        </h2>
        <p className="mt-2 break-keep text-sm leading-relaxed text-slate-600">
          {t("profile.incompleteDesc")}
        </p>

        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs font-semibold text-slate-500">{t("profile.required")}</p>
          <ul className="mt-2 space-y-1.5">
            {labels.map((l) => (
              <li key={l} className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                {l}
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-5 flex flex-col gap-2">
          <Button
            onClick={handleEditProfile}
            className="h-12 w-full rounded-xl bg-blue-600 text-base font-bold hover:bg-blue-700"
          >
            {t("profile.incompleteAction")}
          </Button>
          <Button
            onClick={onClose}
            variant="ghost"
            className="h-11 w-full rounded-xl text-slate-500 hover:bg-slate-100"
          >
            {t("common.close")}
          </Button>
        </div>
      </div>
    </div>
  );
}