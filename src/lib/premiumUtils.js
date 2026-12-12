/**
 * Premium 상태 판정 공통 유틸리티 (클라이언트 전용).
 * - UserAccountStatus.premium_status + premium_expires_at 기반 판정
 * - 관리자 수동 부여와 향후 payment 부여가 동일한 판정 구조를 사용
 * - 서버 권위 판정은 checkGameAccess / grantPremiumAdmin에서 별도 수행
 */

/**
 * Premium 활성 여부 판정.
 * 조건: premium_status === "premium" AND (premium_expires_at가 없거나 현재보다 미래)
 * @param {object|null} accountStatus - UserAccountStatus 레코드
 * @returns {boolean}
 */
export function isPremiumActive(accountStatus) {
  if (!accountStatus) return false;
  if (accountStatus.premium_status !== "premium") return false;
  const expiresAt = accountStatus.premium_expires_at;
  if (!expiresAt) return true; // 만료 시각이 없으면 무제한
  const expiresMs = new Date(expiresAt).getTime();
  if (isNaN(expiresMs)) return true; // 파싱 불가 시 안전하게 활성으로 간주
  return expiresMs > Date.now();
}

/**
 * Premium 잔여 일수 (만료 시각 기준).
 * @param {object|null} accountStatus
 * @returns {number} 잔여 일수 (음수 = 이미 만료)
 */
export function getPremiumRemainingDays(accountStatus) {
  if (!accountStatus || accountStatus.premium_status !== "premium") return 0;
  const expiresAt = accountStatus.premium_expires_at;
  if (!expiresAt) return Infinity;
  const expiresMs = new Date(expiresAt).getTime();
  if (isNaN(expiresMs)) return Infinity;
  return Math.ceil((expiresMs - Date.now()) / (1000 * 60 * 60 * 24));
}

/**
 * 회원 접근 유형 판정 (Premium 만료 검증 포함).
 * 기존 getMembershipType와 동일한 시그니처이지만 premium_status === "premium"일 때
 * premium_expires_at 만료 여부까지 검증한다.
 * @param {{user?:object, accountStatus?:object, isAuthenticated?:boolean}} params
 * @returns {string} MEMBERSHIP_TYPES 값
 */
export function getMembershipTypeWithExpiry({ user, accountStatus, isAuthenticated }) {
  if (!isAuthenticated) return "GUEST";
  if (user?.role === "admin") return "ADMIN";
  if (accountStatus?.free_education_student) return "FREE_EDUCATION";
  if (isPremiumActive(accountStatus)) return "PREMIUM";
  return "FREE";
}