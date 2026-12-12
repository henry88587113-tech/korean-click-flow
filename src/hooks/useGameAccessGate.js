import { useState, useEffect, useCallback, useRef } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useUserProfile } from "@/hooks/useUserProfile";
import { useGuestTrial } from "@/hooks/useGuestTrial";
import { base44 } from "@/api/base44Client";
import {
  isProfileComplete,
  getMembershipType,
  isGuestAllowedGame,
  MEMBERSHIP_TYPES,
} from "@/lib/membershipAccess";

/**
 * 게임 시작 접근 게이트 훅.
 * - 게스트: 허용 게임 + 5판 제한(localStorage, 새로고침 유지, 완료 중복 차감 방지)
 * - 로그인: 서버(checkGameAccess) 권위 프로필 완성 판정 → 미완료 시 차단
 * - 서버 판정을 우선하고, 클라이언트 판정은 fallback.
 *
 * 반환:
 *   membership, profileCheck, guestTrial, blockReason, requestStart(onAllowed),
 *   clearBlock, refreshGuest, isGuest, profileLoading, serverCheck
 *
 * blockReason: null | "GUEST_LIMIT" | "GUEST_NOT_ALLOWED" | "PROFILE_INCOMPLETE"
 */
export function useGameAccessGate(gameCode) {
  const { user, isAuthenticated } = useAuth();
  const { profile, accountStatus, profileLoading } = useUserProfile();
  const { trialState, canStart: canGuestStart, refresh: refreshGuest } = useGuestTrial();
  const [blockReason, setBlockReason] = useState(null);
  const [serverCheck, setServerCheck] = useState(null);
  const [serverChecking, setServerChecking] = useState(false);

  const membership = getMembershipType({ user, accountStatus, isAuthenticated });
  const profileCheck = isProfileComplete(profile);

  // 서버 권위 판정(프로필 완성·회원 등급) — 로그인 회원만 호출.
  const verifyWithServer = useCallback(async () => {
    if (!isAuthenticated || !gameCode) return;
    setServerChecking(true);
    try {
      const res = await base44.functions.invoke("checkGameAccess", { game_code: gameCode });
      setServerCheck(res?.data ?? res);
    } catch {
      setServerCheck(null);
    } finally {
      setServerChecking(false);
    }
  }, [gameCode, isAuthenticated]);

  useEffect(() => {
    verifyWithServer();
  }, [verifyWithServer]);

  // 프로필 저장 완료 후 서버 접근 판정을 최신화한다(stale gate 해소).
  // profile의 id+updated_date가 바뀐 경우(실제 저장)에만 재검증 → 무한 루프 없음.
  const lastVerifiedProfileKeyRef = useRef(null);
  useEffect(() => {
    const profileKey = profile ? `${profile.id || ""}:${profile.updated_date || ""}` : null;
    if (!profileKey) return;
    if (lastVerifiedProfileKeyRef.current === null) {
      lastVerifiedProfileKeyRef.current = profileKey;
      return; // 초기 마운트 — 위 useEffect(verifyWithServer)가 처리
    }
    if (lastVerifiedProfileKeyRef.current === profileKey) return;
    lastVerifiedProfileKeyRef.current = profileKey;
    verifyWithServer();
  }, [profile, verifyWithServer]);

  const requestStart = useCallback(
    (onAllowed, { requireAuth = false } = {}) => {
      if (!isAuthenticated) {
        // requireAuth=true(릴레이) → 게스트 허용 게임 여부와 무관하게 로그인 필수.
        // Backend createRelayPracticePlan이 로그인 회원만 허용하므로 frontend와 정합.
        if (requireAuth || !isGuestAllowedGame(gameCode)) {
          setBlockReason("GUEST_NOT_ALLOWED");
          return;
        }
        const g = canGuestStart();
        if (!g.allowed) {
          setBlockReason("GUEST_LIMIT");
          return;
        }
        onAllowed?.();
        return;
      }
      // 로그인 — 관리자는 프로필 필수 입력 과정에서 제외
      if (membership === MEMBERSHIP_TYPES.ADMIN) {
        onAllowed?.();
        return;
      }
      // 서버 판정 우선, 없으면 클라이언트 fallback
      const complete = serverCheck ? !!serverCheck.profile_complete : profileCheck.complete;
      if (!complete) {
        setBlockReason("PROFILE_INCOMPLETE");
        return;
      }
      onAllowed?.();
    },
    [isAuthenticated, gameCode, canGuestStart, serverCheck, profileCheck, membership]
  );
  // backward-compatible: requireAuth 옵션 미사용 시 기존 단판 게스트 5판 정책 100% 동일.

  const clearBlock = useCallback(() => setBlockReason(null), []);

  return {
    membership,
    profileCheck,
    guestTrial: trialState,
    serverCheck,
    serverChecking,
    blockReason,
    requestStart,
    clearBlock,
    refreshGuest,
    isGuest: !isAuthenticated,
    profileLoading,
  };
}