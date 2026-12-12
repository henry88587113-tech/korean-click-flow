// 말문클릭 공식 지원 언어 목록 — 이 파일에서만 관리한다.
// 각 화면/컴포넌트에서 언어 배열을 중복 작성하지 마세요.
export const SUPPORTED_LANGUAGES = [
  { code: "ko", nativeName: "한국어", locale: "ko-KR", direction: "ltr", fallbackLanguage: "en", enabled: true },
  { code: "en", nativeName: "English", locale: "en-US", direction: "ltr", fallbackLanguage: "ko", enabled: true },
  { code: "my", nativeName: "မြန်မာ", locale: "my-MM", direction: "ltr", fallbackLanguage: "en", enabled: true },
  { code: "hi", nativeName: "हिन्दी", locale: "hi-IN", direction: "ltr", fallbackLanguage: "en", enabled: true },
  { code: "vi", nativeName: "Tiếng Việt", locale: "vi-VN", direction: "ltr", fallbackLanguage: "en", enabled: true },
  { code: "id", nativeName: "Bahasa Indonesia", locale: "id-ID", direction: "ltr", fallbackLanguage: "en", enabled: true },
  { code: "th", nativeName: "ไทย", locale: "th-TH", direction: "ltr", fallbackLanguage: "en", enabled: true },
  { code: "es", nativeName: "Español", locale: "es-ES", direction: "ltr", fallbackLanguage: "en", enabled: true },
  { code: "ar", nativeName: "العربية", locale: "ar-SA", direction: "rtl", fallbackLanguage: "en", enabled: true },
  { code: "ja", nativeName: "日本語", locale: "ja-JP", direction: "ltr", fallbackLanguage: "en", enabled: true },
];

export const DEFAULT_LANGUAGE = "ko";
// 번역 fallback 순서: 현재 언어 → en → ko → 키 문자열
export const FALLBACK_CHAIN = ["en", "ko"];

export function getLanguage(code) {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code && l.enabled) || null;
}

export function isRtl(code) {
  return getLanguage(code)?.direction === "rtl";
}

export function getLocale(code) {
  return getLanguage(code)?.locale || getLanguage(DEFAULT_LANGUAGE)?.locale;
}