import { SUPPORTED_LANGUAGES, DEFAULT_LANGUAGE } from "./languages";
import locales from "./locales";

// 번역 누락 감사 — 개발 환경에서만 사용. 운영 사용자에게 노출 금지.
function deepGet(obj, key) {
  const parts = key.split(".");
  let cur = obj;
  for (const p of parts) {
    if (cur == null || typeof cur !== "object") return undefined;
    cur = cur[p];
  }
  return cur;
}

function collectKeys(obj, prefix = "", acc = []) {
  if (!obj || typeof obj !== "object") return acc;
  for (const k of Object.keys(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    const v = obj[k];
    if (v && typeof v === "object" && !Array.isArray(v)) {
      collectKeys(v, path, acc);
    } else {
      acc.push(path);
    }
  }
  return acc;
}

export function auditTranslations() {
  const koKeys = collectKeys(locales[DEFAULT_LANGUAGE] || {});
  const report = { totalKeys: koKeys.length, languages: {} };
  for (const lang of SUPPORTED_LANGUAGES) {
    const dict = locales[lang.code] || {};
    const keys = collectKeys(dict);
    const missing = koKeys.filter((k) => !keys.includes(k));
    const empty = keys.filter((k) => {
      const v = deepGet(dict, k);
      return v === "" || v == null;
    });
    report.languages[lang.code] = {
      total: keys.length,
      missing: missing.length,
      missingKeys: missing.slice(0, 30),
      empty: empty.length,
    };
  }
  return report;
}

// 개발 환경에서 콘솔에 요약 출력
export function logAuditSummary() {
  if (!import.meta.env?.DEV) return;
  const report = auditTranslations();
  // eslint-disable-next-line no-console
  console.groupCollapsed(
    `[i18n] 번역 감사 (기준 키 ${report.totalKeys}개)`
  );
  for (const lang of SUPPORTED_LANGUAGES) {
    const r = report.languages[lang.code];
    // eslint-disable-next-line no-console
    console.log(
      `${lang.code}: ${r.total}개 / 누락 ${r.missing} / 빈 값 ${r.empty}`
    );
    if (r.missingKeys.length) {
      // eslint-disable-next-line no-console
      console.warn(`${lang.code} 누락 키(최대 30):`, r.missingKeys);
    }
  }
  // eslint-disable-next-line no-console
  console.groupEnd();
}