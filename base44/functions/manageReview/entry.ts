import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";

const json = (d: unknown, s = 200) => Response.json(d, { status: s });
const VALID_ACTIONS = ["publish", "hide", "restore", "reject", "feature", "unfeature"];

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user?.id) return json({ ok: false, error: "unauthenticated" }, 401);
    if (user.role !== "admin") return json({ ok: false, error: "forbidden" }, 403);

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");
    if (!VALID_ACTIONS.includes(action)) return json({ ok: false, error: "invalid_action" }, 400);
    const reviewId = String(body.review_id || "");
    if (!reviewId) return json({ ok: false, error: "review_id_required" }, 400);
    const moderationNote = body.moderation_note ? String(body.moderation_note).slice(0, 500) : "";

    const review = await base44.asServiceRole.entities.Review.get(reviewId);
    if (!review) return json({ ok: false, error: "review_not_found" }, 404);

    const now = new Date().toISOString();
    const update: Record<string, unknown> = {
      moderated_at: now,
      moderated_by: user.id,
      moderation_note: moderationNote,
    };

    switch (action) {
      case "publish":
        update.status = "published";
        if (!review.published_at) update.published_at = now;
        break;
      case "hide":
        update.status = "hidden";
        break;
      case "restore":
        update.status = "pending";
        update.published_at = null;
        break;
      case "reject":
        update.status = "rejected";
        break;
      case "feature":
        update.is_featured = true;
        break;
      case "unfeature":
        update.is_featured = false;
        break;
    }

    await base44.asServiceRole.entities.Review.update(reviewId, update);
    return json({ ok: true, action, review_id: reviewId });
  } catch (e) {
    return json({ ok: false, error: "internal_error" }, 500);
  }
}