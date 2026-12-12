import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";

const json = (data: unknown, status = 200) => Response.json(data, { status });
const clean = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max);

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({} as any));
    const visitorKey = clean(body.visitor_key, 100);
    if (!/^[a-zA-Z0-9_-]{16,100}$/.test(visitorKey)) return json({ ok: false, error: "invalid_visitor_key" }, 400);

    let user: any = null;
    try { user = await base44.auth.me(); } catch { user = null; }
    const device = ["mobile", "tablet", "desktop"].includes(body.device_type) ? body.device_type : "unknown";
    const record = {
      visitor_key: visitorKey,
      user_id: user?.id ? String(user.id) : "",
      is_authenticated: Boolean(user?.id),
      user_role: user?.role ? String(user.role) : "",
      last_seen_at: new Date().toISOString(),
      current_path: clean(body.current_path || "/", 200) || "/",
      device_type: device,
      browser_name: clean(body.browser_name, 80),
      operating_system: clean(body.operating_system, 80),
      country_code: clean(body.country_code, 10),
      session_id: clean(body.session_id, 100),
      user_agent_family: clean(body.user_agent_family, 80),
      schema_version: 1,
    };
    const found = await base44.asServiceRole.entities.VisitorPresence.filter({ visitor_key: visitorKey }, "-created_date", 1, 0, ["id"]);
    const existing = Array.isArray(found) ? found[0] : null;
    if (existing?.id) await base44.asServiceRole.entities.VisitorPresence.update(existing.id, record);
    else await base44.asServiceRole.entities.VisitorPresence.create(record);
    return json({ ok: true });
  } catch {
    return json({ ok: false, error: "internal_error" }, 500);
  }
}