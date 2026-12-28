/**
 * 말문클릭 회원 접근 정책 공통 헬퍼 (클라이언트 전용).
 * 서버 권위 판정은 checkGameAccess Backend Function에서 별도 수행한다.
 * 클라이언트 값(profile_completed 등)을 신뢰하지 않고 실제 UserProfile 필드로 판정한다.
 */

export const MEMBERSHIP_TYPES = {
  GUEST: "GUEST",
  FREE: "FREE",
  PREMIUM: "PREMIUM",
  FREE_EDUCATION: "FREE_EDUCATION",
  ADMIN: "ADMIN",
};

/**
 * 비회원 체험 허용 연습게임 (gameStartConfig 실제 key 기준).
 * 게임 종류별 5판이 아니라 이 목록 내 게임을 합쳐 총 5판까지 체험.
 * - typing: 타이핑
 * - sentence_order: 문장 나열
 * - fill_blank: 빈칸 채우기
 * - tikitaka: 이미지 클릭(선택형)
 * - listening: 듣기
 * - image_word_typing: 이미지 단어 찾기
 *   (홈 카드가 이 게임을 비회원에게 바로 열어 주는데 시작 화면만 "회원 전용"으로
 *    안내되던 불일치를 없애기 위해 무료 체험 대상에 포함한다 — 2026-12-14)
 */
export const GUEST_ALLOWED_GAMES = [
  "typing",
  "sentence_order",
  "fill_blank",
  "tikitaka",
  "listening",
  "image_word_typing",
  "topik_exam",
  "word_defense",
];

/**
 * 무료회원 마이페이지에서 잠금 상태로 보여줄 프리미엄 영역.
 * 이미 무료로 제공되는 기능을 임의로 유료화하지 않는다.
 */
export const PREMIUM_FEATURES = [
  { key: "full_stats", name: "전체 학습 분석", benefit: "게임별 정확도와 성장 추이를 자세히 확인할 수 있습니다." },
  { key: "full_history", name: "전체 학습기록", benefit: "모든 학습 세션 기록을 제한 없이 확인할 수 있습니다." },
  { key: "advanced_error_note", name: "고급 오답노트", benefit: "오답 패턴과 약점을 심층 분석해 줍니다." },
  { key: "detailed_report", name: "상세 성적 분석", benefit: "PDF 상세 성적표와 구간별 분석을 제공합니다." },
  { key: "certificate", name: "수료증 발급", benefit: "과정 수료 증명서를 발급받을 수 있습니다." },
  { key: "premium_card", name: "프리미엄 학생증 혜택", benefit: "프리미엄 회원 전용 학생증 혜택을 이용할 수 있습니다." },
];

export const FIELD_LABELS = {
  profile_image: "프로필 사진",
  official_name: "공식 이름",
  country: "국가",
  native_language: "모국어",
  ui_language: "화면 언어",
};

/**
 * 필수 프로필 완성 판정 (단일 원천: UserProfile).
 * 필수: profile_image_url, 공식 이름(english_name 우선, 없으면 nickname), country_code
 * 선택 정보는 게임 접근 조건으로 사용하지 않는다.
 * @returns {{ complete: boolean, missing_fields: string[] }}
 */
export function isProfileComplete(profile) {
  if (!profile || typeof profile !== "object") {
    return { complete: false, missing_fields: ["profile_image", "official_name", "country"] };
  }
  const missing = [];
  if (!profile.profile_image_url || !String(profile.profile_image_url).trim()) {
    missing.push("profile_image");
  }
  const officialName = profile.english_name || profile.nickname;
  if (!officialName || !String(officialName).trim()) {
    missing.push("official_name");
  }
  if (!profile.country_code || !String(profile.country_code).trim()) {
    missing.push("country");
  }
  // native_language·ui_language는 게임 시작 선택 항목(저장·동기화는 유지).
  return { complete: missing.length === 0, missing_fields: missing };
}

/**
 * 회원 접근 유형 판정 (클라이언트 표시용; 서버는 checkGameAccess에서 독립 판정).
 */
export function getMembershipType({ user, accountStatus, isAuthenticated }) {
  if (!isAuthenticated) return MEMBERSHIP_TYPES.GUEST;
  if (user?.role === "admin") return MEMBERSHIP_TYPES.ADMIN;
  if (accountStatus?.free_education_student) return MEMBERSHIP_TYPES.FREE_EDUCATION;
  if (accountStatus?.premium_status === "premium") return MEMBERSHIP_TYPES.PREMIUM;
  return MEMBERSHIP_TYPES.FREE;
}

export function isGuestAllowedGame(gameCode) {
  return GUEST_ALLOWED_GAMES.includes(String(gameCode || "").toLowerCase());
}

/**
 * 프리미엄 기능 잠금 여부.
 * - ADMIN / PREMIUM: 잠금 없음
 * - FREE_EDUCATION: 학생증(premium_card)은 기존 예외로 잠금 해제, 그 외 프리미엄 기능은 기존 정책 유지(잠금)
 * - FREE / GUEST: 잠금
 */
export function isPremiumFeatureLocked(membership, featureKey) {
  if (membership === MEMBERSHIP_TYPES.ADMIN || membership === MEMBERSHIP_TYPES.PREMIUM) return false;
  if (membership === MEMBERSHIP_TYPES.FREE_EDUCATION) {
    return featureKey !== "premium_card";
  }
  return true;
}

export const MEMBERSHIP_LABELS = {
  GUEST: "비회원",
  FREE: "무료회원",
  PREMIUM: "프리미엄 회원",
  FREE_EDUCATION: "무료교육 승인 학생",
  ADMIN: "관리자",
};