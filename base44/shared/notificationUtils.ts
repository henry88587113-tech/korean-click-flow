/**
 * 알림 대상 판별용 순수 함수(shared 단일 원본)
 *
 * 클라이언트와 Backend Function이 동일한 가시성 판별 로직을 사용한다.
 * React/DOM/SDK에 의존하지 않는다.
 *
 * 가시성 조건:
 * - status === "sent"
 * - starts_at이 없거나 현재 시각 이후
 * - expires_at이 없거나 아직 만료되지 않음
 * - target_type === "all" 이거나,
 *   target_type === "levels" 이고 사용자 레벨이 target_levels에 포함,
 *   target_type === "individual" 이고 사용자 ID가 target_user_ids에 포함
 *
 * 레벨이 없는 사용자는 "all" 알림만 수신하고 특정 레벨 알림에서 제외된다.
 */

export type NotificationType = "event" | "general";
export type NotificationTargetType = "all" | "levels" | "individual";
export type NotificationStatus = "draft" | "scheduled" | "sent" | "cancelled" | "failed";

export interface NotificationLike {
  id?: string;
  type?: string;
  target_type?: string;
  target_levels?: string[];
  target_user_ids?: string[];
  starts_at?: string | null;
  expires_at?: string | null;
  status?: string;
}

function toMs(value: unknown): number | null {
  if (!value) return null;
  const ms = new Date(value as string).getTime();
  return Number.isFinite(ms) ? ms : null;
}

export function isActiveNotification(n: NotificationLike, nowMs: number): boolean {
  if (!n || n.status !== "sent") return false;
  const startMs = toMs(n.starts_at);
  if (startMs !== null && startMs > nowMs) return false;
  const expireMs = toMs(n.expires_at);
  if (expireMs !== null && expireMs <= nowMs) return false;
  return true;
}

export function isNotificationForLevel(
  n: NotificationLike,
  userLevel: string | null,
  userId?: string | null
): boolean {
  if (!n) return false;
  if (n.target_type === "all") return true;
  if (n.target_type === "levels") {
    if (!userLevel) return false;
    const levels = Array.isArray(n.target_levels) ? n.target_levels : [];
    return levels.includes(userLevel);
  }
  if (n.target_type === "individual") {
    if (!userId) return false;
    const ids = Array.isArray(n.target_user_ids) ? n.target_user_ids : [];
    return ids.includes(String(userId));
  }
  return false;
}

export function filterVisibleNotifications(
  notifications: NotificationLike[],
  nowMs: number,
  userLevel: string | null,
  userId?: string | null
): NotificationLike[] {
  if (!Array.isArray(notifications)) return [];
  return notifications.filter(
    (n) => isActiveNotification(n, nowMs) && isNotificationForLevel(n, userLevel, userId)
  );
}

/**
 * 알림 발송 입력 검증(shared 단일 원본).
 * 클라이언트와 sendNotification Backend Function이 동일한 검증 규칙을 사용한다.
 *
 * 임시저장(draft)은 제목만 있으면 저장 가능:
 * - type/targetType이 비어 있으면 기본값(event/all)으로 정규화
 * - message/targetLevels/targetUserIds는 비어 있어도 허용
 * 최종 발송(sent)은 기존 필수 검증을 그대로 적용한다.
 */

export const NOTIFICATION_TITLE_MAX = 60;
export const NOTIFICATION_MESSAGE_MAX = 500;
export const NOTIFICATION_LEVEL_VALUES = ["beginner", "intermediate", "advanced"] as const;
export const NOTIFICATION_TYPES = ["event", "general"] as const;
export const NOTIFICATION_TARGET_TYPES = ["all", "levels", "individual"] as const;
export const NOTIFICATION_STATUSES = ["draft", "scheduled", "sent"] as const;

