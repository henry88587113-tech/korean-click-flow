import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import { processRecurringNotification } from "../../shared/recurringSendUtils.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

/**
 * 반복 알림 자동 발송 처리(워크플로우 전용).
 *
 * Recurring Notification Sender 워크플로우(5분마다)가 호출한다.
 * 사용자 세션이 없으므로 asServiceRole로 동작하며,
 * send_method=recurring + recurrence_status=active + next_run_at 도래 알림만 처리한다.
 *
 * 기존 예약 발송(processScheduledNotifications)과 충돌하지 않는다:
 * - processScheduledNotifications는 status=scheduled 필터(반복 알림은 status=recurring).
 * - 본 함수는 send_method=recurring 필터(예약 알림은 send_method=scheduled).
 *
 * 멱등: 동일 회차 sent 기록이 있으면 processRecurringNotification이 중복 발송을 차단한다.
 */
export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

    const base44 = createClientFromRequest(req);

    let payload: any = {};
    try {
      payload = await req.json();
    } catch {
      payload = {};
    }
    const targetId = payload && payload.id ? String(payload.id).trim() : "";

    let candidates: any[];
    if (targetId) {
      const one = await base44.asServiceRole.entities.Notification.filter(
        {
          id: targetId,
          send_method: "recurring",
          is_recurring: true,
          recurrence_status: "active",
        },
        "-created_date",
        1,
        0,
        ["id", "next_run_at"]
      );
      candidates = Array.isArray(one) ? one : [];
    } else {
      const list = await base44.asServiceRole.entities.Notification.filter(
        {
          send_method: "recurring",
          is_recurring: true,
          recurrence_status: "active",
        },
        "-created_date",
        200,
        0,
        ["id", "next_run_at"]
      );
      candidates = Array.isArray(list) ? list : [];
    }

    const now = Date.now();
    const due = candidates.filter((n: any) => {
      const ms = n.next_run_at ? new Date(String(n.next_run_at)).getTime() : NaN;
      return Number.isFinite(ms) && ms <= now;
    });

    let sent = 0;
    let failed = 0;
    let skipped = 0;
    for (const n of due) {
      try {
        const r = await processRecurringNotification(base44, String(n.id));
        if (r.sent) sent++;
        else if (r.failed) failed++;
        else skipped++;
      } catch {
        failed++;
      }
    }

    return json({ ok: true, processed: due.length, sent, failed, skipped });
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