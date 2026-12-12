import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import {
  ensureContentNotifications,
  CONTENT_SOURCE_NOTICE,
  CONTENT_SOURCE_PROMOTION_VIDEO,
  isActiveNotification,
  isNotificationForLevel,
} from "../../shared/contentNotificationUtils.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

/**
 * 공지사항 메뉴 '새 소식' 배지 확인 처리.
 *
 * - 현재 로그인 학습자에게 보이는 자동 '새 소식' 알림(source_type=notice|promotion_video) 중
 *   아직 읽지 않은 것을 모두 읽음(NotificationRead 생성) 처리한다.
 * - 기존 일반 알림(관리자 직접 발송 등)의 읽음 상태는 건드리지 않는다.
 * - 단건 읽음(markNotificationRead)/모두 읽음(markAllNotificationsRead)과 별개이며
 *   오직 자동 '새 소식' 알림만 대상으로 한다.
 * - 처리 전 ensureContentNotifications를 먼저 실행해 예약 공개가 도달한 공지의
 *   자동 알림이 누락되지 않도록 한다(지연 생성).
 * - 관리자 계정은 대상에서 제외(빈 결과 반환).
 * - 사용자별 읽음은 기존 NotificationRead 구조를 그대로 재사용(별도 상태 엔티티 없음).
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
    if (user.role === "admin") return json({ ok: true, marked: 0, isAdmin: true });

    // 예약 공개 도달 등 누락된 자동 알림을 먼저 생성한다.
    // 공지사항 목록 진입 시점에는 throttle을 우회(force)해 즉시 생성 + 읽음 처리가
    // 한 번에 이루어지도록 한다(배지 해소 신뢰성 확보).
    try {
      await ensureContentNotifications(base44, { force: true });
    } catch {
      // 생성 실패해도 기존 알림 읽음 처리는 계속 진행
    }

    // 사용자 실제 레벨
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

    // 자동 '새 소식' 알림만 추출(asServiceRole)
    const all = await base44.asServiceRole.entities.Notification.filter(
      { status: "sent" },
      "-created_date",
      500,
      0,
      [
        "id",
        "target_type",
        "target_levels",
        "target_user_ids",
        "starts_at",
        "expires_at",
        "status",
        "source_type",
      ]
    );
    const news = (all as any[]).filter(
      (n) =>
        n.source_type === CONTENT_SOURCE_NOTICE || n.source_type === CONTENT_SOURCE_PROMOTION_VIDEO
    );
    const visible = news.filter(
      (n) => isActiveNotification(n, Date.now()) && isNotificationForLevel(n, userLevel, user.id)
    );

    // 본인 읽음 기록(user-scope, RLS 소유자 제한)
    const reads = await base44.entities.NotificationRead.list("-created_date", 1000);
    const readSet = new Set<string>();
    for (const r of (reads as any[]) || []) {
      const nid = String(r.notification_id || "");
      if (nid) readSet.add(nid);
    }

    let marked = 0;
    for (const n of visible) {
      const nid = String(n.id || "");
      if (!nid || readSet.has(nid)) continue;
      try {
        await base44.entities.NotificationRead.create({
          notification_id: nid,
          read_at: new Date().toISOString(),
        });
        readSet.add(nid);
        marked++;
      } catch {
        // 이미 읽음 등 실패 시 무시
      }
    }

    return json({ ok: true, marked });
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