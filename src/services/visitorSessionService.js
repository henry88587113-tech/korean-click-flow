import { base44 } from "@/api/base44Client";
import { appParams } from "@/lib/app-params";

const unwrap = (r) => r?.data ?? r;

export async function sendVisitorSessionEvent(payload) {
  return unwrap(await base44.functions.invoke("trackVisitorSession", payload));
}

/**
 * sendBeacon / fetch keepalive 기반 세션 종료 요청.
 * 페이지 닫힘 시에도 가능한 전송을 시도하며, 실패해도 앱 사용에 영향 없음.
 */
export function sendVisitorSessionEnd(payload) {
  try {
    const token =
      localStorage.getItem("base44_access_token") ||
      localStorage.getItem("token") ||
      "";
    const url = `/api/apps/${appParams.appId}/functions/trackVisitorSession`;
    if (navigator.sendBeacon) {
      const blob = new Blob([JSON.stringify(payload)], {
        type: "application/json",
      });
      return navigator.sendBeacon(url, blob);
    }
    const headers = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;
    fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {});
    return true;
  } catch {
    return false;
  }
}