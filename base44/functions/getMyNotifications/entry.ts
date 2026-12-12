import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import { filterVisibleNotifications } from "../../shared/notificationUtils.ts";
import { ensureContentNotifications } from "../../shared/contentNotificationUtils.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

/**
 * 현재 로그인 학습자에게 보이는 알림 목록을 반환한다.
 *
 * 보안:
 * - 관리자 계정은 학습자 대상 알림에서 제외(빈 목록 반환).
 * - Notification은 asServiceRole로 조회 후 서버에서 대상/시간/레벨 판별.
 *   (Notification 엔티티 RLS read는 admin 전용이므로 user-scope 조회 시 학습자는 빈 목록을 받음.
 *    반드시 asServiceRole.entities.Notification을 사용해야 모든 sent 알림을 서버에서 판별 가능.)
 * - 사용자 레벨은 UserAccountStatus.current_level을 서버에서 확인(클라이언트 값 신뢰 안 함).
 * - 응답에 관리자 이메일/내부 인증 ID/타인 정보/권한 정보는 포함하지 않는다.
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

    // 관리자는 학습자 대상 알림 수신 제외
    if (user.role === "admin") {
      return json({ ok: true, notifications: [], unreadCount: 0, isAdmin: true });
    }

    // 공개된 공지/홍보영상 중 누락된 자동 '새 소식' 알림 지연 생성(예약 공개 도달 포착).
    try {
      await ensureContentNotifications(base44);
    } catch {
      // 생성 실패해도 기존 알림 조회는 계속 진행
    }

    let payload: any = {};
    try {
      payload = await req.json();
    } catch {
      payload = {};
    }
    const filter = String(payload.filter || "all"); // all | unread | event | general

    // 1) 사용자 실제 레벨 (UserAccountStatus.current_level)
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

    const nowMs = Date.now();

    // 2) 모든 sent 알림 조회 (asServiceRole, 관리자 전용 엔티티)
    const all = await base44.asServiceRole.entities.Notification.filter(
      { status: "sent" },
      "-created_date",
      500,
      0,
      [
        "id",
        "type",
        "title",
        "message",
        "target_type",
        "target_levels",
        "target_user_ids",
        "link_url",
        "image_url",
        "youtube_url",
        "starts_at",
        "expires_at",
        "status",
        "source_type",
        "source_id",
        "created_date",
        "sent_at",
      ]
    );
    const visible = filterVisibleNotifications((all as any[]) || [], nowMs, userLevel, user.id);

    // 3) 본인 읽음 기록 (user-scope, RLS 소유자 제한)
    const reads = await base44.entities.NotificationRead.list("-created_date", 1000);
    const readMap = new Map<string, string>();
    for (const r of (reads as any[]) || []) {
      const nid = String(r.notification_id || "");
      if (nid && !readMap.has(nid)) readMap.set(nid, r.read_at || r.created_date || null);
    }

    // 4) 공개 DTO 매핑 (민감 정보 제외)
    const mapped = visible.map((n: any) => {
      const nid = String(n.id || "");
      return {
        id: nid,
        type: n.type,
        title: n.title,
        message: n.message,
        sourceType: n.source_type || null,
        sourceId: n.source_id || null,
        linkUrl: n.link_url || null,
        imageUrl: n.image_url || null,
        youtubeUrl: n.youtube_url || null,
        sentAt: n.sent_at || n.created_date || null,
        expiresAt: n.expires_at || null,
        isRead: readMap.has(nid),
        readAt: readMap.get(nid) || null,
      };
    });

    const unreadCount = mapped.filter((i: any) => !i.isRead).length;

    // 5) 필터 적용(반환 목록만). unreadCount는 필터 무관 전체 미읽음.
    let items = mapped;
    if (filter === "unread") items = items.filter((i: any) => !i.isRead);
    else if (filter === "event") items = items.filter((i: any) => i.type === "event");
    else if (filter === "general") items = items.filter((i: any) => i.type === "general");

    items.sort(
      (a: any, b: any) => new Date(b.sentAt || 0).getTime() - new Date(a.sentAt || 0).getTime()
    );

    return json({ ok: true, notifications: items, unreadCount, isAdmin: false });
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