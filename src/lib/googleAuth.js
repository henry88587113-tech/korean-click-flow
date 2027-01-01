/**
 * googleAuth.js — 말문클릭 Google 로그인 안전장치 (순수 함수 모음)
 *
 * 왜 필요한가 (2027-01-01 관제탑 runtime_errors):
 *  · 모바일에서 Google 로그인 팝업을 닫으면 auth/popup-closed-by-user 가 반복 신고됐다.
 *  · 두 번 빠르게 누르면 auth/cancelled-popup-request 가 났다.
 *  · 카카오톡·인스타그램 같은 인앱 브라우저에서는 Google 이 OAuth 를 막는다(disallowed_useragent).
 *
 * 이 파일은 브라우저·Firebase 없이도 시험할 수 있는 판별/도우미만 둔다.
 * 실제 signInWithPopup · signInWithRedirect 호출은 src/api/auth.js 가 맡는다.
 */

/** 인앱 브라우저(Google OAuth 가 막히는 곳) — UA 로 판별 */
const IN_APP_PATTERNS = [
  { id: "kakaotalk", re: /KAKAOTALK/i },
  { id: "instagram", re: /Instagram/i },
  { id: "facebook", re: /FBAN|FBAV|FB_IAB|FBIOS|Messenger/i },
  { id: "whatsapp", re: /WhatsApp/i },
  { id: "line", re: /(?:^|[\s;])Line\//i },
];

/** UA 문자열에서 인앱 브라우저 id 를 돌려준다(없으면 ""). */
export function detectInAppBrowser(ua) {
  const s = String(ua ?? (typeof navigator !== "undefined" ? navigator.userAgent : "") ?? "");
  for (const p of IN_APP_PATTERNS) {
    if (p.re.test(s)) return p.id;
  }
  return "";
}

export function isInAppBrowser(ua) {
  return detectInAppBrowser(ua) !== "";
}

/** 사용자가 직접 팝업을 닫았을 때 나는 코드 — 조용한 인라인 안내만 보여 준다(신고 안 함). */
export const GOOGLE_USER_CANCEL_CODES = [
  "auth/popup-closed-by-user",
  "auth/popup_closed_by_user",
  "auth/cancelled-popup-request",
  "auth/redirect-cancelled-by-user",
  "auth/user-cancelled",
];

export function isGoogleUserCancelCode(code) {
  const c = String(code || "").trim().toLowerCase();
  if (!c) return false;
  return GOOGLE_USER_CANCEL_CODES.some((x) => x.toLowerCase() === c);
}

/** 팝업이 막혔을 때 팝업 대신 signInWithRedirect 로 넘어가야 하는 코드 */
export const GOOGLE_POPUP_FALLBACK_CODES = [
  "auth/popup-blocked",
  "auth/operation-not-supported-in-this-environment",
  "auth/operation-not-allowed-in-this-environment",
];

export function isGooglePopupFallbackCode(code) {
  const c = String(code || "").trim().toLowerCase();
  if (!c) return false;
  return GOOGLE_POPUP_FALLBACK_CODES.some((x) => x.toLowerCase() === c);
}

/** 로그인 실패 코드 분류: cancel(조용히 안내) · redirect(리디렉트 폴백) · inapp(주소 복사 안내) · error(일반 실패) */
export function classifyGoogleAuthError(code) {
  if (isGoogleUserCancelCode(code)) return "cancel";
  if (isGooglePopupFallbackCode(code)) return "redirect";
  if (String(code || "").toLowerCase().includes("disallowed_useragent")) return "inapp";
  return "error";
}

/** 같은 출처 안전 경로만 허용 — "/" 로 시작하고 "//"·역슬래시가 없어야 한다. */
export function normalizeReturnPath(returnTo) {
  const s = String(returnTo || "/");
  if (!s.startsWith("/") || s.startsWith("//") || s.includes("\\")) return "/";
  return s;
}

/** 인앱 브라우저에서 '주소 복사' 후 열 곳 — 지금 화면 주소 그대로(로그인 뒤 돌아갈 곳 포함) */
export function currentShareUrl(href) {
  return String(href || (typeof window !== "undefined" ? window.location.href : ""));
}

/** 클립보드에 글자 복사 — Clipboard API 우선, 막히면 textarea + execCommand 폴백 */
export async function copyTextToClipboard(text) {
  const value = String(text || "");
  if (!value) return false;
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    /* 권한 거부·비보안 컨텍스트 → 아래 폴백 */
  }
  try {
    if (typeof document === "undefined" || !document.body) return false;
    const ta = document.createElement("textarea");
    ta.value = value;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-9999px";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    try { ta.setSelectionRange(0, ta.value.length); } catch { /* noop */ }
    const ok = typeof document.execCommand === "function" ? document.execCommand("copy") : false;
    document.body.removeChild(ta);
    return !!ok;
  } catch {
    return false;
  }
}

/** Google 로그인 리디렉트 복귀 때 돌아갈 곳을 임시로 기억하는 키 */
export const GOOGLE_REDIRECT_PENDING_KEY = "malmunclick_google_redirect_v1";
/** 리디렉트 실패·취소 안내를 로그인 화면에 1회 보여 주기 위한 키 */
export const GOOGLE_AUTH_NOTICE_KEY = "malmunclick_google_auth_notice_v1";
export const GOOGLE_AUTH_NOTICE_EVENT = "malmunclick:google-auth-notice";

/** 이동을 시작한 뒤 앱 안으로 돌아오지 못한 리디렉트 표시는 10분이 지나면 버린다. */
export const GOOGLE_REDIRECT_PENDING_TTL_MS = 10 * 60 * 1000;

export function readGoogleRedirectPending(now = Date.now()) {
  try {
    const raw = sessionStorage.getItem(GOOGLE_REDIRECT_PENDING_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object") return null;
    if (now - Number(data.ts || 0) > GOOGLE_REDIRECT_PENDING_TTL_MS) {
      sessionStorage.removeItem(GOOGLE_REDIRECT_PENDING_KEY);
      return null;
    }
    return { returnTo: normalizeReturnPath(data.returnTo), ts: Number(data.ts) || 0 };
  } catch {
    return null;
  }
}

export function saveGoogleRedirectPending(returnTo, now = Date.now()) {
  try {
    sessionStorage.setItem(
      GOOGLE_REDIRECT_PENDING_KEY,
      JSON.stringify({ returnTo: normalizeReturnPath(returnTo), ts: now })
    );
    return true;
  } catch {
    return false;
  }
}

export function clearGoogleRedirectPending() {
  try { sessionStorage.removeItem(GOOGLE_REDIRECT_PENDING_KEY); } catch { /* noop */ }
}

export function writeGoogleAuthNotice(notice) {
  const data = { kind: "error", code: "", ...(notice || {}) };
  try { sessionStorage.setItem(GOOGLE_AUTH_NOTICE_KEY, JSON.stringify(data)); } catch { /* noop */ }
  try {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent(GOOGLE_AUTH_NOTICE_EVENT, { detail: data }));
    }
  } catch { /* noop */ }
  return data;
}

export function takeGoogleAuthNotice() {
  try {
    const raw = sessionStorage.getItem(GOOGLE_AUTH_NOTICE_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(GOOGLE_AUTH_NOTICE_KEY);
    const data = JSON.parse(raw);
    return data && typeof data === "object" ? data : null;
  } catch {
    return null;
  }
}
