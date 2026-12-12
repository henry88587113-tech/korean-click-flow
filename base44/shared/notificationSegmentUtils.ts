/**
 * 회원 자격별 알림 발송 대상 분류(shared 단일 원본).
 * sendNotification(발송)과 previewNotificationSegment(미리보기)가 동일 로직을 사용한다.
 *
 * 회원 자격 원천(추측 필드 생성 금지 — 기존 단일 원천만 사용):
 * - 관리자 여부: User.role === "admin"
 * - 프리미엄 활성: UserAccountStatus.premium_status === "premium"
 *   && (premium_expires_at 미존재 || premium_expires_at > 현재)
 * - 무료교육 승인: UserAccountStatus.free_education_student === true
 * - 구독 만료일: UserAccountStatus.premium_expires_at
 *
 * 비활성·정지·탈퇴 회원 제외: 현재 데이터 모델에 해당 원천 필드가 없으므로
 * 추측 분류를 하지 않고 관리자 제외만 적용한다.
 */

export type NotificationSegment =
  | "premium"
  | "free_education"
  | "free"
  | "premium_or_free_education"
  | "non_premium"
  | "expiring_subscription"
  | "expired_subscription";

export const NOTIFICATION_SEGMENT_VALUES: NotificationSegment[] = [
  "premium",
  "free_education",
  "free",
  "premium_or_free_education",
  "non_premium",
  "expiring_subscription",
  "expired_subscription",
];

export const NOTIFICATION_SEGMENT_LABELS: Record<NotificationSegment, string> = {
  premium: "프리미엄 회원",
  free_education: "무료교육 승인 회원",
  free: "일반 무료회원",
  premium_or_free_education: "프리미엄 또는 무료교육 승인 회원",
  non_premium: "프리미엄이 아닌 회원",
  expiring_subscription: "구독 만료 예정 회원",
  expired_subscription: "구독 만료 회원",
};

export const NOTIFICATION_SEGMENT_DESCRIPTIONS: Record<NotificationSegment, string> = {
  premium: "premium 활성 회원",
  free_education: "free_education_student 승인 회원",
  free: "premium=false, free_edu=false 회원",
  premium_or_free_education: "premium=true OR free_edu=true 회원",
  non_premium: "premium=false 회원(무료교육 승인 회원 포함)",
  expiring_subscription: "만료일까지 7일 이하인 활성 프리미엄 회원",
  expired_subscription: "구독 만료일이 현재보다 이전인 회원",
};

export function isNotificationSegment(v: unknown): v is NotificationSegment {
  return typeof v === "string" && (NOTIFICATION_SEGMENT_VALUES as string[]).includes(v);
}

export interface MemberClassification {
  isAdmin: boolean;
  premiumActive: boolean;
  freeEdu: boolean;
  hasExpiry: boolean;
  daysToExpiry: number | null;
  expired: boolean;
}

function toMs(value: unknown): number | null {
  if (!value) return null;
  const ms = new Date(value as string).getTime();
  return Number.isFinite(ms) ? ms : null;
}

/**
 * 단일 회원 분류. statusRecord가 없으면 미가입/자유회원으로 간주.
 */
export function classifyMember(
  user: { id?: string; role?: string },
  statusRecord: any | null,
  nowMs: number
): MemberClassification {
  const isAdmin = String(user?.role || "") === "admin";
  const premiumStatus = statusRecord ? String(statusRecord.premium_status || "") : "";
  const expiryMs = statusRecord && statusRecord.premium_expires_at ? toMs(statusRecord.premium_expires_at) : null;
  const hasExpiry = expiryMs !== null;
  const premiumActive =
    premiumStatus === "premium" && (expiryMs === null || expiryMs > nowMs);
  const freeEdu = Boolean(statusRecord && statusRecord.free_education_student === true);
  let daysToExpiry: number | null = null;
  if (premiumActive && expiryMs !== null) {
    daysToExpiry = Math.ceil((expiryMs - nowMs) / 86400000);
  }
  const expired =
    premiumStatus === "expired" || (hasExpiry && expiryMs !== null && expiryMs <= nowMs && !premiumActive);
  return { isAdmin, premiumActive, freeEdu, hasExpiry, daysToExpiry, expired };
}

/**
 * 세그먼트 조건 일치 여부(관리자 제외는 별도 처리).
 */
export function matchesSegment(c: MemberClassification, segment: NotificationSegment): boolean {
  switch (segment) {
    case "premium":
      return c.premiumActive;
    case "free_education":
      return c.freeEdu;
    case "free":
      return !c.premiumActive && !c.freeEdu;
    case "premium_or_free_education":
      return c.premiumActive || c.freeEdu;
    case "non_premium":
      return !c.premiumActive;
    case "expiring_subscription":
      return c.premiumActive && c.daysToExpiry !== null && c.daysToExpiry >= 0 && c.daysToExpiry <= 7;
    case "expired_subscription":
      return c.expired;
    default:
      return false;
  }
}

export interface SegmentResolveResult {
  recipients: string[];
  excludedAdminCount: number;
  total: number;
  activeCount: number; // 관리자 제외 전체 수
}

/**
 * 세그먼트 → 수신자 ID 목록 해석.
 * - 관리자 계정은 includeAdmins=false일 때 기본 제외.
 * - 중복 ID 제거.
 * - 회원 상태(UserAccountStatus) 원천 기반 분류.
 */
export function resolveSegmentRecipients(
  users: any[],
  statusByOwner: Record<string, any>,
  segment: NotificationSegment,
  includeAdmins: boolean,
  nowMs: number
): SegmentResolveResult {
  let excludedAdminCount = 0;
  let activeCount = 0;
  const seen = new Set<string>();
  const recipients: string[] = [];
  for (const u of users || []) {
    if (!u || !u.id) continue;
    const uid = String(u.id);
    const c = classifyMember(u, statusByOwner[uid] || null, nowMs);
    if (c.isAdmin) {
      if (includeAdmins && matchesSegment(c, segment)) {
        if (!seen.has(uid)) {
          seen.add(uid);
          recipients.push(uid);
        }
      }
      excludedAdminCount++;
      continue;
    }
    activeCount++;
    if (matchesSegment(c, segment)) {
      if (!seen.has(uid)) {
        seen.add(uid);
        recipients.push(uid);
      }
    }
  }
  return { recipients, excludedAdminCount, total: (users || []).length, activeCount };
}