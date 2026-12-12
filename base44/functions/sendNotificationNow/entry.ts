import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import { claimScheduledSend } from "../../shared/scheduledSendUtils.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

/**
 * 예약 알림 즉시 발송(관리자 전용).
 *
 * 관리자가 예약중(scheduled) 알림을 예약 시각 도래 전에 즉시 발송할 때 호출한다.
 * 서버에서 user.role === "admin"을 검증한 후, claimScheduledSend로 status=scheduled→sent 전환한다.
 * 이미 발송/취소/실패한 알림은 전환되지 않는다(안전장치).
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
    const id = String(payload?.id || "").trim();
    if (!id) {
      return json(
        { ok: false, error: "validation_error", errors: { id: "알림 ID가 필요합니다." } },
        400
      );
    }

    const r = await claimScheduledSend(base44, id);
    if (!r.sent) {
      const code =
        r.reason === "not_found"
          ? "not_found"
          : r.reason === "not_scheduled"
          ? "not_scheduled"
          : r.reason === "no_recipients"
          ? "no_recipients"
          : "send_failed";
      const message =
        r.reason === "not_found"
          ? "알림을 찾을 수 없습니다."
          : r.reason === "not_scheduled"
          ? "예약중인 알림만 즉시 발송할 수 있습니다."
          : r.reason === "no_recipients"
          ? "수신자가 없어 발송할 수 없습니다."
          : "즉시 발송에 실패했습니다. 잠시 후 다시 시도해 주세요.";
      return json({ ok: false, error: code, message }, 400);
    }

    return json({ ok: true, sent: true });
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