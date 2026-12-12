/**
 * 프로필 국가 코드 유틸 (기존 UserProfile.country_code 재사용).
 * - 저장값은 ISO 3166-1 alpha-2 2자리 대문자.
 * - 기존 데이터의 3자리 코드/국가명은 기존 normalizeCountryToIso2로 변환해 보존한다.
 */
import { ISO_COUNTRIES } from "@/lib/isoCountries";
import { normalizeCountryToIso2 } from "@/lib/countryFlags";

export function findIsoCountry(code) {
  if (!code) return null;
  return ISO_COUNTRIES.find((c) => c.code === String(code).toUpperCase()) || null;
}

/** 저장된 값을 목록에 존재하는 ISO2 코드로 변환. 변환 불가면 빈 문자열. */
export function toIsoCountryCode(raw) {
  const normalized = normalizeCountryToIso2(raw);
  return findIsoCountry(normalized) ? normalized : "";
}

export function isValidIsoCountryCode(code) {
  return !!findIsoCountry(code);
}

/** 관리자·표시용 국가명. 알 수 없는 값은 원본을 그대로 반환한다. */
export function countryDisplayName(raw) {
  if (!raw) return "";
  const found = findIsoCountry(raw);
  if (found) return found.ko || found.name;
  return String(raw).toUpperCase();
}