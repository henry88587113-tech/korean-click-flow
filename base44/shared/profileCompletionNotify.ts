/**
 * 학생 프로필 최초 완료 시 관리자 자동 알림 — 순수 로직(shared 단일 원본).
 * Backend Function(saveUserProfile)과 테스트가 동일한 판정 로직을 사용한다.
 * SDK/React에 의존하지 않는다.
 */

export const PROFILE_COMPLETED_SOURCE_TYPE = "user_profile_completed";
export const PROFILE_COMPLETED_LINK_URL = "/admin?section=members";
export const PROFILE_COMPLETED_TITLE = "새로운 학생 정보가 등록되었습니다.";

// 프로필 완성 필수 기준 — checkGameAccess 게임 접근 판정과 동일 단일 원천.
// 필수: profile_image_url, 공식 이름(english_name 우선, 없으면 nickname), country_code.
// native_language·ui_language는 게임 시작 선택 항목으로 완성 조건에서 제외.
const REQUIRED_PROFILE_FIELDS = ["profile_image_url", "country_code"] as const;

/**
 * 서버 권위 프로필 완성 판정.
 * checkGameAccess와 동일 기준: 사진·공식이름(english_name||nickname)·국가 모두 비어있지 않으면 완료.
 */
export function isProfileCompleteServer(data: any): boolean {
  if (!data || typeof data !== "object") return false;
  for (const f of REQUIRED_PROFILE_FIELDS) {
    const v = data[f];
    if (typeof v !== "string" || v.trim().length === 0) return false;
  }
  const officialName = String(data.english_name || data.nickname || "").trim();
  if (!officialName) return false;
  return true;
}

/**
 * 학생 표시 이름 해석.
 * english_name 우선 → nickname → 이메일 로컬파트 → "신규 학생".
 */
export function resolveStudentName(data: any, email?: string | null): string {
  const en = String(data?.english_name || "").trim();
  if (en) return en;
  const nick = String(data?.nickname || "").trim();
  if (nick) return nick;
  if (email) {
    const local = String(email).split("@")[0];
    if (local) return local;
  }
  return "신규 학생";
}

function mergeProfile(before: any, after: any): any {
  if (!before) return after || {};
  return { ...before, ...after };
}

/**
 * 관리자 알림 생성 여부 판정.
 * - 관리자 계정은 제외
 * - 이전 상태 미완료 && 저장 후 상태 완료 일 때만 true
 */
export function shouldNotifyProfileCompletion(
  before: any,
  afterData: any,
  userRole?: string | null
): boolean {
  if (userRole === "admin") return false;
  const beforeComplete = isProfileCompleteServer(before);
  const afterComplete = isProfileCompleteServer(mergeProfile(before, afterData));
  return !beforeComplete && afterComplete;
}

/**
 * 관리자 자동 알림 레코드 생성.
 * - 일반 학생에게는 노출되지 않도록 target_type=individual + 빈 target_user_ids
 * - 관리자는 알림 발송 관리 목록에서 조회
 */
export function buildProfileCompletedNotification({
  user,
  data,
}: {
  user: { id: string; email?: string | null };
  data: any;
}): Record<string, any> {
  const name = resolveStudentName(data, user?.email);
  return {
    type: "event",
    title: PROFILE_COMPLETED_TITLE,
    message: `${name} 학생이 기본정보 입력을 완료했습니다.`,
    target_type: "individual",
    target_user_ids: [],
    status: "sent",
    send_method: "immediate",
    source_type: PROFILE_COMPLETED_SOURCE_TYPE,
    source_id: user.id,
    link_url: PROFILE_COMPLETED_LINK_URL,
    created_by_user_id: user.id,
  };
}