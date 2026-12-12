import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import { isActiveNotification, isNotificationForLevel } from "../../shared/notificationUtils.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

/**
 * 현재 로그인 사용자의 알림 1건을 읽음 처리한다(멱등).
 *
 * 보안:
 * - 본인 알림만 읽음 처리. 다른 userId를 임의 전달해 변경 불가.
 * - 알림 가시성(대상/시간/레벨)을 서버에서 재확인 후에만 읽음 생성.
 * - 관리자 계정은 학습자 대상 알림 읽음 처리에서 제외.
 * - 동일 알림 중복 읽음 데이터 생성 안 함.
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
    if (user.role === "admin") return json({ ok: false, error: "admin_excluded" }, 403);

    let payload: any = {};
    try {
      payload = await req.json();
    } catch {
      payload = {};
    }
    const notificationId = String(payload.notificationId || "").trim();
    if (!notificationId) return json({ ok: false, error: "notification_id_required" }, 400);

    // 알림 존재 + 가시성 확인 (asServiceRole)
    const found = await base44.asServiceRole.entities.Notification.filter(
      { id: notificationId, status: "sent" },
      "-created_date",
      1,
      0,
      ["id", "target_type", "target_levels", "target_user_ids", "starts_at", "expires_at", "status"]
    );
    const n = Array.isArray(found) && found.length > 0 ? (found[0] as any) : null;
    if (!n) return json({ ok: false, error: "not_found" }, 404);

    // 사용자 레벨
    let userLevel: string | null = null;
    try {
      const statusRecords = await base44.asServiceRole.entities.UserAccountStatus.filter(
        { owner_user_id: user.id },
        "-created_date",
        5,
        0,
        ["owner_user_id", "current_level"]
      );
      if (Array.isArray(statusRecords) && statusRecords.length > 0) {
        const lvl = String((statusRecords[0] as any).current_level || "").trim();
        userLevel = lvl || null;
      }
    } catch {
      userLevel = null;
    }

    // 개인 알림(target_type=individual)은 target_user_ids에 현재 사용자 id가 포함되어야 가시성 true.
    // user.id를 누락하면 개인 알림이 항상 거절되어 읽음 처리가 실패하므로 반드시 전달.
    if (!isActiveNotification(n, Date.now()) || !isNotificationForLevel(n, userLevel, user.id)) {
      return json({ ok: false, error: "not_visible" }, 403);
    }

    // 멱등: 본인 읽음 기록이 이미 있으면 생성 안 함
    const existing = await base44.entities.NotificationRead.filter(
      { notification_id: notificationId },
      "-created_date",
      1,
      0
    );
    if (Array.isArray(existing) && existing.length > 0) {
      return json({ ok: true, alreadyRead: true });
    }

    await base44.entities.NotificationRead.create({
      notification_id: notificationId,
      read_at: new Date().toISOString(),
    });

    return json({ ok: true, alreadyRead: false });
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