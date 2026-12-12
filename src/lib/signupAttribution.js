/**
 * 회원가입 전환 Attribution 클라이언트 유틸 (V1).
 * ── 최초 유입 정보:
 *   - localStorage(최초 1회 캡처, 가입 시까지 유지) + sessionStorage(세션 중 유지) 이중 저장.
 *   - 최초 유입 우선, 세션 값은 최초 값이 없을 때만 사용.
 * ── visitor_key는 VisitorPresenceTracker와 동일 localStorage 키를 사용해
 *   방문 세션 데이터와 동일한 사용자 흐름으로 조인된다.
 * 기존 방문자/회원 데이터는 변경하지 않는다(읽기 전용 참조).
 */

import { getGuestTrialState } from "./guestTrialUtils";

const ATTR_STORAGE = "malmoonclick_signup_attr_v1"; // 최초 유입 (localStorage)
const ATTR_SESSION = "malmoonclick_signup_attr_session_v1"; // 세션 유지 (sessionStorage)
const GUEST_GAME_STORAGE = "malmoonclick_guest_game_info_v1"; // 게스트 게임 첫 체험 기록
const SYNC_FLAG = "malmoonclick_signup_attr_synced_v1"; // 사용자별 저장 완료 플래그
const VISITOR_KEY_STORAGE = "malmo_visitor_key_v1"; // useVisitorPresenceTracker와 동일 키

function safeGet(store, key) {
  try {
    const raw = store.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function safeSet(store, key, val) {
  try {
    store.setItem(key, JSON.stringify(val));
  } catch {
    // 저장 실패 시 무시
  }
}

export function getVisitorKey() {
  try {
    let v = localStorage.getItem(VISITOR_KEY_STORAGE);
    if (!v) {
      v = `v_${crypto.randomUUID().replaceAll("-", "")}`;
      localStorage.setItem(VISITOR_KEY_STORAGE, v);
    }
    return v;
  } catch {
    return "";
  }
}

export function getDeviceType() {
  const w = typeof window !== "undefined" ? window.innerWidth : 1024;
  return w < 640 ? "mobile" : w < 1024 ? "tablet" : "desktop";
}

/**
 * 최초 방문 UTM 캡처.
 * UTM(utm_source/medium/campaign/content)이 붙은 최초 방문 시 값을 저장하고
 * 세션 중 유지하며, 브라우저 최초 유입 정보는 가입 시까지 유지된다.
 */
export function captureFirstVisitAttribution() {
  try {
    const params = new URLSearchParams(window.location.search);
    const utm = {
      utm_source: params.get("utm_source") || "",
      utm_medium: params.get("utm_medium") || "",
      utm_campaign: params.get("utm_campaign") || "",
      utm_content: params.get("utm_content") || "",
    };
    const hasUtm = !!(utm.utm_source || utm.utm_medium || utm.utm_campaign || utm.utm_content);
    const landing = `${window.location.pathname}${window.location.search}`.slice(0, 200);
    const now = new Date().toISOString();
    // 세션 중 유지 — 세션 내 최초 UTM만 유지
    if (hasUtm && !sessionStorage.getItem(ATTR_SESSION)) {
      safeSet(sessionStorage, ATTR_SESSION, { ...utm, landing_page: landing, first_visit_at: now });
    }
    // 최초 유입 — 브라우저 최초 1회만 기록(가입 시 사용)
    if (!localStorage.getItem(ATTR_STORAGE)) {
      safeSet(localStorage, ATTR_STORAGE, { ...utm, landing_page: landing, first_visit_at: now });
    }
  } catch {
    // 캡처 실패 시 무시
  }
}

export function getFirstAttribution() {
  const first = safeGet(localStorage, ATTR_STORAGE);
  if (first) return first;
  const session = safeGet(sessionStorage, ATTR_SESSION);
  if (session) return session;
  return {
    utm_source: "",
    utm_medium: "",
    utm_campaign: "",
    utm_content: "",
    landing_page: "",
    first_visit_at: null,
  };
}

/**
 * 게스트(비회원) 게임 체험 기록 — 가입 전 게임 여부/첫 게임 유형 저장용.
 */
export function recordGuestGamePlay(gameType) {
  try {
    const prev = safeGet(localStorage, GUEST_GAME_STORAGE) || {};
    safeSet(localStorage, GUEST_GAME_STORAGE, {
      played: true,
      first_game_type: prev.first_game_type || (gameType ? String(gameType).slice(0, 60) : ""),
    });
  } catch {
    // 무시
  }
}

/**
 * 가입 전 게임 체험 정보. signupAttribution 자체 기록 + 기존 게스트 체험 횟수를 함께 확인한다.
 */
export function getGuestGamePlayInfo() {
  let trialCount = 0;
  try {
    trialCount = getGuestTrialState().completedPlayCount || 0;
  } catch {
    trialCount = 0;
  }
  const info = safeGet(localStorage, GUEST_GAME_STORAGE) || {};
  return {
    played: !!(info.played || trialCount > 0),
    first_game_type: info.first_game_type || "",
  };
}

export function getSyncedUserId() {
  try {
    return localStorage.getItem(SYNC_FLAG) || "";
  } catch {
    return "";
  }
}

export function markSyncedUserId(userId) {
  try {
    localStorage.setItem(SYNC_FLAG, String(userId));
  } catch {
    // 무시
  }
}