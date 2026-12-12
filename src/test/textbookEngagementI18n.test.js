/**
 * 10개 언어 locale의 교재 Engagement(좋아요/댓글/관련 교재) key 누락 검증.
 */
import { describe, it, expect } from "vitest";
import locales from "@/i18n/locales";

const ENGAGEMENT_KEYS = [
  "likeTitle",
  "likeCancel",
  "likeLoginRequired",
  "likeFail",
  "commentTitle",
  "commentWritePlaceholder",
  "commentSubmit",
  "commentLoginRequired",
  "commentEmpty",
  "commentLoadMore",
  "commentLoadFail",
  "commentEmptyError",
  "commentTooLong",
  "commentDeleteConfirm",
  "commentEdit",
  "commentSaveFail",
  "commentAuthorFallback",
  "relatedSeries",
  "engagementLoadFail",
];

const EXPECTED_LOCALES = ["ko", "en", "my", "hi", "vi", "id", "th", "es", "ar", "ja"];

describe("textbook engagement i18n completeness", () => {
  for (const locale of EXPECTED_LOCALES) {
    it(`${locale}: engagement key 누락 0건`, () => {
      const textbooks = locales[locale]?.p2?.textbooks;
      const missing = ENGAGEMENT_KEYS.filter(
        (key) => !textbooks || typeof textbooks[key] !== "string" || textbooks[key].trim() === ""
      );
      expect(missing).toEqual([]);
    });
  }
});