import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import {
  isNotificationSegment,
  resolveSegmentRecipients,
  NOTIFICATION_SEGMENT_LABELS,
  type NotificationSegment,
} from "../../shared/notificationSegmentUtils.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

/**
 * 관리자 전용 회원 자격별 알림 수신자 미리보기.
 * - 서버에서 user.role === "admin" 검증.
 * - 클라이언트가 전달한 사용자 목록을 신뢰하지 않고 서버에서 User + UserAccountStatus를 조회해 계산.
 * - 관리자 계정은 includeAdmins=false일 때 기본 제외.
 * - 응답에 사용자 개인정보(이메일/이름)는 포함하지 않고 수치만 반환.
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

    const segment = String(payload.segment || "");
    if (!isNotificationSegment(segment)) {
      return json(
        { ok: false, error: "validation_error", errors: { segment: "회원 자격 대상을 선택해 주세요." } },
        400
      );
    }
    const includeAdmins = payload.include_admins === true;

    let users: any[] = [];
    try {
      const listed = await base44.asServiceRole.entities.User.list("-created_date", 1000);
      users = Array.isArray(listed) ? listed : [];
    } catch {
      users = [];
    }

    let statuses: any[] = [];
    try {
      const listed = await base44.asServiceRole.entities.UserAccountStatus.list("-created_date", 1000);
      statuses = Array.isArray(listed) ? listed : [];
    } catch {
      statuses = [];
    }
    const statusByOwner: Record<string, any> = {};
    for (const s of statuses) {
      if (s && s.owner_user_id) statusByOwner[String(s.owner_user_id)] = s;
    }

    const nowMs = Date.now();
    const res = resolveSegmentRecipients(
      users,
      statusByOwner,
      segment as NotificationSegment,
      includeAdmins,
      nowMs
    );

    return json({
      ok: true,
      segment,
      label: NOTIFICATION_SEGMENT_LABELS[segment as NotificationSegment],
      total: res.total,
      activeCount: res.activeCount,
      recipientCount: res.recipients.length,
      excludedAdminCount: res.excludedAdminCount,
      includeAdmins,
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