export interface NotificationPayloadInput {
  type?: string;
  title?: string;
  message?: string;
  targetType?: string;
  targetLevels?: string[] | null;
  targetUserIds?: string[] | null;
  linkUrl?: string | null;
  imageUrl?: string | null;
  youtubeUrl?: string | null;
  startsAt?: string | null;
  expiresAt?: string | null;
  status?: string | null;
  sendMethod?: string | null;
  scheduledAt?: string | null;
  id?: string | null;
}

export interface NotificationValidationResult {
  ok: boolean;
  errors: Record<string, string>;
  normalized: {
    type?: string;
    title?: string;
    message?: string;
    targetType?: string;
    targetLevels: string[];
    targetUserIds: string[];
    linkUrl: string;
    imageUrl: string;
    youtubeUrl: string;
    startsAt: string;
    expiresAt: string;
    status: string;
    sendMethod: string;
    scheduledAt: string;
    id?: string;
  };
}

/**
 * 알림 linkUrl 안전성 검사.
 * - 선택 입력(빈 값 허용)
 * - 내부 경로("/" 시작) 허용
 * - https:// 만 외부 허용(http:// 차단)
 * - javascript:/data:/vbscript:/blob: 차단(대소문자 무관, 공백 제거 후 검사)
 */
/**
 * 알림 이미지 URL 안전성 검사.
 * - 선택 입력(빈 값 허용)
 * - http:// 또는 https:// 만 허용
 * - javascript:/data:/file:/vbscript:/blob: 차단(대소문자 무관, 공백 제거 후 검사)
 */
export function isSafeImageUrl(url: string | null | undefined): boolean {
  if (!url) return true;
  const trimmed = String(url).trim();
  if (!trimmed) return true;
  const lower = trimmed.toLowerCase().replace(/\s+/g, "");
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("data:") ||
    lower.startsWith("vbscript:") ||
    lower.startsWith("blob:") ||
    lower.startsWith("file:")
  ) {
    return false;
  }
  if (lower.startsWith("https://") || lower.startsWith("http://")) return true;
  return false;
}

/**
 * 알림 유튜브 영상 URL 안전성 검사.
 * - 선택 입력(빈 값 허용)
 * - youtube.com / m.youtube.com / youtu.be / youtube-nocookie.com 호스트의 http(s) URL 만 허용
 * - javascript:/data:/file:/blob:/vbscript: 및 HTML/iframe 코드 차단
 * - 영상 ID 추출은 렌더링 시 src/lib/youtubeUtils.getYouTubeEmbedUrl 에서 안전하게 수행한다.
 */
export function isSafeYouTubeUrl(url: string | null | undefined): boolean {
  if (!url) return true;
  const trimmed = String(url).trim();
  if (!trimmed) return true;
  if (/<\s*|>/i.test(trimmed)) return false; // HTML/iframe 코드 차단
  const lower = trimmed.toLowerCase().replace(/\s+/g, "");
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("data:") ||
    lower.startsWith("vbscript:") ||
    lower.startsWith("blob:") ||
    lower.startsWith("file:")
  ) {
    return false;
  }
  if (!lower.startsWith("https://") && !lower.startsWith("http://")) return false;
  try {
    const u = new URL(trimmed);
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    return (
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "youtu.be" ||
      host === "youtube-nocookie.com"
    );
  } catch {
    return false;
  }
}

export function isSafeLinkUrl(url: string | null | undefined): boolean {
  if (!url) return true;
  const trimmed = String(url).trim();
  if (!trimmed) return true;
  const lower = trimmed.toLowerCase().replace(/\s+/g, "");
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("data:") ||
    lower.startsWith("vbscript:") ||
    lower.startsWith("blob:")
  ) {
    return false;
  }
  if (trimmed.startsWith("/")) return true;
  if (lower.startsWith("https://")) return true;
  return false;
}

