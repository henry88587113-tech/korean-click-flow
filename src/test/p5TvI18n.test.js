/**
 * 말문클릭 TV i18n 검증.
 * - 10개 언어 p5.tv / p5.navGroups.tv 키 구조 동일성 (ko 기준 missing 0)
 * - 빈 값 없음
 */
import { describe, expect, it } from "vitest";
import locales from "@/i18n/locales";
import { TV_TRANSLATIONS } from "@/i18n/p5-tv-translations";

const LANGS = ["ko", "en", "my", "hi", "vi", "id", "th", "es", "ar", "ja"];

function collectKeys(obj, prefix = "", acc = []) {
  for (const k of Object.keys(obj || {})) {
    const path = prefix ? `${prefix}.${k}` : k;
    const v = obj[k];
    if (v && typeof v === "object" && !Array.isArray(v)) collectKeys(v, path, acc);
    else acc.push(path);
  }
  return acc;
}

describe("말문클릭 TV i18n — 10개 언어 동일 구조", () => {
  it("TV_TRANSLATIONS가 10개 언어를 모두 정의한다", () => {
    expect(Object.keys(TV_TRANSLATIONS).sort()).toEqual([...LANGS].sort());
  });

  it("모든 언어가 ko의 p5.tv 키를 모두 가진다 (missing 0, 빈 값 없음)", () => {
    const koKeys = collectKeys(locales.ko.p5.tv);
    expect(koKeys.length).toBeGreaterThan(0);
    for (const lang of LANGS) {
      const keys = collectKeys(locales[lang]?.p5?.tv);
      const missing = koKeys.filter((k) => !keys.includes(k));
      expect(missing, `${lang} missing: ${missing.join(", ")}`).toEqual([]);
      for (const k of koKeys) {
        const value = k.split(".").reduce((acc, part) => acc?.[part], locales[lang].p5.tv);
        expect(value, `${lang}/${k} 빈 값`).toBeTruthy();
      }
    }
  });

  it("모든 언어에 p5.navGroups.tv 메뉴 키가 있다", () => {
    for (const lang of LANGS) {
      expect(locales[lang].p5.navGroups.tv).toBeTruthy();
    }
  });

  it("카테고리 6개 키가 모든 언어에 존재한다", () => {
    const categoryKeys = ["catStudentReview", "catGame", "catClass", "catTextbook", "catBattleLingo", "catNews"];
    for (const lang of LANGS) {
      for (const key of categoryKeys) {
        expect(locales[lang].p5.tv[key]).toBeTruthy();
      }
    }
  });
});