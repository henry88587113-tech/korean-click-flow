import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import { filterVisibleNotifications } from "../../shared/notificationUtils.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

/**
 * 현재 로그인 사용자에게 보이는 모든 미읽음 알림을 읽음 처리한다.
 *
 * 보안:
 * - 본인에게 보이는 알림만 처리. 다른 사용자의 읽음 상태는 변경하지 않는다.
 * - 알림 가시성은 getMyNotifications와 동일한 서버 판별 로직 사용.
 * - 관리자 계정은 제외.
 * - 이미 읽은 알림은 중복 생성하지 않는다.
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

    // 1) 사용자 레벨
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

    // 2) 보이는 알림
    const all = await base44.asServiceRole.entities.Notification.filter(
      { status: "sent" },
      "-created_date",
      500,
      0,
      ["id", "target_type", "target_levels", "target_user_ids", "starts_at", "expires_at", "status"]
    );
    // 개인 알림(target_type=individual)은 target_user_ids에 현재 사용자 id가 포함되어야 가시성 true.
    // user.id를 누락하면 개인 알림이 "모두 읽음"에서 누락되므로 반드시 전달.
    const visible = filterVisibleNotifications((all as any[]) || [], Date.now(), userLevel, user.id);

    // 3) 본인 기존 읽음
    const reads = await base44.entities.NotificationRead.list("-created_date", 1000);
    const readSet = new Set<string>();
    for (const r of (reads as any[]) || []) {
      const nid = String(r.notification_id || "");
      if (nid) readSet.add(nid);
    }

    // 4) 미읽음 알림에 대해 읽음 기록 생성(멱등)
    const nowIso = new Date().toISOString();
    const missing = visible
      .map((n: any) => String(n.id || ""))
      .filter((id: string) => id && !readSet.has(id));

    if (missing.length > 0) {
      await base44.entities.NotificationRead.bulkCreate(
        missing.map((id: string) => ({ notification_id: id, read_at: nowIso }))
      );
    }

    return json({ ok: true, markedCount: missing.length });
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