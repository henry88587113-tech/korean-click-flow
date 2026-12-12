import { describe, it, expect } from "vitest";
import ko from "@/i18n/locales/ko.json";
import en from "@/i18n/locales/en.json";

// 프로필·국가 선택·게임 진입 게이트에서 새로 쓰는 번역 키.
const KEYS = [
  "p2.profile.countrySelectPlaceholder",
  "p2.profile.countrySearchPlaceholder",
  "p2.profile.countryNoResult",
  "p2.profile.incompleteGateTitle",
  "p2.profile.incompleteGateDesc",
  "p2.profile.profileCheckErrorTitle",
  "p2.profile.profileCheckErrorDesc",
  "p2.profile.countryLabel",
  "p2.profile.countryHelper",
  "p2.profile.countryRequired",
  "common.retry",
  "p2.game.backToGames",
];

const deepGet = (dict, key) =>
  key.split(".").reduce((acc, part) => (acc && typeof acc === "object" ? acc[part] : undefined), dict);

describe.each([
  ["ko", ko],
  ["en", en],
])("프로필 번역 키 (%s)", (language, dict) => {
  it.each(KEYS)("%s 는 번역 문자열로 정의되어 있다", (key) => {
    const value = deepGet(dict, key);
    expect(typeof value).toBe("string");
    expect(value.trim().length).toBeGreaterThan(0);
    expect(value).not.toBe(key);
  });
});