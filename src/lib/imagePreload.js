/**
 * 이미지 게임 전용 슬라이딩 preload 헬퍼 (V1).
 * - 세션 내 URL 상태 추적으로 중복 요청 차단
 * - 브라우저 환경에서만 동작 (SSR/테스트 환경 보호)
 * - preload 실패가 게임 진행을 막지 않음 (절대 reject 하지 않음)
 * - 게임 로직/DB/교재/채점/타이머와 무관한 순수 유틸
 */

const loadedUrls = new Set();
const inflight = new Map(); // url -> Promise<void>

function isBrowser() {
  return typeof window !== "undefined" && typeof Image !== "undefined";
}

/**
 * 단일 이미지 preload. 이미 로드/요청 중이면 즉시 resolve.
 * @param {string} url
 * @param {{ priority?: "low"|"high"|"auto" }} [options]
 * @returns {Promise<void>}
 */
export function preloadImage(url, options = {}) {
  if (!url || typeof url !== "string") return Promise.resolve();
  if (loadedUrls.has(url)) return Promise.resolve();
  if (inflight.has(url)) return inflight.get(url);
  if (!isBrowser()) return Promise.resolve();

  const priority =
    options.priority === "high" ? "high" : options.priority === "auto" ? "auto" : "low";

  const p = new Promise((resolve) => {
    const img = new Image();
    try { img.decoding = "async"; } catch (_) {}
    try { img.fetchPriority = priority; } catch (_) {}
    img.onload = () => { loadedUrls.add(url); inflight.delete(url); resolve(); };
    // 실패해도 reject 하지 않음 — 게임 진행/채점에 영향 0
    img.onerror = () => { inflight.delete(url); resolve(); };
    img.src = url;
  });

  inflight.set(url, p);
  return p;
}

/**
 * idle 상태에서 콜백 실행. requestIdleCallback 미지원 시 setTimeout fallback.
 * @param {() => void} cb
 * @param {number} [fallbackMs=600]
 */
export function runOnIdle(cb, fallbackMs = 600) {
  if (!isBrowser()) { try { cb(); } catch (_) {} return; }
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(() => { try { cb(); } catch (_) {} });
  } else {
    setTimeout(() => { try { cb(); } catch (_) {} }, fallbackMs);
  }
}