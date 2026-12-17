// 말문클릭 공식 지원 언어 목록 — 이 파일에서만 관리한다.
// 각 화면/컴포넌트에서 언어 배열을 중복 작성하지 마세요.
// englishName: 로마자 이름. 기기·브라우저에 해당 문자 글꼴이 없어도
// 목록 항목이 비어 보이지 않도록 고유 이름 옆에 함께 표시한다.
export const SUPPORTED_LANGUAGES = [
  { code: "ko", nativeName: "한국어", englishName: "Korean", locale: "ko-KR", direction: "ltr", fallbackLanguage: "en", enabled: true },
  { code: "en", nativeName: "English", englishName: "English", locale: "en-US", direction: "ltr", fallbackLanguage: "ko", enabled: true },
  { code: "my", nativeName: "မြန်မာ", englishName: "Burmese", locale: "my-MM", direction: "ltr", fallbackLanguage: "en", enabled: true },
  { code: "hi", nativeName: "हिन्दी", englishName: "Hindi", locale: "hi-IN", direction: "ltr", fallbackLanguage: "en", enabled: true },
  { code: "vi", nativeName: "Tiếng Việt", englishName: "Vietnamese", locale: "vi-VN", direction: "ltr", fallbackLanguage: "en", enabled: true },
  { code: "id", nativeName: "Bahasa Indonesia", englishName: "Indonesian", locale: "id-ID", direction: "ltr", fallbackLanguage: "en", enabled: true },
  { code: "th", nativeName: "ไทย", englishName: "Thai", locale: "th-TH", direction: "ltr", fallbackLanguage: "en", enabled: true },
  { code: "es", nativeName: "Español", englishName: "Spanish", locale: "es-ES", direction: "ltr", fallbackLanguage: "en", enabled: true },
  { code: "ar", nativeName: "العربية", englishName: "Arabic", locale: "ar-SA", direction: "rtl", fallbackLanguage: "en", enabled: true },
  { code: "ja", nativeName: "日本語", englishName: "Japanese", locale: "ja-JP", direction: "ltr", fallbackLanguage: "en", enabled: true },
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