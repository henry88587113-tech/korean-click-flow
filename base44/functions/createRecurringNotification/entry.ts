import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import {
  computeNextRunAt,
  validateRecurringPayload,
} from "../../shared/recurringSendUtils.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

/**
 * 반복 알림 생성(관리자 전용).
 * - 서버에서 user.role === "admin" 검증.
 * - validateRecurringPayload로 입력 검증(제목/내용/대상/반복설정/URL).
 * - segment/levels/individual 대상은 서버에서 수신자 재계산.
 * - 부모 Notification: status=recurring, send_method=recurring, is_recurring=true,
 *   recurrence_status=active, next_run_at=첫 회차(UTC).
 * - 기존 즉시/예약 발송(sendNotification)과 완전히 독립.
 */
export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

    const base44 = createClientFromRequest(req);

    let user: any;
    try {
      user = await base44.auth.me();
    } catch {
      return json({ ok: false, error: "unauthenticated" }, 401);
    }
    if (!user || !user.id) return json({ ok: false, error: "unauthenticated" }, 401);
    if (user.role !== "admin") return json({ ok: false, error: "forbidden" }, 403);

    let payload: any = {};
    try {
      payload = await req.json();
    } catch {
      payload = {};
    }

    const { errors, data } = await validateRecurringPayload(base44, payload);
    if (Object.keys(errors).length > 0)
      return json({ ok: false, error: "validation_error", errors }, 400);

    const nextRun = computeNextRunAt(
      {
        type: data.recurrenceType,
        weekdays: data.weekdays,
        monthDay: data.monthDay,
        time: data.time,
        startDate: data.startDate,
        endDate: data.endDate,
        maxCount: data.maxCount || null,
        occurrenceCount: 0,
      },
      Date.now()
    );
    if (!nextRun)
      return json(
        {
          ok: false,
          error: "validation_error",
          errors: { recurrence: "설정한 조건으로 발송 가능한 회차가 없습니다." },
        },
        400
      );

    const record: any = {
      type: data.type,
      title: data.title,
      message: data.message,
      target_type: data.targetType === "segment" ? "individual" : data.targetType,
      target_levels: data.targetType === "levels" ? data.targetLevels : [],
      target_user_ids: data.targetType === "all" ? [] : data.targetUserIds || [],
      status: "recurring",
      send_method: "recurring",
      is_recurring: true,
      recurrence_type: data.recurrenceType,
      recurrence_weekdays: data.weekdays,
      recurrence_month_day: data.monthDay || 0,
      recurrence_time: data.time,
      recurrence_start_date: data.startDate,
      recurrence_end_date: data.endDate || "",
      recurrence_max_count: data.maxCount || 0,
      recurrence_status: "active",
      occurrence_count: 0,
      success_count: 0,
      failure_count: 0,
      next_run_at: nextRun,
      created_by_name: user.full_name || user.email || "관리자",
      created_by_user_id: String(user.id),
      error_message: null,
    };
    if (data.linkUrl) record.link_url = data.linkUrl;
    if (data.imageUrl) record.image_url = data.imageUrl;
    if (data.youtubeUrl) record.youtube_url = data.youtubeUrl;
    if (data.startsAt) {
      const ms = new Date(String(data.startsAt)).getTime();
      if (Number.isFinite(ms)) record.starts_at = new Date(ms).toISOString();
    }
    if (data.expiresAt) {
      const ms = new Date(String(data.expiresAt)).getTime();
      if (Number.isFinite(ms)) record.expires_at = new Date(ms).toISOString();
    }
    if (data.segmentMeta) {
      record.target_segment = data.segmentMeta.target_segment;
      record.target_filter_json = data.segmentMeta.target_filter_json;
      record.recipient_count = data.segmentMeta.recipient_count;
      record.excluded_admin_count = data.segmentMeta.excluded_admin_count;
    }

    const saved = await base44.asServiceRole.entities.Notification.create(record);

    return json({
      ok: true,
      notification: {
        id: saved && saved.id ? saved.id : null,
        status: "recurring",
        send_method: "recurring",
        is_recurring: true,
        recurrence_status: "active",
        next_run_at: nextRun,
        occurrence_count: 0,
      },
    });
  } catch (error) {
    return json(
      {
        ok: false,
        error: "internal_error",
        message: error instanceof Error ? error.message : "unknown",
      },
      500
    );
  }
}