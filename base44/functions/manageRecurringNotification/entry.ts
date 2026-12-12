import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import {
  computeNextRunAt,
  processRecurringNotification,
  validateRecurringPayload,
} from "../../shared/recurringSendUtils.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

/**
 * 반복 알림 관리(관리자 전용).
 * actions: pause / resume / cancel / edit / sendNextNow
 * - 기존 즉시/예약 발송 로직 미사용·미수정.
 * - pause/resume/cancel은 recurrence_status 조건부 전환.
 * - sendNextNow: next_run_at을 과거로 세팅 후 processRecurringNotification 즉시 실행.
 * - edit: validateRecurringPayload 재검증 + next_run_at 재계산.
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
    const action = String(payload.action || "");
    const id = String(payload.id || "").trim();
    if (!id)
      return json(
        { ok: false, error: "validation_error", errors: { id: "알림 ID가 필요합니다." } },
        400
      );

    const found = await base44.asServiceRole.entities.Notification.filter(
      { id },
      "-created_date",
      1,
      0,
      [
        "id",
        "send_method",
        "is_recurring",
        "recurrence_status",
        "occurrence_count",
        "recurrence_type",
        "recurrence_weekdays",
        "recurrence_month_day",
        "recurrence_time",
        "recurrence_start_date",
        "recurrence_end_date",
        "recurrence_max_count",
        "next_run_at",
      ]
    );
    const n = Array.isArray(found) && found[0] ? found[0] : null;
    if (!n) return json({ ok: false, error: "not_found" }, 404);
    if (n.send_method !== "recurring" || !n.is_recurring)
      return json({ ok: false, error: "not_recurring" }, 400);

    const recOf = (occ: number) => ({
      type: n.recurrence_type,
      weekdays: Array.isArray(n.recurrence_weekdays) ? n.recurrence_weekdays.map((w: any) => Number(w)) : [],
      monthDay: n.recurrence_month_day ? Number(n.recurrence_month_day) : 1,
      time: n.recurrence_time || "09:00",
      startDate: n.recurrence_start_date || "",
      endDate: n.recurrence_end_date || "",
      maxCount: n.recurrence_max_count ? Number(n.recurrence_max_count) : null,
      occurrenceCount: occ,
    });

    if (action === "pause") {
      if (n.recurrence_status !== "active")
        return json({ ok: false, error: "not_active", message: "활성 상태에서만 일시정지할 수 있습니다." }, 400);
      await base44.asServiceRole.entities.Notification.updateMany(
        { id, recurrence_status: "active" },
        { $set: { recurrence_status: "paused" } }
      );
      return json({ ok: true, recurrence_status: "paused" });
    }

    if (action === "resume") {
      if (n.recurrence_status !== "paused")
        return json({ ok: false, error: "not_paused", message: "일시정지 상태에서만 다시 시작할 수 있습니다." }, 400);
      const nextRun = computeNextRunAt(recOf(Number(n.occurrence_count) || 0), Date.now());
      await base44.asServiceRole.entities.Notification.updateMany(
        { id, recurrence_status: "paused" },
        {
          $set: {
            recurrence_status: nextRun ? "active" : "completed",
            next_run_at: nextRun || null,
          },
        }
      );
      return json({ ok: true, recurrence_status: nextRun ? "active" : "completed", next_run_at: nextRun });
    }

    if (action === "cancel") {
      if (n.recurrence_status === "completed" || n.recurrence_status === "cancelled")
        return json({ ok: false, error: "already_ended", message: "이미 종료된 반복 알림입니다." }, 400);
      await base44.asServiceRole.entities.Notification.updateMany(
        { id },
        { $set: { recurrence_status: "cancelled", next_run_at: null } }
      );
      return json({ ok: true, recurrence_status: "cancelled" });
    }

    if (action === "sendNextNow") {
      if (n.recurrence_status === "completed" || n.recurrence_status === "cancelled")
        return json({ ok: false, error: "already_ended", message: "이미 종료된 반복 알림입니다." }, 400);
      // 즉시 다음 회차 발송: 활성화 + next_run_at 과거 세팅 후 처리
      await base44.asServiceRole.entities.Notification.updateMany(
        { id, recurrence_status: n.recurrence_status === "paused" ? "paused" : "active" },
        {
          $set: {
            recurrence_status: "active",
            next_run_at: new Date(Date.now() - 1000).toISOString(),
          },
        }
      );
      const r = await processRecurringNotification(base44, id);
      return json({ ok: true, result: r });
    }

    if (action === "edit") {
      if (n.recurrence_status === "completed" || n.recurrence_status === "cancelled")
        return json({ ok: false, error: "not_editable", message: "종료된 반복 알림은 수정할 수 없습니다." }, 400);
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
          occurrenceCount: Number(n.occurrence_count) || 0,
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
      const rec: any = {
        type: data.type,
        title: data.title,
        message: data.message,
        target_type: data.targetType === "segment" ? "individual" : data.targetType,
        target_levels: data.targetType === "levels" ? data.targetLevels : [],
        target_user_ids: data.targetType === "all" ? [] : data.targetUserIds || [],
        recurrence_type: data.recurrenceType,
        recurrence_weekdays: data.weekdays,
        recurrence_month_day: data.monthDay || 0,
        recurrence_time: data.time,
        recurrence_start_date: data.startDate,
        recurrence_end_date: data.endDate || "",
        recurrence_max_count: data.maxCount || 0,
        link_url: data.linkUrl || null,
        image_url: data.imageUrl || null,
        youtube_url: data.youtubeUrl || null,
        next_run_at: nextRun,
        recurrence_status: "active",
        error_message: null,
      };
      if (data.startsAt) {
        const ms = new Date(String(data.startsAt)).getTime();
        if (Number.isFinite(ms)) rec.starts_at = new Date(ms).toISOString();
      }
      if (data.expiresAt) {
        const ms = new Date(String(data.expiresAt)).getTime();
        if (Number.isFinite(ms)) rec.expires_at = new Date(ms).toISOString();
      }
      if (data.segmentMeta) {
        rec.target_segment = data.segmentMeta.target_segment;
        rec.target_filter_json = data.segmentMeta.target_filter_json;
        rec.recipient_count = data.segmentMeta.recipient_count;
        rec.excluded_admin_count = data.segmentMeta.excluded_admin_count;
      }
      await base44.asServiceRole.entities.Notification.updateMany(
        { id, recurrence_status: n.recurrence_status },
        { $set: rec }
      );
      return json({ ok: true, recurrence_status: "active", next_run_at: nextRun });
    }

    return json({ ok: false, error: "unknown_action" }, 400);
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