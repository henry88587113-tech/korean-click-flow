import { useRef, useCallback } from "react";

/**
 * 공통 판정 잠금 훅 — 문제당 1회 판정을 보장합니다.
 *
 * 빠른 클릭, Enter 연타, 더블클릭으로 한 문제가 두 번 채점되지 않도록 합니다.
 *
 * 사용법:
 * ```js
 * const { isLocked, tryAcquireLock, releaseLock } = useJudgmentLock();
 *
 * // 판정 시도:
 * if (isLocked.current || inputDisabled) return; // 가드
 * if (!tryAcquireLock()) return; // 원자적 획득 (가드 후 이중 확인)
 * // ... 판정 로직 ...
 * // (releaseLock 호출하지 않음 — 판정 잠금 유지)
 *
 * // 다음 문제로 이동 시:
 * releaseLock(); // 잠금 해제
 * ```
 *
 * 판정 잠금은 정답·오답 판정 후 유지되며,
 * 다음 문제로 이동할 때만 해제됩니다.
 * 이렇게 하면 같은 문제에 대한 재제출·중복 채점이 원천 차단됩니다.
 *
 * @returns {{ isLocked: React.MutableRefObject<boolean>, tryAcquireLock: () => boolean, releaseLock: () => void }}
 */
export function useJudgmentLock() {
  const lockRef = useRef(false);

  const tryAcquireLock = useCallback(() => {
    if (lockRef.current) return false;
    lockRef.current = true;
    return true;
  }, []);

  const releaseLock = useCallback(() => {
    lockRef.current = false;
  }, []);

  return {
    isLocked: lockRef,
    tryAcquireLock,
    releaseLock,
  };
}