import React from "react";
import { useUserProfile } from "@/hooks/useUserProfile";
import { useI18nProfileSync } from "@/i18n/I18nContext";

// 로그인 사용자의 UserProfile.ui_language를 i18n에 반영하는 브릿지.
// 사용자가 직접 언어를 선택한(manual) 적이 있으면 프로필 언어를 무시한다.
// 게스트/수동 선택 시 아무 동작도 하지 않는다.
export default function I18nProfileSyncBridge() {
  const { profile } = useUserProfile();
  useI18nProfileSync(profile?.ui_language);
  return null;
}