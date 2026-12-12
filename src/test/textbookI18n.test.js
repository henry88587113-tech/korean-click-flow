/**
 * 10개 언어 locale의 교재 라이브러리 key 누락 검증.
 */
import { describe, it, expect } from "vitest";
import locales from "@/i18n/locales";

const TEXTBOOK_KEYS = [
  "pageTitle",
  "pageDesc",
  "filterLevel",
  "filterType",
  "filterSort",
  "searchPlaceholder",
  "listTitle",
  "subjectKorean",
  "subjectEnglish",
  "subjectMyanmarKorean",
  "subjectOther",
  "levelIntro",
  "levelBeginner",
  "levelElementary",
  "levelIntermediate",
  "levelAdvanced",
  "typeMain",
  "typeAppendix",
  "typeGamebook",
  "typeSpeaking",
  "typeTopik",
  "sortLatest",
  "sortPopular",
  "sortViews",
  "sortName",
  "openTextbook",
  "openTextbookAria",
  "accessPublic",
  "accessMember",
  "accessPremium",
  "loginRequiredDesc",
  "premiumRequiredDesc",
  "premiumInfo",
  "notFound",
  "backToLibrary",
  "viewCount",
  "viewCountAria",
  "empty",
  "emptyDesc",
  "loadFail",
  "readerLoading",
  "internalViewerPending",
];

const EXPECTED_LOCALES = ["ko", "en", "my", "hi", "vi", "id", "th", "es", "ar", "ja"];

describe("textbook i18n completeness", () => {
  it("10개 언어 모두 nav.textbooks key가 존재한다", () => {
    for (const code of EXPECTED_LOCALES) {
      const dict = locales[code];
      expect(dict, `locale missing: ${code}`).toBeDefined();
      expect(typeof dict.nav.textbooks).toBe("string");
      expect(dict.nav.textbooks.length).toBeGreaterThan(0);
    }
  });

  it("10개 언어 모두 p2.textbooks.* key 누락 0 / 빈 값 0", () => {
    for (const code of EXPECTED_LOCALES) {
      const block = locales[code]?.p2?.textbooks;
      expect(block, `p2.textbooks missing in ${code}`).toBeDefined();
      for (const key of TEXTBOOK_KEYS) {
        const value = block[key];
        expect(typeof value, `${code}.p2.textbooks.${key} missing`).toBe("string");
        expect(value.length, `${code}.p2.textbooks.${key} empty`).toBeGreaterThan(0);
      }
    }
  });
});