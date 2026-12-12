/**
 * 반복 알림 발송 공통 헬퍼(shared 단일 원본).
 *
 * 워크플로우(processRecurringNotifications)와 관리자 수동 처리가 동일한 로직을 사용한다.
 * 기존 즉시/예약 발송(sendNotification, scheduledSendUtils)과 완전히 독립적으로 동작하며
 * 기존 발송 로직을 수정하지 않는다.
 *
 * 설계:
 * - 반복 부모 Notification: status=recurring, send_method=recurring, is_recurring=true.
 *   학습자에게 직접 노출되지 않는 템플릿.
 * - 매 회차 도래 시 자식 발송 알림(status=sent)을 생성해 학습자에게 노출.
 * - NotificationOccurrence에 회차별 기록을 남긴다.
 * - 동일 (parent + occurrence_index) status=sent 기록이 이미 있으면 중복 발송 차단.
 * - 매 회차 수신자를 서버에서 재계산(세그먼트/레벨/전체/개인).
 * - 일시적 실패는 최대 3회 재시도(회차 next_run_at을 5분 뒤로 재예약).
 *
 * 시간 처리: 반복 설정(recurrence_time/weekdays/month_day/start/end)은 Asia/Seoul 기준,
 * DB(next_run_at 등)은 UTC로 저장한다. 서울은 UTC+9 고정(DST 없음).
 */

import {
  isNotificationSegment,
  resolveSegmentRecipients,
  type NotificationSegment,
} from "./notificationSegmentUtils.ts";
import {
  isSafeLinkUrl,
  isSafeImageUrl,
  isSafeYouTubeUrl,
} from "./notificationUtils.ts";

export interface RecurrenceConfig {
  type: "daily" | "weekly" | "monthly";
  weekdays?: number[];
  monthDay?: number;
  time: string; // "HH:mm" (Seoul)
  startDate?: string; // "YYYY-MM-DD" (Seoul)
  endDate?: string; // "YYYY-MM-DD" (Seoul)
  maxCount?: number | null;
  occurrenceCount?: number;
}

// Asia/Seoul 벽시각(년/월/일/시/분/요일)을 ms(UTC epoch)에서 추출
function getSeoulWall(ms: number) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = fmt.formatToParts(new Date(ms));
  const get = (t: string) => {
    const p = parts.find((x: any) => x.type === t);
    return p ? parseInt(p.value, 10) : 0;
  };
  let h = get("hour");
  if (h === 24) h = 0;
  const y = get("year");
  const mo = get("month");
  const d = get("day");
  const wd = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
  return { y, mo, d, h, mi: get("minute"), wd };
}

// 서울 벽시각(년/월/일/시/분)을 UTC epoch ms로 변환. Seoul = UTC+9 → UTC = Seoul - 9h.
function seoulWallToUtcMs(y: number, mo: number, d: number, h: number, mi: number): number {
  return Date.UTC(y, mo - 1, d, h - 9, mi, 0, 0);
}

function parseDate(s: string): { y: number; mo: number; d: number } | null {
  if (!s) return null;
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(s));
  if (!m) return null;
  return { y: parseInt(m[1], 10), mo: parseInt(m[2], 10), d: parseInt(m[3], 10) };
}

/**
 * fromMs 이후(또는 시작일 이후)의 다음 발송 시각(UTC ISO)을 계산.
 * 종료일 경과 / 최대 횟수 도달 시 null 반환(=completed).
 */
