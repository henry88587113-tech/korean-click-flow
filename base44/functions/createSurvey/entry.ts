import { createClientFromRequest } from "npm:@base44/sdk@0.8.44";

const json = (d: unknown, s = 200) => Response.json(d, { status: s });

function genSlug() {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let s = "";
  for (let i = 0; i < 8; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user?.id) return json({ ok: false, error: "unauthenticated" }, 401);
    if (user.role !== "admin") return json({ ok: false, error: "forbidden" }, 403);

    const body = await req.json().catch(() => ({}));
    const title = String(body.title || "").trim();
    if (!title) return json({ ok: false, error: "title_required" }, 400);

    const description = body.description ? String(body.description).trim().slice(0, 1000) : "";
    const isRequired = !!body.is_required;
    const targetMin = Number(body.target_min_game_count);
    const targetMinGameCount = Number.isFinite(targetMin) && targetMin > 0 ? targetMin : 3;

    // 슬러그 중복 회피(최대 5회 재시도)
    let slug = "";
    for (let i = 0; i < 5; i++) {
      const cand = genSlug();
      const dup = await base44.asServiceRole.entities.Survey.filter({ link_slug: cand }, "-created_date", 1, 0, ["id"]);
      if (!Array.isArray(dup) || dup.length === 0) { slug = cand; break; }
    }
    if (!slug) slug = genSlug() + Date.now().toString(36).slice(-4);

    const now = new Date().toISOString();
    const survey = await base44.asServiceRole.entities.Survey.create({
      title,
      description,
      status: "active",
      is_required: isRequired,
      link_slug: slug,
      target_min_game_count: targetMinGameCount,
      created_by_name: user.full_name || user.email || "",
      created_at: now,
      response_count: 0,
    });

    return json({ ok: true, survey });
  } catch (e) {
    return json({ ok: false, error: "internal_error" }, 500);
  }
}