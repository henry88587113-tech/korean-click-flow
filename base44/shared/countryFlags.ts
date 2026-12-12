/**
 * 국가 코드/명 → 국기 URL 단일 매핑(shared 단일 원본).
 * - 입력: ISO2(KR, MM, IN), ISO3(KOR, MMR, IND), 영문 국가명(KOREA, MYANMAR, INDIA) 혼합 허용.
 * - 국기 URL: flagcdn.com(안정적인 국가 국기 CDN). KR/알 수 없는 국가는 기본 템플릿 default_flag_url 우선, 없으면 flagcdn KR(태극기) fallback.
 * - 학생증 발급(issueStudentCard)과 클라이언트 렌더러(StudentIdStatusSection 등)가 동일 로직 재사용.
 *   외부 임의 URL을 매 렌더마다 생성하지 않고, 발급 시 flag_url을 StudentCard에 스냅샷 저장한다.
 */
const ISO3_TO_ISO2: Record<string, string> = {
  KOR: "KR", MMR: "MM", IND: "IN", VNM: "VN", PHL: "PH", JPN: "JP", CHN: "CN",
  THA: "TH", IDN: "ID", MNG: "MN", USA: "US", UZB: "UZ", KAZ: "KZ", MYS: "MY",
  RUS: "RU", FRA: "FR", DEU: "DE", GBR: "GB", AUS: "AU", CAN: "CA", BRA: "BR",
};

const NAME_TO_ISO2: Record<string, string> = {
  KOREA: "KR", "SOUTH KOREA": "KR", "KOREA, REPUBLIC OF": "KR", "REPUBLIC OF KOREA": "KR",
  MYANMAR: "MM", BURMA: "MM",
  INDIA: "IN",
  VIETNAM: "VN", "VIET NAM": "VN",
  PHILIPPINES: "PH",
  JAPAN: "JP",
  CHINA: "CN", "PEOPLE'S REPUBLIC OF CHINA": "CN",
  THAILAND: "TH",
  INDONESIA: "ID",
  MONGOLIA: "MN",
  USA: "US", "UNITED STATES": "US", "UNITED STATES OF AMERICA": "US",
  UZBEKISTAN: "UZ", KAZAKHSTAN: "KZ", MALAYSIA: "MY",
  RUSSIA: "RU", FRANCE: "FR", GERMANY: "DE", UK: "GB", "UNITED KINGDOM": "GB",
  AUSTRALIA: "AU", CANADA: "CA", BRAZIL: "BR",
};

export function normalizeCountryToIso2(input: string | null | undefined): string | null {
  if (!input) return null;
  const raw = String(input).trim().toUpperCase();
  if (!raw) return null;
  if (/^[A-Z]{2}$/.test(raw)) return raw;
  if (/^[A-Z]{3}$/.test(raw)) return ISO3_TO_ISO2[raw] || null;
  return NAME_TO_ISO2[raw] || null;
}

function flagcdnUrl(iso2: string): string {
  return `https://flagcdn.com/h240/${iso2.toLowerCase()}.png`;
}

/**
 * 국기 URL 결정(우선순위):
 * 1) 국가 코드/명에 대응하는 국기(flagcdn) — 단 KR은 업로드된 기본 태극기 우선
 * 2) defaultFlagUrl(기본 템플릿 default_flag_url)
 * 3) 최종 fallback: flagcdn KR 태극기
 * KR 이외 국가는 항상 해당 국가 국기를 사용하며, KR/알 수 없는 국가는 기본 태극기를 사용한다.
 */
export function resolveFlagUrl(
  countryInput: string | null | undefined,
  defaultFlagUrl: string | null | undefined
): string {
  const iso2 = normalizeCountryToIso2(countryInput);
  if (iso2 && iso2 !== "KR") return flagcdnUrl(iso2);
  return defaultFlagUrl || flagcdnUrl("KR");
}