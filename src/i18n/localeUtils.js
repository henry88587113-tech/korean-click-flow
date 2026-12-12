import { DEFAULT_LANGUAGE, getLanguage } from "./languages";

const STORAGE_KEY = "malmoonclick_lang_v1";
const MANUAL_KEY = "malmoonclick_lang_manual_v1";

const LANG_PREFIX_MAP = [
  ["ko", "ko"],
  ["en", "en"],
  ["my", "my"],
  ["hi", "hi"],
  ["vi", "vi"],
  ["id", "id"],
  ["th", "th"],
  ["es", "es"],
  ["ar", "ar"],
  ["ja", "ja"],
];

// 브라우저 언어 → 지원 언어 코드 매핑. 미지원 언어는 null.
export function mapBrowserLanguage(tag) {
  if (!tag) return null;
  const lower = String(tag).toLowerCase();
  for (const [prefix, code] of LANG_PREFIX_MAP) {
    if (lower.startsWith(prefix)) return code;
  }
  return null;
}

// 저장된 언어가 없는 첫 방문에서만 브라우저 언어 자동 감지.
export function detectBrowserLanguage() {
  try {
    const tags = navigator.languages || [navigator.language];
    for (const t of tags) {
      const mapped = mapBrowserLanguage(t);
      if (mapped) return mapped;
    }
  } catch {}
  return DEFAULT_LANGUAGE;
}

export function getStoredLanguage() {
  try {
    return localStorage.getItem(STORAGE_KEY) || null;
  } catch {
    return null;
  }
}

// 사용자가 직접 선택한 언어는 manual 플래그를 붙여
// 이후 브라우저 자동 감지 / 프로필 언어가 덮어쓰지 못하게 한다.
export function setStoredLanguage(code) {
  try {
    localStorage.setItem(STORAGE_KEY, code);
    localStorage.setItem(MANUAL_KEY, "1");
  } catch {}
}

export function isManualSet() {
  try {
    return localStorage.getItem(MANUAL_KEY) === "1";
  } catch {
    return false;
  }
}

export function clearManualFlag() {
  try {
    localStorage.removeItem(MANUAL_KEY);
  } catch {}
}

// 초기 언어 결정 우선순위:
// 1) 사용자 직접 선택(manual) → localStorage
// 2) 로그인 사용자 프로필 언어(UserProfile.ui_language)
// 3) localStorage(비수동)
// 4) 브라우저 언어 감지
// 5) 한국어 기본값
export function resolveInitialLanguage(profileLanguage) {
  if (isManualSet()) {
    const stored = getStoredLanguage();
    if (stored && getLanguage(stored)) return stored;
  }
  if (profileLanguage && getLanguage(profileLanguage)) return profileLanguage;
  const stored = getStoredLanguage();
  if (stored && getLanguage(stored)) return stored;
  return detectBrowserLanguage();
}

// html lang/dir 적용. 아랍어 → dir=rtl, 그 외 → dir=ltr.
export function applyHtmlDirLang(code) {
  if (typeof document === "undefined") return;
  const lang = getLanguage(code);
  document.documentElement.lang = code;
  document.documentElement.dir = lang?.direction === "rtl" ? "rtl" : "ltr";
}

// 날짜 포맷 — 각 언어 locale에 맞게.
// 예: ko → 2026년 8월 5일 / en → August 5, 2026 / es → 5 de agosto de 2026
export function formatDate(date, code, options) {
  const locale = getLanguage(code)?.locale || "ko-KR";
  try {
    return new Intl.DateTimeFormat(
      locale,
      options || { year: "numeric", month: "long", day: "numeric" }
    ).format(new Date(date));
  } catch {
    return String(date);
  }
}

export function formatDateTime(date, code) {
  return formatDate(date, code, {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// 숫자 포맷
export function formatNumber(n, code, options) {
  const locale = getLanguage(code)?.locale || "ko-KR";
  try {
    return new Intl.NumberFormat(locale, options).format(n);
  } catch {
    return String(n);
  }
}

// 퍼센트 포맷 (0~1 또는 0~100 모두 허용)
export function formatPercent(value, code) {
  const v = Number(value);
  if (Number.isNaN(v)) return String(value);
  const pct = v > 1 ? v / 100 : v;
  return formatNumber(pct, code, { style: "percent", maximumFractionDigits: 1 });
}

// 등록번호·학생번호·검증코드·이메일·URL은 locale 숫자 변환 없이 원래 문자 형식 유지.
export function formatCode(value) {
  return String(value ?? "");
}