export function validateNotificationPayload(
  input: NotificationPayloadInput
): NotificationValidationResult {
  const errors: Record<string, string> = {};
  const isDraft = input.status === "draft";
  const normalized: NotificationValidationResult["normalized"] = {
    targetLevels: [],
    targetUserIds: [],
    linkUrl: "",
    imageUrl: "",
    youtubeUrl: "",
    startsAt: "",
    expiresAt: "",
    status: "sent",
    sendMethod: "immediate",
    scheduledAt: "",
  };

  // type — draft는 기본값 event
  if (input.type !== "event" && input.type !== "general") {
    if (isDraft) {
      normalized.type = "event";
    } else {
      errors.type = "알림 종류는 이벤트 또는 일반 공지여야 합니다.";
    }
  } else {
    normalized.type = input.type;
  }

  // title — 항상 필수(임시저장 최소 조건)
  const title = String(input.title || "").trim();
  if (!title) {
    errors.title = "제목을 입력해 주세요.";
  } else if (title.length > NOTIFICATION_TITLE_MAX) {
    errors.title = `제목은 최대 ${NOTIFICATION_TITLE_MAX}자입니다.`;
  } else {
    normalized.title = title;
  }

  // message — draft는 빈 값 허용
  const message = String(input.message || "").trim();
  if (!message) {
    if (!isDraft) {
      errors.message = "내용을 입력해 주세요.";
    } else {
      normalized.message = "";
    }
  } else if (message.length > NOTIFICATION_MESSAGE_MAX) {
    errors.message = `내용은 최대 ${NOTIFICATION_MESSAGE_MAX}자입니다.`;
  } else {
    normalized.message = message;
  }

  // targetType — draft는 기본값 all
  if (
    input.targetType !== "all" &&
    input.targetType !== "levels" &&
    input.targetType !== "individual"
  ) {
    if (isDraft) {
      normalized.targetType = "all";
    } else {
      errors.targetType = "발송 대상을 선택해 주세요.";
    }
  } else {
    normalized.targetType = input.targetType;
  }

  // targetLevels
  if (normalized.targetType === "levels") {
    const raw = Array.isArray(input.targetLevels) ? input.targetLevels : [];
    const allowed = raw.filter((l) =>
      (NOTIFICATION_LEVEL_VALUES as readonly string[]).includes(String(l))
    );
    const unique = Array.from(new Set(allowed.map((l) => String(l))));
    unique.sort((a, b) => {
      const ia = (NOTIFICATION_LEVEL_VALUES as readonly string[]).indexOf(a);
      const ib = (NOTIFICATION_LEVEL_VALUES as readonly string[]).indexOf(b);
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    });
    if (unique.length === 0) {
      if (!isDraft) errors.targetLevels = "하나 이상의 레벨을 선택해 주세요.";
    } else {
      normalized.targetLevels = unique;
    }
  } else {
    normalized.targetLevels = [];
  }

  // targetUserIds (개인 발송)
  const rawUserIds = Array.isArray(input.targetUserIds) ? input.targetUserIds : [];
  const cleanUserIds = Array.from(
    new Set(rawUserIds.map((u) => String(u || "").trim()).filter(Boolean))
  );
  if (normalized.targetType === "individual") {
    if (cleanUserIds.length === 0) {
      if (!isDraft) errors.targetUserIds = "알림을 받을 학습자를 선택해 주세요.";
    } else {
      normalized.targetUserIds = cleanUserIds;
    }
  } else {
    normalized.targetUserIds = [];
  }

  // linkUrl
  const linkUrl = String(input.linkUrl || "").trim();
  if (linkUrl) {
    if (!isSafeLinkUrl(linkUrl)) {
      errors.linkUrl =
        "내부 경로(/) 또는 https:// 로 시작해야 하며 javascript: 등은 사용할 수 없습니다.";
    } else {
      normalized.linkUrl = linkUrl;
    }
  } else {
    normalized.linkUrl = "";
  }

  // imageUrl
  const imageUrl = String(input.imageUrl || "").trim();
  if (imageUrl) {
    if (!isSafeImageUrl(imageUrl)) {
      errors.imageUrl = "올바른 이미지 링크를 입력해 주세요.";
    } else {
      normalized.imageUrl = imageUrl;
    }
  } else {
    normalized.imageUrl = "";
  }

  // youtubeUrl
  const youtubeUrl = String(input.youtubeUrl || "").trim();
  if (youtubeUrl) {
    if (!isSafeYouTubeUrl(youtubeUrl)) {
      errors.youtubeUrl = "올바른 유튜브 영상 링크를 입력해 주세요.";
    } else {
      normalized.youtubeUrl = youtubeUrl;
    }
  } else {
    normalized.youtubeUrl = "";
  }

  // startsAt
  let startMs: number | null = null;
  if (input.startsAt) {
    const ms = new Date(String(input.startsAt)).getTime();
    if (!Number.isFinite(ms)) {
      errors.startsAt = "유효한 날짜를 입력해 주세요.";
    } else {
      startMs = ms;
      normalized.startsAt = new Date(ms).toISOString();
    }
  }

  // expiresAt
  if (input.expiresAt) {
    const ms = new Date(String(input.expiresAt)).getTime();
    if (!Number.isFinite(ms)) {
      errors.expiresAt = "유효한 날짜를 입력해 주세요.";
    } else {
      normalized.expiresAt = new Date(ms).toISOString();
      if (startMs !== null && ms <= startMs) {
        errors.expiresAt = "종료 시각은 시작 시각보다 이후여야 합니다.";
      }
    }
  }

  // status — draft / scheduled / sent
  if (input.status === "draft") normalized.status = "draft";
  else if (input.status === "scheduled") normalized.status = "scheduled";
  else normalized.status = "sent";

  // send_method — immediate / scheduled(예약 발송)
  normalized.sendMethod = input.sendMethod === "scheduled" ? "scheduled" : "immediate";
  if (normalized.status === "scheduled" && normalized.sendMethod !== "scheduled") {
    normalized.sendMethod = "scheduled";
  }

  // scheduled_at — 예약 발송 시각. 예약 발송일 때 필수이며 현재보다 최소 1분 이후여야 함.
  if (normalized.status === "scheduled") {
    if (!input.scheduledAt) {
      errors.scheduledAt = "예약 발송 시각을 선택해 주세요.";
    } else {
      const sMs = new Date(String(input.scheduledAt)).getTime();
      if (!Number.isFinite(sMs)) {
        errors.scheduledAt = "유효한 예약 시각을 입력해 주세요.";
      } else if (sMs <= Date.now() + 60000) {
        errors.scheduledAt = "예약 시각은 현재보다 최소 1분 이후여야 합니다.";
      } else {
        normalized.scheduledAt = new Date(sMs).toISOString();
      }
    }
  }

  // id (초안 수정용, 선택)
  if (input.id) {
    const idStr = String(input.id).trim();
    if (idStr) normalized.id = idStr;
  }

  return { ok: Object.keys(errors).length === 0, errors, normalized };
}

// 말문클릭 알림 검증 모듈 — 클라이언트와 sendNotification Backend Function 공용 (단일 원본)

/**
 * 개인 발송 대상 사용자 ID 정제(shared 단일 원본).
 * sendNotification Backend Function이 User 목록과 함께 호출한다.
 *
 * - 빈 값/공백 제거
 * - 중복 ID 제거(순서 유지)
 * - validNonAdminUserIds 집합에 존재하는 ID만 남김(존재 여부 + 관리자 제외)
 *
 * @param targetUserIds 클라이언트가 보낸 대상 ID 배열
 * @param validNonAdminUserIds 서버에서 조회한 "존재하며 관리자가 아닌" 사용자 ID 집합
 * @returns 정제된 대상 ID 배열(빈 배열 가능)
 */
export function filterIndividualTargetUserIds(
  targetUserIds: string[] | null | undefined,
  validNonAdminUserIds: Set<string>
): string[] {
  const out: string[] = [];
  if (!Array.isArray(targetUserIds)) return out;
  const seen = new Set<string>();
  for (const raw of targetUserIds) {
    const id = String(raw || "").trim();
    if (!id) continue;
    if (seen.has(id)) continue;
    if (validNonAdminUserIds.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}