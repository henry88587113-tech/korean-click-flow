import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";

const json = (d: unknown, s = 200) => Response.json(d, { status: s });
const VALID_ACTIONS = ["reviewed", "dismissed", "actioned"];

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user?.id) return json({ ok: false, error: "unauthenticated" }, 401);
    if (user.role !== "admin") return json({ ok: false, error: "forbidden" }, 403);

    const body = await req.json().catch(() => ({}));
    const reportId = String(body.report_id || "");
    if (!reportId) return json({ ok: false, error: "report_id_required" }, 400);
    const action = String(body.action || "");
    if (!VALID_ACTIONS.includes(action)) return json({ ok: false, error: "invalid_action" }, 400);
    const adminNote = body.admin_note ? String(body.admin_note).slice(0, 500) : "";

    const report = await base44.asServiceRole.entities.ReviewReport.get(reportId);
    if (!report) return json({ ok: false, error: "report_not_found" }, 404);

    await base44.asServiceRole.entities.ReviewReport.update(reportId, {
      status: action,
      reviewed_at: new Date().toISOString(),
      reviewed_by: user.id,
      admin_note: adminNote,
    });

    // actioned인 경우 후기 숨김 (분리 처리)
    if (action === "actioned" && report.review_id) {
      const review = await base44.asServiceRole.entities.Review.get(report.review_id);
      if (review && review.status === "published") {
        await base44.asServiceRole.entities.Review.update(report.review_id, {
          status: "hidden",
          moderated_at: new Date().toISOString(),
          moderated_by: user.id,
          moderation_note: "신고 처리로 인한 숨김",
        });
      }
    }

    return json({ ok: true, action, report_id: reportId });
  } catch (e) {
    return json({ ok: false, error: "internal_error" }, 500);
  }
}