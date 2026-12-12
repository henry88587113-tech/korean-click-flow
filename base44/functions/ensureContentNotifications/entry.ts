import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import { ensureContentNotifications } from "../../shared/contentNotificationUtils.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

/**
 * 공지사항·홍보영상 자동 '새 소식' 알림 생성(멱등).
 *
 * - 관리자가 공지/홍보영상을 공개 저장한 직후 호출하여 즉시 알림이 생성되도록 한다.
 * - 서버에서 base44.auth.me()로 사용자 확인 후 user.role === "admin" 검증.
 * - 실제 생성은 shared ensureContentNotifications(asServiceRole)가 수행.
 *   이미 source_type+source_id 알림이 존재하면 생성하지 않는다(중복 방지).
 * - 임시저장·비공개·미래 예약 공개는 ensure 내부 조건에서 제외된다.
 * - force=true로 throttle을 우회해 즉시 실행한다.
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
    const force = payload.force !== false; // 기본 즉시 실행

    const result = await ensureContentNotifications(base44, { force });

    return json({ ok: true, created: result.created });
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