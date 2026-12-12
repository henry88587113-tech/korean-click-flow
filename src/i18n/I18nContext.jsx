import React, {
  createContext,
  useState,
  useContext,
  useCallback,
  useEffect,
  useMemo,
} from "react";
import {
  SUPPORTED_LANGUAGES,
  DEFAULT_LANGUAGE,
  FALLBACK_CHAIN,
  getLanguage,
} from "./languages";
import {
  resolveInitialLanguage,
  applyHtmlDirLang,
  setStoredLanguage,
  isManualSet,
  getStoredLanguage,
} from "./localeUtils";
import { logAuditSummary } from "./audit";
import locales from "./locales";

const I18nContext = createContext(null);

function deepGet(obj, key) {
  const parts = key.split(".");
  let cur = obj;
  for (const p of parts) {
    if (cur == null || typeof cur !== "object") return undefined;
    cur = cur[p];
  }
  return cur;
}

function interpolate(str, vars) {
  if (typeof str !== "string" || !vars) return str;
  return str.replace(/\{(\w+)\}/g, (_, k) =>
    vars[k] !== undefined ? String(vars[k]) : `{${k}}`
  );
}

// 복수형: 값이 {one, other, ...} 객체이고 vars.count가 있으면
// Intl.PluralRules(locale)로 카테고리를 선택.
function pickPlural(val, count, locale) {
  if (val && typeof val === "object" && !Array.isArray(val)) {
    let category;
    try {
      category = new Intl.PluralRules(locale).select(count);
    } catch {
      category = "other";
    }
    return val[category] ?? val.other ?? val.one ?? Object.values(val)[0];
  }
  return val;
}

export function I18nProvider({ children, initialLanguage }) {
  const [lang, setLang] = useState(
    () => initialLanguage || resolveInitialLanguage(null)
  );

  useEffect(() => {
    applyHtmlDirLang(lang);
  }, [lang]);

  // 개발 환경에서 번역 누락 감사 1회 출력
  useEffect(() => {
    logAuditSummary();
  }, []);

  const dict = locales[lang] || {};
  const fallbackDict = locales[FALLBACK_CHAIN[0]] || {};
  const koDict = locales[DEFAULT_LANGUAGE] || {};

  const t = useCallback(
    (key, vars) => {
      let val = deepGet(dict, key);
      let sourceLocale = getLanguage(lang)?.locale || "ko-KR";
      if (val === undefined) {
        val = deepGet(fallbackDict, key);
        sourceLocale = getLanguage(FALLBACK_CHAIN[0])?.locale || "en-US";
      }
      if (val === undefined) {
        val = deepGet(koDict, key);
        sourceLocale = "ko-KR";
      }
      if (val === undefined) {
        if (import.meta.env?.DEV) {
          // eslint-disable-next-line no-console
          console.warn(`[i18n] missing key: ${key}`);
        }
        return key; // 최종 fallback: 키 문자열 자체 (undefined/null 노출 금지)
      }
      if (val && typeof val === "object" && vars && typeof vars.count === "number") {
        val = pickPlural(val, vars.count, sourceLocale);
      }
      return interpolate(val, vars);
    },
    [dict, fallbackDict, koDict, lang]
  );

  const setLanguage = useCallback((code) => {
    if (!getLanguage(code)) return;
    setStoredLanguage(code); // manual 플래그 함께 설정 → 이후 자동 감지/프로필이 덮어쓰지 않음
    setLang(code);
  }, []);

  // 로그인 시 프로필 언어 적용 — 단, 사용자가 직접 선택한(manual) 적이 있으면 유지.
  const applyProfileLanguage = useCallback((code) => {
    if (!code || !getLanguage(code)) return;
    if (isManualSet()) return;
    setLang(code);
  }, []);

  // 다른 탭에서 언어가 바뀌면 동기화
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === "malmoonclick_lang_v1" && e.newValue && getLanguage(e.newValue)) {
        setLang(e.newValue);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const value = useMemo(
    () => ({
      lang,
      t,
      setLanguage,
      applyProfileLanguage,
      supportedLanguages: SUPPORTED_LANGUAGES,
      dir: getLanguage(lang)?.direction === "rtl" ? "rtl" : "ltr",
      isRtl: getLanguage(lang)?.direction === "rtl",
    }),
    [lang, t, setLanguage, applyProfileLanguage]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used within I18nProvider");
  return ctx;
}

// 프로필 언어 동기화 — 로그인 사용자의 UserProfile.ui_language가 있고
// 수동 선택 이력이 없으면 적용. 게스트/수동 선택 시 무시.
export function useI18nProfileSync(profileLanguage) {
  const { applyProfileLanguage } = useI18n();
  useEffect(() => {
    applyProfileLanguage(profileLanguage);
  }, [profileLanguage, applyProfileLanguage]);
}

// 편의용 — 컴포넌트 외부(순수 함수)에서 포맷터만 필요할 때.
export { formatDate, formatDateTime, formatNumber, formatPercent, formatCode } from "./localeUtils";