export function computeNextRunAt(rec: RecurrenceConfig, fromMs: number): string | null {
  const tm = /^(\d{1,2}):(\d{2})$/.exec(String(rec.time || "09:00"));
  const hs = tm ? parseInt(tm[1], 10) : 9;
  const mis = tm ? parseInt(tm[2], 10) : 0;
  const sd = parseDate(rec.startDate || "");
  const startMs = sd ? seoulWallToUtcMs(sd.y, sd.mo, sd.d, hs, mis) : -Infinity;
  let wall = getSeoulWall(Math.max(fromMs, startMs - 1));
  const maxCount = rec.maxCount ? Number(rec.maxCount) : 0;
  const occ = Number(rec.occurrenceCount || 0);
  if (maxCount && occ >= maxCount) return null;
  for (let i = 0; i < 700; i++) {
    const candMs = seoulWallToUtcMs(wall.y, wall.mo, wall.d, hs, mis);
    if (candMs <= fromMs || candMs < startMs) {
      wall = getSeoulWall(Date.UTC(wall.y, wall.mo - 1, wall.d + 1));
      continue;
    }
    const wd = new Date(Date.UTC(wall.y, wall.mo - 1, wall.d)).getUTCDay();
    const match =
      rec.type === "daily" ||
      (rec.type === "weekly" &&
        Array.isArray(rec.weekdays) &&
        rec.weekdays.some((w) => Number(w) === wd)) ||
      (rec.type === "monthly" && Number(rec.monthDay) === wall.d);
    if (match) {
      const ed = parseDate(rec.endDate || "");
      if (ed) {
        const endMs = seoulWallToUtcMs(ed.y, ed.mo, ed.d, 23, 59);
        if (candMs > endMs) return null;
      }
      return new Date(candMs).toISOString();
    }
    wall = getSeoulWall(Date.UTC(wall.y, wall.mo - 1, wall.d + 1));
  }
  return null;
}

function toRec(parent: any): RecurrenceConfig {
  return {
    type: parent.recurrence_type,
    weekdays: Array.isArray(parent.recurrence_weekdays)
      ? parent.recurrence_weekdays.map((w: any) => Number(w))
      : [],
    monthDay: parent.recurrence_month_day ? Number(parent.recurrence_month_day) : 1,
    time: parent.recurrence_time || "09:00",
    startDate: parent.recurrence_start_date || "",
    endDate: parent.recurrence_end_date || "",
    maxCount: parent.recurrence_max_count ? Number(parent.recurrence_max_count) : null,
    occurrenceCount: Number(parent.occurrence_count) || 0,
  };
}

/**
 * 반복 알림의 매 회차 수신자를 서버에서 재계산.
 * - target_segment: 회원 자격별 세그먼트 재해석(User + UserAccountStatus)
 * - target_type=all: 관리자 제외 전체
 * - target_type=levels: 대상 레벨 회원
 * - target_type=individual: 저장된 ID에서 존재/비관리자 재검증
 */
export async function resolveRecurrenceRecipients(
  base44: any,
  parent: any
): Promise<{ recipients: string[]; recipientCount: number; excludedAdminCount: number }> {
  let users: any[] = [];
  try {
    const listed = await base44.asServiceRole.entities.User.list("-created_date", 1000);
    users = Array.isArray(listed) ? listed : [];
  } catch {
    users = [];
  }
  const nonAdminUsers = users.filter((u: any) => u && u.role !== "admin" && u.id);

  if (parent.target_segment && isNotificationSegment(parent.target_segment)) {
    let statuses: any[] = [];
    try {
      const listed = await base44.asServiceRole.entities.UserAccountStatus.list(
        "-created_date",
        1000
      );
      statuses = Array.isArray(listed) ? listed : [];
    } catch {
      statuses = [];
    }
    const statusByOwner: Record<string, any> = {};
    for (const s of statuses) if (s && s.owner_user_id) statusByOwner[String(s.owner_user_id)] = s;
    let includeAdmins = false;
    try {
      const fj = parent.target_filter_json ? JSON.parse(parent.target_filter_json) : {};
      includeAdmins = !!fj.include_admins;
    } catch {
      includeAdmins = false;
    }
    const resolved = resolveSegmentRecipients(
      users,
      statusByOwner,
      parent.target_segment as NotificationSegment,
      includeAdmins,
      Date.now()
    );
    return {
      recipients: resolved.recipients,
      recipientCount: resolved.recipients.length,
      excludedAdminCount: resolved.excludedAdminCount,
    };
  }

  if (parent.target_type === "all") {
    const adminCount = users.filter((u: any) => u && u.role === "admin").length;
    return {
      recipients: nonAdminUsers.map((u: any) => String(u.id)),
      recipientCount: nonAdminUsers.length,
      excludedAdminCount: adminCount,
    };
  }

  if (parent.target_type === "levels") {
    let statuses: any[] = [];
    try {
      const listed = await base44.asServiceRole.entities.UserAccountStatus.list(
        "-created_date",
        1000
      );
      statuses = Array.isArray(listed) ? listed : [];
    } catch {
      statuses = [];
    }
    const levels = Array.isArray(parent.target_levels) ? parent.target_levels : [];
    const statusByOwner: Record<string, any> = {};
    for (const s of statuses) if (s && s.owner_user_id) statusByOwner[String(s.owner_user_id)] = s;
    const recipients = nonAdminUsers
      .filter((u: any) => {
        const st = statusByOwner[String(u.id)];
        return st && levels.includes(st.current_level);
      })
      .map((u: any) => String(u.id));
    return { recipients, recipientCount: recipients.length, excludedAdminCount: 0 };
  }

  // individual
  const validSet = new Set(nonAdminUsers.map((u: any) => String(u.id)));
  const ids = Array.isArray(parent.target_user_ids) ? parent.target_user_ids : [];
  const recipients = ids
    .map((id: any) => String(id))
    .filter((id: string) => validSet.has(id));
  return { recipients, recipientCount: recipients.length, excludedAdminCount: 0 };
}

