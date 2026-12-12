import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";

const json = (data: unknown, status = 200) => Response.json(data, { status });
const clean = (v: unknown, max = 500) => String(v ?? "").trim().slice(0, max);
const VALID_DEVICE = new Set(["mobile", "tablet", "desktop"]);
const VALID_ACTIONS = new Set(["start", "heartbeat", "page_view", "end"]);

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({} as any));
    const action = clean(body.action, 20);
    const sessionId = clean(body.session_id, 100);
    const visitorKey = clean(body.visitor_key, 100);

    if (!visitorKey) return json({ ok: false, error: "visitor_key_required" }, 400);
    if (!sessionId) return json({ ok: false, error: "session_id_required" }, 400);
    if (!action) return json({ ok: false, error: "event_type_required" }, 400);
    if (!/^[a-zA-Z0-9_-]{8,100}$/.test(sessionId))
      return json({ ok: false, error: "invalid_session_id" }, 400);
    if (!/^[a-zA-Z0-9_-]{16,100}$/.test(visitorKey))
      return json({ ok: false, error: "invalid_visitor_key" }, 400);
    if (!VALID_ACTIONS.has(action))
      return json({ ok: false, error: "invalid_event_type" }, 400);

    // 비로그인 방문자도 정상 기록 — auth.me() 실패를 서버 오류로 처리하지 않음
    let user: any = null;
    try { user = await base44.auth.me(); } catch { user = null; }

    // 클라이언트가 전달한 임의 user_id를 신뢰하지 않고 서버 세션에서만 연결
    const userId = user?.id ? String(user.id) : "";
    const isAuth = Boolean(user?.id);
    const userRole = user?.id ? String(user.role || "user") : "guest";
    const device = VALID_DEVICE.has(body.device_type) ? body.device_type : "unknown";
    const now = new Date().toISOString();
    const currentPath = clean(body.current_path || "/", 200) || "/";

    // session_id로 기존 세션 조회
    let existing: any = null;
    try {
      const found = await base44.asServiceRole.entities.VisitorSession.filter(
        { session_id: sessionId }, "-created_date", 1, 0,
        ["id", "page_view_count", "started_at", "current_path"]
      );
      existing = Array.isArray(found) ? found[0] : null;
    } catch {
      return json({ ok: false, error: "visitor_session_entity_not_ready" }, 503);
    }

    if (action === "start") {
      // 같은 session_id가 이미 있으면 중복 생성하지 않고 갱신
      const base: Record<string, unknown> = {
        session_id: sessionId,
        visitor_key: visitorKey,
        user_id: userId,
        is_authenticated: isAuth,
        user_role: userRole,
        started_at: now,
        last_seen_at: now,
        current_path: currentPath,
        status: "active",
        device_type: device,
        page_view_count: 1,
        browser_name: clean(body.browser_name, 80),
        operating_system: clean(body.operating_system, 80),
        country_code: clean(body.country_code, 10),
        referrer: clean(body.referrer, 200),
        referrer_domain: clean(body.referrer_domain, 200),
        utm_source: clean(body.utm_source, 100),
        utm_medium: clean(body.utm_medium, 100),
        utm_campaign: clean(body.utm_campaign, 100),
        entry_path: currentPath,
      };
      try {
        if (existing?.id) {
          base.duration_seconds = 0;
          await base44.asServiceRole.entities.VisitorSession.update(existing.id, base);
        } else {
          base.schema_version = 1;
          await base44.asServiceRole.entities.VisitorSession.create(base);
        }
      } catch {
        return json({ ok: false, error: existing?.id ? "visitor_session_update_failed" : "visitor_session_create_failed" }, 500);
      }
    } else if (action === "heartbeat" || action === "page_view") {
      if (!existing?.id) return json({ ok: true, note: "no_session" });
      const update: Record<string, unknown> = {
        last_seen_at: now,
        current_path: currentPath,
        user_id: userId,
        is_authenticated: isAuth,
        user_role: userRole,
      };
      // 실제 경로가 변경된 경우에만 page_view_count +1
      if (currentPath !== existing.current_path) {
        update.page_view_count = (existing.page_view_count || 1) + 1;
      }
      const startedMs = new Date(existing.started_at).getTime();
      update.duration_seconds = Math.max(0, Math.floor((Date.now() - startedMs) / 1000));
      try {
        await base44.asServiceRole.entities.VisitorSession.update(existing.id, update);
      } catch {
        return json({ ok: false, error: "visitor_session_update_failed" }, 500);
      }
    } else if (action === "end") {
      if (!existing?.id) return json({ ok: true, note: "no_session" });
      const startedMs = new Date(existing.started_at).getTime();
      const dur = Math.max(0, Math.floor((Date.now() - startedMs) / 1000));
      try {
        await base44.asServiceRole.entities.VisitorSession.update(existing.id, {
          status: "ended",
          ended_at: now,
          last_seen_at: now,
          exit_path: currentPath,
          duration_seconds: dur,
        });
      } catch {
        return json({ ok: false, error: "visitor_session_update_failed" }, 500);
      }
    }

    return json({ ok: true });
  } catch {
    // stack trace·secret 노출 금지
    return json({ ok: false, error: "internal_error" }, 500);
  }
}