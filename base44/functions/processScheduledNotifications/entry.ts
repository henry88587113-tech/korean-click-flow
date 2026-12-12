import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import { claimScheduledSend } from "../../shared/scheduledSendUtils.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

/**
 * 예약 알림 자동 발송 처리(워크플로우 전용).
 *
 * 워크플로우 scheduled 트리거(매분)가 호출한다. 사용자 세션이 없으므로
 * asServiceRole로 동작하며, status=scheduled 이고 scheduled_at이 도래한 알림만
 * status=sent로 전환한다.
 *
 * 안전장치:
 * - status=scheduled인 알림만 대상(이미 발송/취소/실패/초안은 제외).
 * - claimScheduledSend가 조건부 updateMany로 중복 실행·취소 후 발송을 방지한다.
 * - 개인/세그먼트 발송은 수신자가 없으면 failed로 마킹한다.
 *
 * 엔드포인트가 공개되어도 동작은 멱등(도래한 예약만 발송, 재호출 시 이미 sent는 스킵)하다.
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
    // id가 전달되면 해당 알림만 처리(관리자 수동 트리거용, 선택)
    const targetId = payload && payload.id ? String(payload.id).trim() : "";

    const now = Date.now();
    let candidates: any[];
    if (targetId) {
      const one = await base44.asServiceRole.entities.Notification.filter(
        { id: targetId, status: "scheduled" },
        "-created_date",
        1,
        0,
        ["id", "status", "scheduled_at", "target_type", "target_user_ids"]
      );
      candidates = Array.isArray(one) ? one : [];
    } else {
      const list = await base44.asServiceRole.entities.Notification.filter(
        { status: "scheduled" },
        "-created_date",
        200,
        0,
        ["id", "status", "scheduled_at", "target_type", "target_user_ids"]
      );
      candidates = Array.isArray(list) ? list : [];
    }

    // 예약 시각이 도래한 것만(예약 시각이 없는 비정상 데이터도 도래로 간주해 즉시 처리)
    const due = candidates.filter((n: any) => {
      if (!n.scheduled_at) return true;
      const ms = new Date(String(n.scheduled_at)).getTime();
      return Number.isFinite(ms) && ms <= now;
    });

    let sent = 0;
    let skipped = 0;
    let failed = 0;
    for (const n of due) {
      try {
        const r = await claimScheduledSend(base44, String(n.id));
        if (r.sent) sent++;
        else if (r.reason === "no_recipients" || r.reason === "failed") failed++;
        else skipped++;
      } catch {
        failed++;
      }
    }

    return json({ ok: true, processed: due.length, sent, skipped, failed });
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