import { useCallback, useSyncExternalStore } from "react";
import { useAuth } from "@/lib/AuthContext";
import {
  getGuestTrialSnapshot,
  subscribeGuestTrial,
  canGuestStartGame,
  markGuestGameCompleted,
} from "@/lib/guestTrialUtils";

/**
 * 비회원 게임 체험 관리 훅.
 * 로그인 사용자는 체험 제한을 적용하지 않음.
 *
 * 횟수는 localStorage 단일 원본을 구독한다 — 게임을 마쳐 횟수가 줄면
 * 화면에 떠 있는 배지/안내가 모두 같은 값으로 즉시 바뀐다.
 */
export function useGuestTrial() {
  const { isAuthenticated } = useAuth();
  const isGuest = !isAuthenticated;
  const trialState = useSyncExternalStore(
    subscribeGuestTrial,
    getGuestTrialSnapshot,
    getGuestTrialSnapshot
  );

  const canStart = useCallback(() => {
    if (isAuthenticated) {
      return { allowed: true, isGuest: false };
    }
    const result = canGuestStartGame();
    return { ...result, isGuest: true };
  }, [isAuthenticated]);

  const markCompleted = useCallback(
    (clientSessionId) => {
      if (isAuthenticated) return getGuestTrialSnapshot();
      return markGuestGameCompleted(clientSessionId);
    },
    [isAuthenticated]
  );

  const refresh = useCallback(() => getGuestTrialSnapshot(), []);

  return {
    isGuest,
    trialState,
    canStart,
    markCompleted,
    refresh,
  };
}
