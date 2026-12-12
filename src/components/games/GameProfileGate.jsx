import React, { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { AlertTriangle } from "lucide-react";
import ProfileRequiredDialog from "@/components/auth/ProfileRequiredDialog";
import { useAuth } from "@/lib/AuthContext";
import { useUserProfile } from "@/hooks/useUserProfile";
import { isProfileComplete } from "@/lib/membershipAccess";
import { isGamePlayPath } from "@/lib/gamePlayPaths";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 게임 "직접 URL 진입"까지 포함한 프로필 필수 게이트.
 * - 비회원(게스트): 기존 체험 정책 그대로 통과 (변경 없음)
 * - 관리자: 프로필 필수 입력 제외 (서버 checkGameAccess와 동일 기준)
 * - 로그인 회원: 서버와 동일한 규칙(사진·영문 이름·국가)으로 판정, 미완료면 게임을 렌더하지 않는다.
 * - 인증/프로필 확인 전에는 게임을 렌더하지 않고 로딩을 보여준다.
 * - 프로필 조회에 실패하면 임의로 통과시키지 않고 재시도 화면을 보여준다.
 *
 * 게임 소개/목록 페이지와 /games/start/:gameCode(자체 게이트 보유)는 대상이 아니다.
 */

function GateSpinner() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-slate-800" />
    </div>
  );
}

function GateError({ onRetry }) {
  const { t } = useI18n();
  return (
    <div className="flex min-h-[70vh] items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h2 className="mt-4 break-keep text-lg font-bold text-slate-800">
          {t("p2.profile.profileCheckErrorTitle")}
        </h2>
        <p className="mt-2 break-keep text-sm leading-relaxed text-slate-600">
          {t("p2.profile.profileCheckErrorDesc")}
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <Button
            onClick={onRetry}
            className="h-12 w-full rounded-xl bg-blue-600 text-base font-bold hover:bg-blue-700"
          >
            {t("common.retry")}
          </Button>
          <Button
            asChild
            variant="ghost"
            className="h-11 w-full rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <Link to="/games">{t("p2.game.backToGames")}</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function GameProfileGate({ children }) {
  const location = useLocation();
  const { user, isAuthenticated, isLoadingAuth } = useAuth();
  const { t } = useI18n();
  const active = isGamePlayPath(location.pathname);
  const isMember = isAuthenticated && user?.role !== "admin";
  const { profile, profileLoading, profileError, fetchProfile } = useUserProfile({
    enabled: active && isMember,
  });
  const [dismissed, setDismissed] = useState(false);

  // 게임 플레이 경로가 아니면 그대로 통과 (소개/목록/관리자 화면 영향 없음)
  if (!active) return children;

  // 인증 상태 확인 전에는 게임을 렌더하지 않는다 (미완료 회원의 순간 통과 방지)
  if (isLoadingAuth) return <GateSpinner />;

  // 비회원(게스트 체험)·관리자: 기존 정책 유지
  if (!isMember) return children;

  if (profileLoading) return <GateSpinner />;
  if (profileError) return <GateError onRetry={fetchProfile} />;

  const check = isProfileComplete(profile);
  if (check.complete) return children;

  return (
    <div className="flex min-h-[70vh] items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <h2 className="break-keep text-lg font-bold text-slate-800">
          {t("p2.profile.incompleteGateTitle")}
        </h2>
        <p className="mt-2 break-keep text-sm leading-relaxed text-slate-600">
          {t("p2.profile.incompleteGateDesc")}
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <Button
            onClick={() => setDismissed(false)}
            className="h-12 w-full rounded-xl bg-blue-600 text-base font-bold hover:bg-blue-700"
          >
            {t("profile.incompleteAction")}
          </Button>
          <Button
            asChild
            variant="ghost"
            className="h-11 w-full rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <Link to="/games">{t("p2.game.backToGames")}</Link>
          </Button>
        </div>
      </div>

      <ProfileRequiredDialog
        open={!dismissed}
        onClose={() => setDismissed(true)}
        missingFields={check.missing_fields}
        returnTo={`${location.pathname}${location.search || ""}`}
      />
    </div>
  );
}