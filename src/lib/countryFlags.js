/**
 * Browser-safe country flag resolver.
 * Keep this client copy free of TypeScript-only syntax so Vite can bundle it.
 * Server functions use base44/shared/countryFlags.ts.
 */
const ISO3_TO_ISO2 = {
  KOR: "KR", MMR: "MM", IND: "IN", VNM: "VN", PHL: "PH", JPN: "JP", CHN: "CN",
  THA: "TH", IDN: "ID", MNG: "MN", USA: "US", UZB: "UZ", KAZ: "KZ", MYS: "MY",
  RUS: "RU", FRA: "FR", DEU: "DE", GBR: "GB", AUS: "AU", CAN: "CA", BRA: "BR",
};

const NAME_TO_ISO2 = {
  KOREA: "KR", "SOUTH KOREA": "KR", "KOREA, REPUBLIC OF": "KR", "REPUBLIC OF KOREA": "KR",
  "대한민국": "KR", "한국": "KR",
  MYANMAR: "MM", BURMA: "MM", "미얀마": "MM",
  INDIA: "IN", "인도": "IN",
  VIETNAM: "VN", "VIET NAM": "VN", "베트남": "VN",
  PHILIPPINES: "PH", "필리핀": "PH",
  JAPAN: "JP", "일본": "JP",
  CHINA: "CN", "PEOPLE'S REPUBLIC OF CHINA": "CN", "중국": "CN",
  THAILAND: "TH", "태국": "TH",
  INDONESIA: "ID", "인도네시아": "ID",
  MONGOLIA: "MN", "몽골": "MN",
  USA: "US", "UNITED STATES": "US", "UNITED STATES OF AMERICA": "US", "미국": "US",
  UZBEKISTAN: "UZ", "우즈베키스탄": "UZ",
  KAZAKHSTAN: "KZ", "카자흐스탄": "KZ",
  MALAYSIA: "MY", "말레이시아": "MY",
  RUSSIA: "RU", "러시아": "RU",
  FRANCE: "FR", "프랑스": "FR",
  GERMANY: "DE", "독일": "DE",
  UK: "GB", "UNITED KINGDOM": "GB", "영국": "GB",
  AUSTRALIA: "AU", "호주": "AU",
  CANADA: "CA", "캐나다": "CA",
  BRAZIL: "BR", "브라질": "BR",
};

export function normalizeCountryToIso2(input) {
  if (!input) return null;
  const raw = String(input).trim().toUpperCase();
  if (!raw) return null;
  if (/^[A-Z]{2}$/.test(raw)) return raw;
  if (/^[A-Z]{3}$/.test(raw)) return ISO3_TO_ISO2[raw] || null;
  return NAME_TO_ISO2[raw] || null;
}

export const COUNTRY_OPTIONS = [
  { code: "KR", ko: "대한민국", en: "South Korea" },
  { code: "MM", ko: "미얀마", en: "Myanmar" },
  { code: "IN", ko: "인도", en: "India" },
  { code: "VN", ko: "베트남", en: "Vietnam" },
  { code: "PH", ko: "필리핀", en: "Philippines" },
  { code: "JP", ko: "일본", en: "Japan" },
  { code: "CN", ko: "중국", en: "China" },
  { code: "TH", ko: "태국", en: "Thailand" },
  { code: "ID", ko: "인도네시아", en: "Indonesia" },
  { code: "MN", ko: "몽골", en: "Mongolia" },
  { code: "US", ko: "미국", en: "United States" },
  { code: "UZ", ko: "우즈베키스탄", en: "Uzbekistan" },
  { code: "KZ", ko: "카자흐스탄", en: "Kazakhstan" },
  { code: "MY", ko: "말레이시아", en: "Malaysia" },
  { code: "RU", ko: "러시아", en: "Russia" },
  { code: "FR", ko: "프랑스", en: "France" },
  { code: "DE", ko: "독일", en: "Germany" },
  { code: "GB", ko: "영국", en: "United Kingdom" },
  { code: "AU", ko: "호주", en: "Australia" },
  { code: "CA", ko: "캐나다", en: "Canada" },
  { code: "BR", ko: "브라질", en: "Brazil" },
];

export function flagcdnUrl(iso2) {
  return `https://flagcdn.com/h240/${String(iso2).toLowerCase()}.png`;
}

export function resolveFlagUrl(countryInput, defaultFlagUrl) {
  const iso2 = normalizeCountryToIso2(countryInput);
  if (iso2 && iso2 !== "KR") return flagcdnUrl(iso2);
  return defaultFlagUrl || flagcdnUrl("KR");
}