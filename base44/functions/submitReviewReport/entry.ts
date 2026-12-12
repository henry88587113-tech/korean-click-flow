import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import { VALID_REPORT_REASONS } from "../../shared/reviewContract.ts";

const json = (d: unknown, s = 200) => Response.json(d, { status: s });

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user?.id) return json({ ok: false, error: "unauthenticated" }, 401);

    const body = await req.json().catch(() => ({}));
    const reviewId = String(body.review_id || "");
    if (!reviewId) return json({ ok: false, error: "review_id_required" }, 400);
    const reasonType = String(body.reason_type || "");
    if (!VALID_REPORT_REASONS.includes(reasonType)) return json({ ok: false, error: "invalid_reason" }, 400);
    const description = body.description ? String(body.description).slice(0, 500) : "";

    // 후기 존재 확인
    const review = await base44.asServiceRole.entities.Review.get(reviewId);
    if (!review) return json({ ok: false, error: "review_not_found" }, 404);

    // 중복 신고 방지
    const existing = await base44.asServiceRole.entities.ReviewReport.filter(
      { review_id: reviewId, reporter_user_id: user.id },
      "-created_date", 1, 0
    );
    if (Array.isArray(existing) && existing.length > 0) {
      return json({ ok: false, error: "already_reported" }, 409);
    }

    await base44.asServiceRole.entities.ReviewReport.create({
      review_id: reviewId,
      reporter_user_id: user.id,
      reason_type: reasonType,
      description,
      status: "pending",
    });

    // 후기 report_count 증가 (후기 자동 숨김 없음)
    const newCount = (review.report_count || 0) + 1;
    await base44.asServiceRole.entities.Review.update(reviewId, { report_count: newCount });

    return json({ ok: true });
  } catch (e) {
    return json({ ok: false, error: "internal_error" }, 500);
  }
}