async function recordOccurrence(
  base44: any,
  parentId: string,
  index: number,
  scheduledAt: string | null,
  childId: string | null,
  recipientCount: number,
  status: "sent" | "failed" | "skipped",
  errorMessage: string | null,
  attemptCount: number
) {
  try {
    await base44.asServiceRole.entities.NotificationOccurrence.create({
      recurrence_parent_id: parentId,
      child_notification_id: childId || null,
      occurrence_index: index,
      scheduled_occurrence_at: scheduledAt,
      actual_sent_at: status === "pending" ? null : new Date().toISOString(),
      recipient_count: recipientCount,
      status,
      error_message: errorMessage || null,
      attempt_count: attemptCount,
    });
  } catch {
    // 기록 실패는 발송 자체를 롤백하지 않는다(감사 기록용).
  }
}

async function countFailedAttempts(base44: any, parentId: string, index: number): Promise<number> {
  try {
    const list = await base44.asServiceRole.entities.NotificationOccurrence.filter(
      { recurrence_parent_id: parentId, occurrence_index: index, status: "failed" },
      "-created_date",
      10,
      0,
      ["id"]
    );
    return Array.isArray(list) ? list.length : 0;
  } catch {
    return 0;
  }
}

async function advanceParent(
  base44: any,
  parent: any,
  occurrenceIndex: number,
  nowMs: number,
  success: boolean
) {
  const nextRun = computeNextRunAt(
    toRec({ ...parent, occurrence_count: occurrenceIndex }),
    nowMs
  );
  const completed = !nextRun;
  const set: any = {
    occurrence_count: occurrenceIndex,
    last_run_at: new Date(nowMs).toISOString(),
    next_run_at: nextRun || null,
    recurrence_status: completed ? "completed" : "active",
  };
  if (success) set.success_count = (Number(parent.success_count) || 0) + 1;
  else set.failure_count = (Number(parent.failure_count) || 0) + 1;
  try {
    await base44.asServiceRole.entities.Notification.updateMany(
      { id: parent.id, recurrence_status: "active" },
      { $set: set }
    );
  } catch {
    // 부모 갱신 실패 시 다음 틱에서 재시도
  }
}

/**
 * 반복 알림 1건의 현재 회차를 처리(워크플로우/수동 공용).
 * 멱등: 동일 회차 sent 기록이 이미 있으면 중복 발송 차단.
 */
