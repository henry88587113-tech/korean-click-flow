import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  MANAGEABLE_STATUSES,
  PUBLIC_REVIEW_LIMIT,
  summarizeRatings,
} from '../../shared/examCommunity.ts';

// 관리자 전용 — 시험 후기 관리 및 시험별 후기·공유 통계.
//  action: list(신고/전체 후기) · set_status(공개/숨김/반려) · stats
const json = (d: unknown, s = 200) => Response.json(d, { status: s });
const rows = (res: any) => res?.rows || [];
const list = (page: any) => (Array.isArray(page) ? page : page?.items || []);

export default async function (req: Request): Promise<Response> {
  if (req.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405);
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user?.id) return json({ ok: false, error: 'unauthenticated' }, 401);
    if (user.role !== 'admin') return json({ ok: false, error: 'forbidden' }, 403);

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '');
    const svc = base44.asServiceRole;

    if (action === 'list') {
      const reportedOnly = body.reported_only === true;
      const reviews = list(
        await svc.entities.ExamReview.filter(
          reportedOnly ? { report_count: { $gt: 0 } } : {},
          { sort: '-created_date', limit: 100 }
        )
      );
      const exams = list(await svc.entities.Exam.list({ sort: 'sort_order', limit: 300 }));
      const reports = list(
        await svc.entities.ExamReviewReport.filter(
          { status: 'pending' },
          { sort: '-created_date', limit: 300 }
        )
      );
      const reviewIds = new Set(reviews.map((r: any) => r.id));
      const items = reviews.map((r: any) => {
        const exam = exams.find((e: any) => e.id === r.exam_id);
        return {
          id: r.id,
          exam_id: r.exam_id,
          exam_title: exam?.title || '',
          round_label: exam?.round_label || "",
          exam_status: exam?.status || "",
          rating: r.rating,
          content: r.content,
          status: r.status,
          report_count: r.report_count || 0,
          open_reports: reports.filter((x: any) => x.exam_review_id === r.id && reviewIds.has(r.id)).length,
          created_date: r.created_date,
          published_at: r.published_at || null,
        };
      });
      return json({ ok: true, reviews: items, pending_reports: reports.length });
    }

    if (action === 'set_status') {
      const reviewId = String(body.review_id || '');
      const status = String(body.status || '');
      if (!reviewId) return json({ ok: false, error: 'review_id_required' }, 400);
      if (!MANAGEABLE_STATUSES.includes(status)) return json({ ok: false, error: 'invalid_status' }, 400);

      const review = await svc.entities.ExamReview.get(reviewId).catch((e) =>
        e.status === 404 ? null : Promise.reject(e)
      );
      if (!review) return json({ ok: false, error: 'review_not_found' }, 404);

      const now = new Date().toISOString();
      await svc.entities.ExamReview.update(reviewId, {
        status,
        published_at: status === 'published' ? review.published_at || now : review.published_at || null,
        moderated_at: now,
        moderated_by: user.id,
        moderation_note: body.note ? String(body.note).slice(0, 300) : '',
      });

      // 대기 중 신고 정리: 공개 유지 → 기각, 숨김/반려 → 조치됨
      const openReports = list(
        await svc.entities.ExamReviewReport.filter(
          { exam_review_id: reviewId, status: 'pending' },
          { sort: '-created_date', limit: 100 }
        )
      );
      if (openReports.length) {
        await svc.entities.ExamReviewReport.bulkUpdate(
          openReports.map((r: any) => ({
            id: r.id,
            status: status === 'published' ? 'dismissed' : 'actioned',
            reviewed_at: now,
            reviewed_by: user.id,
          }))
        ).catch(() => {});
      }
      return json({ ok: true });
    }

    if (action === 'stats') {
      const exams = list(await svc.entities.Exam.list({ sort: 'sort_order', limit: 300 }));
      const targets = exams.filter((e: any) => e.is_level_test !== true);

      const [allAgg, pubAgg, shareAgg, visitAgg] = await Promise.all([
        svc.entities.ExamReview.aggregate({ query: {}, groupBy: 'exam_id' }).catch(() => ({ rows: [] })),
        svc.entities.ExamReview.aggregate({
          query: { status: 'published' },
          groupBy: 'exam_id',
          avg: ['rating'],
        }).catch(() => ({ rows: [] })),
        svc.entities.ExamShareEvent.aggregate({
          query: { event_type: 'share_click' },
          groupBy: 'exam_id',
        }).catch(() => ({ rows: [] })),
        svc.entities.ExamShareEvent.aggregate({
          query: { event_type: 'link_visit' },
          groupBy: 'exam_id',
        }).catch(() => ({ rows: [] })),
      ]);

      const findRow = (agg: any, examId: string) =>
        rows(agg).find((r: any) => r.exam_id === examId) || {};

      const stats = targets.map((e: any) => {
        const all = findRow(allAgg, e.id);
        const pub = findRow(pubAgg, e.id);
        return {
          exam_id: e.id,
          title: e.title,
          round_label: e.round_label || '',
          status: e.status,
          reviews_total: all.count || 0,
          reviews_published: pub.count || 0,
          average_rating: pub.avg_rating ? Math.round(Number(pub.avg_rating) * 10) / 10 : 0,
          share_clicks: findRow(shareAgg, e.id).count || 0,
          link_visits: findRow(visitAgg, e.id).count || 0,
        };
      });

      const pendingReports = await svc.entities.ExamReviewReport.count({ status: 'pending' }).catch(() => 0);
      // 전체 공개 후기 목록에서 평균(참고용)
      const publishedAll = list(
        await svc.entities.ExamReview.filter(
          { status: 'published' },
          { sort: '-created_date', limit: PUBLIC_REVIEW_LIMIT * 6 }
        )
      );
      return json({
        ok: true,
        stats,
        pending_reports: pendingReports,
        overall: summarizeRatings(publishedAll),
        total_share_clicks: stats.reduce((s: number, r: any) => s + r.share_clicks, 0),
        total_link_visits: stats.reduce((s: number, r: any) => s + r.link_visits, 0),
      });
    }

    return json({ ok: false, error: 'invalid_action' }, 400);
  } catch (e) {
    return json({ ok: false, error: 'internal_error' }, 500);
  }
}