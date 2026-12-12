import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { VALID_REPORT_REASONS } from '../../shared/examCommunity.ts';

// 시험 후기 신고 — 로그인 회원만, 후기 1개당 1회. 신고만으로 자동 숨김되지 않는다(관리자 검토).
const json = (d: unknown, s = 200) => Response.json(d, { status: s });
const rows = (page: any) => (Array.isArray(page) ? page : page?.items || []);

export default async function (req: Request): Promise<Response> {
  if (req.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405);
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user?.id) return json({ ok: false, error: 'unauthenticated' }, 401);

    const body = await req.json().catch(() => ({}));
    const reviewId = String(body.exam_review_id || '');
    if (!reviewId) return json({ ok: false, error: 'exam_review_id_required' }, 400);
    const reasonType = String(body.reason_type || '');
    if (!VALID_REPORT_REASONS.includes(reasonType)) return json({ ok: false, error: 'invalid_reason' }, 400);
    const description = body.description ? String(body.description).slice(0, 500) : '';

    const svc = base44.asServiceRole;
    const review = await svc.entities.ExamReview.get(reviewId).catch((e) =>
      e.status === 404 ? null : Promise.reject(e)
    );
    if (!review || review.status !== 'published') return json({ ok: false, error: 'review_not_found' }, 404);
    if (review.owner_user_id === user.id) return json({ ok: false, error: 'cannot_report_own_review' }, 400);

    const existing = rows(
      await svc.entities.ExamReviewReport.filter(
        { exam_review_id: reviewId, reporter_user_id: user.id },
        { sort: '-created_date', limit: 1 }
      )
    );
    if (existing.length) return json({ ok: false, error: 'already_reported' }, 409);

    await svc.entities.ExamReviewReport.create({
      exam_review_id: reviewId,
      reporter_user_id: user.id,
      reason_type: reasonType,
      description,
      status: 'pending',
      schema_version: 1,
    });
    await svc.entities.ExamReview.update(reviewId, { report_count: (review.report_count || 0) + 1 });

    return json({ ok: true });
  } catch (e) {
    return json({ ok: false, error: 'internal_error' }, 500);
  }
}