/**
 * 회원가입 전환 Attribution 전송 서비스 (fire-and-forget).
 * 이벤트 전송 실패는 앱 사용에 영향을 주지 않는다.
 */
import { base44 } from "@/api/base44Client";
import {
  getFirstAttribution,
  getGuestGamePlayInfo,
  getVisitorKey,
  getDeviceType,
} from "@/lib/signupAttribution";

const unwrap = (r) => r?.data ?? r;

function buildEventPayload(eventType, pagePath, gameType) {
  const attr = getFirstAttribution();
  return {
    visitor_key: getVisitorKey(),
    event_type: eventType,
    page_path: String(pagePath || "").slice(0, 200),
    device_type: getDeviceType(),
    utm_source: attr.utm_source || "",
    utm_medium: attr.utm_medium || "",
    utm_campaign: attr.utm_campaign || "",
    utm_content: attr.utm_content || "",
    game_type: gameType ? String(gameType).slice(0, 60) : "",
  };
}

export function trackGameStart(pagePath) {
  try {
    base44.functions
      .invoke("trackAttributionEvent", buildEventPayload("game_start", pagePath, ""))
      .catch(() => {});
  } catch {
    // 무시
  }
}

export function trackGameCompleted(gameType) {
  try {
    base44.functions
      .invoke(
        "trackAttributionEvent",
        buildEventPayload("game_complete", window.location.pathname, gameType),
      )
      .catch(() => {});
  } catch {
    // 무시
  }
}

export function trackSignupClick(pagePath) {
  try {
    base44.functions
      .invoke("trackAttributionEvent", buildEventPayload("signup_click", pagePath, ""))
      .catch(() => {});
  } catch {
    // 무시
  }
}

export function trackSignupPageView(pagePath) {
  try {
    base44.functions
      .invoke("trackAttributionEvent", buildEventPayload("signup_page_view", pagePath, ""))
      .catch(() => {});
  } catch {
    // 무시
  }
}

export function trackSignupSubmit(pagePath) {
  try {
    base44.functions
      .invoke("trackAttributionEvent", buildEventPayload("signup_submit", pagePath, ""))
      .catch(() => {});
  } catch {
    // 무시
  }
}

/**
 * 회원가입 직후 최초 유입 정보 저장 요청. 결과를 반환한다(성공 여부 판단용).
 */
export async function syncSignupAttribution() {
  const attr = getFirstAttribution();
  const guest = getGuestGamePlayInfo();
  const payload = {
    visitor_key: getVisitorKey(),
    first_utm_source: attr.utm_source || "",
    first_utm_medium: attr.utm_medium || "",
    first_utm_campaign: attr.utm_campaign || "",
    first_utm_content: attr.utm_content || "",
    first_landing_page: attr.landing_page || "",
    first_visit_at: attr.first_visit_at || "",
    signup_device: getDeviceType(),
    game_played_before_signup: guest.played,
    first_game_type: guest.first_game_type || "",
  };
  return unwrap(await base44.functions.invoke("saveSignupAttribution", payload));
}