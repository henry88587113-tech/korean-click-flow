/**
 * 자동 갱신(폴링) 공통 가드.
 * - 이전 요청이 끝나기 전에는 다음 주기를 건너뛴다(요청 중첩 방지).
 * - 탭이 숨겨져 있으면 네트워크 요청을 보내지 않는다.
 * 화면에 표시 중인 데이터는 각 훅이 그대로 유지한다.
 */
export function shouldSkipRefresh(busy) {
  if (busy) return true;
  if (typeof document !== "undefined" && document.visibilityState !== "visible") return true;
  return false;
}

export function createRefreshGuard() {
  let busy = false;
  return async (task) => {
    if (shouldSkipRefresh(busy)) return;
    busy = true;
    try {
      await task();
    } finally {
      busy = false;
    }
  };
}