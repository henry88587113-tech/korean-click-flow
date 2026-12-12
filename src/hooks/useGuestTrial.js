import { useState, useCallback } from "react";
import { useAuth } from "@/lib/AuthContext";
import {
  getGuestTrialState,
  canGuestStartGame,
  markGuestGameCompleted,
} from "@/lib/guestTrialUtils";

/**
 * 비회원 게임 체험 관리 훅.
 * 로그인 사용자는 체험 제한을 적용하지 않음.
 */
export function useGuestTrial() {
  const { isAuthenticated } = useAuth();
  const isGuest = !isAuthenticated;
  const [trialState, setTrialState] = useState(() => getGuestTrialState());

  const canStart = useCallback(() => {
    if (isAuthenticated) {
      return { allowed: true, isGuest: false };
    }
    const result = canGuestStartGame();
    return { ...result, isGuest: true };
  }, [isAuthenticated]);

  const markCompleted = useCallback(
    (clientSessionId) => {
      if (isAuthenticated) return getGuestTrialState();
      const result = markGuestGameCompleted(clientSessionId);
      setTrialState(result);
      return result;
    },
    [isAuthenticated]
  );

  const refresh = useCallback(() => {
    setTrialState(getGuestTrialState());
  }, []);

  return {
    isGuest,
    trialState,
    canStart,
    markCompleted,
    refresh,
  };
}