import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  isValidRating,
  validateExamReviewContent,
  isSuspiciousExamReview,
  summarizeRatings,
} from '../../shared/examCommunity.ts';

// 한국어 시험 후기·별점 등록/수정.
// - 작성 자격은 서버에서만 판정한다: 공개된 일반 시험 + 본인의 정상 제출 기록(관리자 테스트 응시 제외).
// - 회원 1명당 시험 1개 후기만 허용하며, 다시 제출하면 기존 후기를 갱신한다.
// - 스팸 의심(연락처·URL 다수·반복 문자)은 자동 공개하지 않고 pending 으로 남긴다.
const json = (d: unknown, s = 200) => Response.json(d, { status: s });
const rows = (page: any) => (Array.isArray(page) ? page : page?.items || []);

export default async function (req: Request): Promise<Response> {
  if (req.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405);
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user?.id) return json({ ok: false, error: 'unauthenticated' }, 401);

    const body = await req.json().catch(() => ({}));
    const examId = String(body.exam_id || '');
    if (!examId) return json({ ok: false, error: 'exam_id_required' }, 400);

    const rating = Number(body.rating);
    if (!isValidRating(rating)) return json({ ok: false, error: 'invalid_rating' }, 400);

    const contentError = validateExamReviewContent(body.content);
    if (contentError) return json({ ok: false, error: contentError }, 400);
    const content = String(body.content).trim();

    const svc = base44.asServiceRole;
    const exam = await svc.entities.Exam.get(examId).catch((e) =>
      e.status === 404 ? null : Promise.reject(e)
    );
    if (!exam) return json({ ok: false, error: 'exam_not_found' }, 404);
    if (exam.is_level_test === true) return json({ ok: false, error: 'level_test_not_reviewable' }, 403);
    if (exam.status !== 'published') return json({ ok: false, error: 'exam_not_published' }, 403);

    // 실제 제출 기록으로 자격 검증 (테스트 응시 제외)
    const attempts = rows(
      await svc.entities.ExamAttempt.filter(
        { exam_id: examId, owner_user_id: user.id },
        { sort: '-created_date', limit: 20 }
      )
    );
    const submitted = attempts.find(
      (a: any) => (a.status === 'graded' || a.status === 'submitted') && a.is_test_attempt !== true
    );
    if (!submitted) return json({ ok: false, error: 'not_submitted' }, 403);

    const status = isSuspiciousExamReview(content) ? 'pending' : 'published';
    const now = new Date().toISOString();

    const own = rows(
      await svc.entities.ExamReview.filter(
        { exam_id: examId, owner_user_id: user.id },
        { sort: '-created_date', limit: 1 }
      )
    );
    const mine = own[0];

    let reviewId = '';
    let action = 'created';
    if (mine) {
      await svc.entities.ExamReview.update(mine.id, {
        rating,
        content,
        attempt_id: submitted.id,
        status,
        published_at: status === 'published' ? now : null,
        moderated_at: null,
        moderated_by: null,
        moderation_note: '',
      });
      reviewId = mine.id;
      action = 'updated';
    } else {
      const created = await svc.entities.ExamReview.create({
        exam_id: examId,
        owner_user_id: user.id,
        attempt_id: submitted.id,
        rating,
        content,
        status,
        report_count: 0,
        published_at: status === 'published' ? now : null,
        schema_version: 1,
      });
      reviewId = created.id;
    }

    const published = rows(
      await svc.entities.ExamReview.filter(
        { exam_id: examId, status: 'published' },
        { sort: '-created_date', limit: 300 }
      )
    );

    return json({ ok: true, action, review_id: reviewId, status, summary: summarizeRatings(published) });
  } catch (e) {
    return json({ ok: false, error: 'internal_error' }, 500);
  }
}