export async function processRecurringNotification(
  base44: any,
  parentId: string
): Promise<{
  ok: boolean;
  sent?: boolean;
  failed?: boolean;
  skipped?: boolean;
  reason?: string;
}> {
  const found = await base44.asServiceRole.entities.Notification.filter(
    { id: parentId },
    "-created_date",
    1,
    0,
    [
      "id",
      "status",
      "send_method",
      "is_recurring",
      "recurrence_type",
      "recurrence_weekdays",
      "recurrence_month_day",
      "recurrence_time",
      "recurrence_start_date",
      "recurrence_end_date",
      "recurrence_max_count",
      "recurrence_status",
      "next_run_at",
      "occurrence_count",
      "success_count",
      "failure_count",
      "target_type",
      "target_levels",
      "target_user_ids",
      "target_segment",
      "target_filter_json",
      "type",
      "title",
      "message",
      "link_url",
      "image_url",
      "youtube_url",
      "starts_at",
      "expires_at",
      "created_by_name",
    ]
  );
  const parent = Array.isArray(found) && found[0] ? found[0] : null;
  if (!parent) return { ok: false, reason: "not_found" };
  if (parent.send_method !== "recurring" || !parent.is_recurring)
    return { ok: false, reason: "not_recurring" };
  if (parent.recurrence_status !== "active") return { ok: false, reason: "not_active" };

  const now = Date.now();
  const nextMs = parent.next_run_at ? new Date(String(parent.next_run_at)).getTime() : NaN;
  if (!Number.isFinite(nextMs) || nextMs > now) return { ok: false, reason: "not_due" };

  const occurrenceIndex = (Number(parent.occurrence_count) || 0) + 1;

  // 중복 차단: 동일 회차 sent 기록 존재
  const dup = await base44.asServiceRole.entities.NotificationOccurrence.filter(
    { recurrence_parent_id: parentId, occurrence_index: occurrenceIndex, status: "sent" },
    "-created_date",
    1,
    0,
    ["id"]
  );
  if (Array.isArray(dup) && dup.length > 0) {
    // 복구: next_run_at 재계산
    const nextRun = computeNextRunAt(toRec({ ...parent, occurrence_count: occurrenceIndex }), now);
    try {
      await base44.asServiceRole.entities.Notification.updateMany(
        { id: parentId, recurrence_status: "active" },
        { $set: { next_run_at: nextRun || null, recurrence_status: nextRun ? "active" : "completed" } }
      );
    } catch {}
    return { ok: true, skipped: true, reason: "already_sent" };
  }

  // 수신자 재계산
  const { recipients, recipientCount } = await resolveRecurrenceRecipients(base44, parent);

  // 자식 발송 알림 생성(학습자 노출)
  let childId: string | null = null;
  try {
    const child: any = {
      type: parent.type || "general",
      title: parent.title || "",
      message: parent.message || "",
      target_type: "individual",
      target_user_ids: recipients,
      status: "sent",
      send_method: "immediate",
      sent_at: new Date().toISOString(),
      is_recurring: false,
      parent_recurring_id: parentId,
      occurrence_index: occurrenceIndex,
      created_by_name: parent.created_by_name || "관리자",
    };
    if (parent.link_url) child.link_url = parent.link_url;
    if (parent.image_url) child.image_url = parent.image_url;
    if (parent.youtube_url) child.youtube_url = parent.youtube_url;
    if (parent.starts_at) child.starts_at = parent.starts_at;
    if (parent.expires_at) child.expires_at = parent.expires_at;
    if (parent.target_segment) {
      child.target_segment = parent.target_segment;
      child.target_filter_json = parent.target_filter_json;
      child.recipient_count = recipientCount;
    }
    const created = await base44.asServiceRole.entities.Notification.create(child);
    childId = created && created.id ? String(created.id) : null;
  } catch (e) {
    const failedSoFar = (await countFailedAttempts(base44, parentId, occurrenceIndex)) + 1;
    await recordOccurrence(
      base44,
      parentId,
      occurrenceIndex,
      parent.next_run_at,
      null,
      0,
      "failed",
      `자식 알림 생성 실패: ${(e as Error)?.message || "unknown"}`,
      failedSoFar
    );
    if (failedSoFar < 3) {
      // 동일 회차 5분 뒤 재시도
      try {
        await base44.asServiceRole.entities.Notification.updateMany(
          { id: parentId, recurrence_status: "active" },
          { $set: { next_run_at: new Date(now + 5 * 60000).toISOString() } }
        );
      } catch {}
    } else {
      await advanceParent(base44, parent, occurrenceIndex, now, false);
    }
    return { ok: true, failed: true, reason: "child_create_failed" };
  }

  if (recipients.length === 0) {
    await recordOccurrence(
      base44,
      parentId,
      occurrenceIndex,
      parent.next_run_at,
      childId,
      0,
      "failed",
      "수신자가 없습니다.",
      1
    );
    await advanceParent(base44, parent, occurrenceIndex, now, false);
    return { ok: true, failed: true, reason: "no_recipients" };
  }

  await recordOccurrence(
    base44,
    parentId,
    occurrenceIndex,
    parent.next_run_at,
    childId,
    recipientCount,
    "sent",
    null,
    1
  );
  await advanceParent(base44, parent, occurrenceIndex, now, true);
  return { ok: true, sent: true };
}

