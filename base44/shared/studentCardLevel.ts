/**
 * 학생증 표시값 매핑(shared 단일 원본).
 * - 레벨: LevelAssessment 공식 결과(final_level_code) → 6단계 고정 표시.
 * - 국가: UserProfile.country_code → 영문 국가명.
 * - 디자인 버전 상수.
 * 릴레이/LearningSession/랭킹/학습이력 구조와 무관.
 */

export const DESIGN_VERSION = "student_card_design_v1";

const LEVEL_LABEL_MAP: Record<string, string> = {
  beginner_1: "BEGINNER 1",
  beginner_2: "BEGINNER 2",
  intermediate_1: "INTERMEDIATE 1",
  intermediate_2: "INTERMEDIATE 2",
  advanced_1: "ADVANCED 1",
  advanced_2: "ADVANCED 2",
};

/**
 * LevelAssessment.final_level_code(9단계 허용)를 학생증 6단계로 변환.
 * _3 단계는 _2로 상한 캡핑하여 6단계 체계 내로 매핑.
 * pending/알 수 없는 값은 null 반환(발급 차단).
 */
export function resolveCardLevel(finalLevelCode: string | null | undefined): { level_code: string; level_label: string } | null {
  if (!finalLevelCode || finalLevelCode === "pending") return null;
  const m = String(finalLevelCode).match(/^(beginner|intermediate|advanced)_(\d)$/);
  if (!m) return null;
  const group = m[1];
  let sub = parseInt(m[2], 10);
  if (!Number.isFinite(sub) || sub < 1) return null;
  if (sub > 2) sub = 2; // 6단계 고정: _3 → _2 캡핑
  const code = `${group}_${sub}`;
  return { level_code: code, level_label: LEVEL_LABEL_MAP[code] || code.toUpperCase() };
}

const COUNTRY_MAP: Record<string, string> = {
  KR: "KOREA",
  US: "USA",
  CN: "CHINA",
  JP: "JAPAN",
  VN: "VIETNAM",
  MN: "MONGOLIA",
  UZ: "UZBEKISTAN",
  KZ: "KAZAKHSTAN",
  PH: "PHILIPPINES",
  TH: "THAILAND",
  ID: "INDONESIA",
  MY: "MALAYSIA",
  IN: "INDIA",
  RU: "RUSSIA",
  FR: "FRANCE",
  DE: "GERMANY",
  GB: "UK",
  AU: "AUSTRALIA",
  CA: "CANADA",
  BR: "BRAZIL",
  MM: "MYANMAR",
};

export function resolveCountry(countryCode: string | null | undefined): { nationality_code: string; nationality_label: string } {
  const code = String(countryCode || "").toUpperCase().trim();
  if (!code) return { nationality_code: "", nationality_label: "KOREA" };
  return { nationality_code: code, nationality_label: COUNTRY_MAP[code] || code };
}