/**
 * 반복 알림 생성/수정 공용 입력 검증(서버 권위).
 * - 제목/내용/대상/반복설정/URL 안전성 검증
 * - segment/levels/individual 대상은 서버에서 수신자 재계산
 * - create·edit 양쪽이 동일 규칙을 사용한다(단일 원본).
 */
export async function validateRecurringPayload(
  base44: any,
  payload: any
): Promise<{ errors: Record<string, string>; data: any }> {
  const errors: Record<string, string> = {};
  const type = String(payload.type || "");
  if (type !== "event" && type !== "general") errors.type = "알림 종류를 선택해 주세요.";
  const title = String(payload.title || "").trim();
  if (!title) errors.title = "제목을 입력해 주세요.";
  else if (title.length > 60) errors.title = "제목은 최대 60자입니다.";
  const message = String(payload.message || "").trim();
  if (!message) errors.message = "내용을 입력해 주세요.";
  else if (message.length > 500) errors.message = "내용은 최대 500자입니다.";

  let targetType = String(payload.target_type ?? payload.targetType ?? "");
  const targetSegment = String(payload.target_segment ?? payload.targetSegment ?? "");
  const includeAdmins = payload.include_admins === true || payload.includeAdmins === true;
  let targetLevels: any[] = Array.isArray(payload.target_levels)
    ? payload.target_levels
    : Array.isArray(payload.targetLevels)
    ? payload.targetLevels
    : [];
  let targetUserIds: any[] = Array.isArray(payload.target_user_ids)
    ? payload.target_user_ids
    : Array.isArray(payload.targetUserIds)
    ? payload.targetUserIds
    : [];

  const recurrenceType = String(payload.recurrence_type ?? "");
  if (recurrenceType !== "daily" && recurrenceType !== "weekly" && recurrenceType !== "monthly")
    errors.recurrenceType = "반복 유형을 선택해 주세요.";
  let weekdays: number[] = Array.isArray(payload.recurrence_weekdays)
    ? payload.recurrence_weekdays.map((w: any) => Number(w))
    : [];
  if (recurrenceType === "weekly") {
    weekdays = weekdays.filter((w) => Number.isInteger(w) && w >= 0 && w <= 6);
    if (weekdays.length === 0) errors.recurrenceWeekdays = "하나 이상의 요일을 선택해 주세요.";
  } else weekdays = [];
  let monthDay = payload.recurrence_month_day ? Number(payload.recurrence_month_day) : 0;
  if (recurrenceType === "monthly") {
    if (!Number.isInteger(monthDay) || monthDay < 1 || monthDay > 31)
      errors.recurrenceMonthDay = "발송 일자(1~31)를 선택해 주세요.";
  } else monthDay = 0;
  const time = String(payload.recurrence_time ?? "09:00");
  if (!/^([01]?\d|2[0-3]):([0-5]\d)$/.test(time))
    errors.recurrenceTime = "발송 시각(HH:mm)을 올바르게 입력해 주세요.";
  const startDate = String(payload.recurrence_start_date ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) errors.recurrenceStartDate = "시작일을 선택해 주세요.";
  const endDate = payload.recurrence_end_date ? String(payload.recurrence_end_date) : "";
  if (endDate && !/^\d{4}-\d{2}-\d{2}$/.test(endDate))
    errors.recurrenceEndDate = "종료일 형식이 올바르지 않습니다.";
  if (endDate && startDate && new Date(endDate) < new Date(startDate))
    errors.recurrenceEndDate = "종료일은 시작일 이후여야 합니다.";
  let maxCount = payload.recurrence_max_count ? Number(payload.recurrence_max_count) : 0;
  if (maxCount && (!Number.isInteger(maxCount) || maxCount < 1))
    errors.recurrenceMaxCount = "최대 발송 횟수는 1 이상이어야 합니다.";

  const linkUrl = String(payload.link_url || "").trim();
  if (linkUrl && !isSafeLinkUrl(linkUrl))
    errors.linkUrl = "내부 경로(/) 또는 https:// 로 시작해야 합니다.";
  const imageUrl = String(payload.image_url || "").trim();
  if (imageUrl && !isSafeImageUrl(imageUrl)) errors.imageUrl = "올바른 이미지 링크를 입력해 주세요.";
  const youtubeUrl = String(payload.youtube_url || "").trim();
  if (youtubeUrl && !isSafeYouTubeUrl(youtubeUrl))
    errors.youtubeUrl = "올바른 유튜브 영상 링크를 입력해 주세요.";

  let segmentMeta: any = null;
  if (targetType === "segment") {
    if (!isNotificationSegment(targetSegment))
      errors.targetSegment = "회원 자격 대상을 선택해 주세요.";
    else {
      let users: any[] = [];
      let statuses: any[] = [];
      try {
        users = (await base44.asServiceRole.entities.User.list("-created_date", 1000)) || [];
      } catch {}
      try {
        statuses =
          (await base44.asServiceRole.entities.UserAccountStatus.list("-created_date", 1000)) ||
          [];
      } catch {}
      const sbo: Record<string, any> = {};
      for (const s of statuses) if (s && s.owner_user_id) sbo[String(s.owner_user_id)] = s;
      const resolved = resolveSegmentRecipients(
        users,
        sbo,
        targetSegment as NotificationSegment,
        includeAdmins,
        Date.now()
      );
      targetUserIds = resolved.recipients;
      segmentMeta = {
        target_segment: targetSegment,
        target_filter_json: JSON.stringify({
          segment: targetSegment,
          include_admins: includeAdmins,
        }),
        recipient_count: resolved.recipients.length,
        excluded_admin_count: resolved.excludedAdminCount,
      };
      if (resolved.recipients.length === 0)
        errors.targetSegment = "해당 조건의 수신자가 없습니다.";
    }
  } else if (targetType === "levels") {
    const allowed = (targetLevels || []).filter((l: any) =>
      ["beginner", "intermediate", "advanced"].includes(String(l))
    );
    if (allowed.length === 0) errors.targetLevels = "하나 이상의 레벨을 선택해 주세요.";
    targetLevels = Array.from(new Set(allowed.map((l: any) => String(l))));
  } else if (targetType === "individual") {
    const ids = (targetUserIds || []).map((id: any) => String(id)).filter(Boolean);
    if (ids.length === 0) errors.targetUserIds = "알림을 받을 학습자를 선택해 주세요.";
    let users: any[] = [];
    try {
      users = (await base44.asServiceRole.entities.User.list("-created_date", 500)) || [];
    } catch {}
    const validSet = new Set(
      users.filter((u: any) => u && u.role !== "admin" && u.id).map((u: any) => String(u.id))
    );
    targetUserIds = ids.filter((id: string) => validSet.has(id));
    if (targetUserIds.length === 0)
      errors.targetUserIds = "선택한 학습자 정보를 확인할 수 없습니다.";
  } else if (targetType === "all") {
    // 전체 학습자(관리자 제외) — 회차마다 서버 재계산
  } else {
    errors.targetType = "발송 대상을 선택해 주세요.";
  }

  return {
    errors,
    data: {
      type,
      title,
      message,
      targetType,
      targetLevels,
      targetUserIds,
      targetSegment,
      includeAdmins,
      recurrenceType,
      weekdays,
      monthDay,
      time,
      startDate,
      endDate,
      maxCount: maxCount || 0,
      linkUrl,
      imageUrl,
      youtubeUrl,
      startsAt: payload.starts_at || payload.startsAt || null,
      expiresAt: payload.expires_at || payload.expiresAt || null,
      segmentMeta,
    },
  };
}