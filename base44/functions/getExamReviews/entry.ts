import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  PUBLIC_REVIEW_LIMIT,
  summarizeRatings,
  toPublicExamReview,
} from '../../shared/examCommunity.ts';

// 시험 후기 조회 — 공개 목록/평균 별점(로그인 불필요) + 내 후기/작성 자격(로그인 시).
// 다른 회원의 점수·정답·개인정보는 어떤 경우에도 반환하지 않는다(공개 후기는 별점·내용·작성일만).
const json = (d: unknown, s = 200) => Response.json(d, { status: s });
const rows = (page: any) => (Array.isArray(page) ? page : page?.items || []);

export default async function (req: Request): Promise<Response> {
  if (req.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405);
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    const body = await req.json().catch(() => ({}));
    const svc = base44.asServiceRole;

    // 목록 카드용: 여러 시험의 (후기 수, 평균 별점)만 한 번에
    const ids = Array.isArray(body?.exam_ids)
      ? body.exam_ids.filter((v: unknown) => typeof v === 'string').slice(0, 60)
      : [];
    if (ids.length) {
      const all = rows(
        await svc.entities.ExamReview.filter(
          { exam_id: { $in: ids }, status: 'published' },
          { sort: '-created_date', limit: 500 }
        )
      );
      const summaries: Record<string, { count: number; average_rating: number }> = {};
      ids.forEach((id: string) => {
        summaries[id] = summarizeRatings(all.filter((r: any) => r.exam_id === id));
      });
      return json({ ok: true, summaries });
    }

    const examId = String(body?.exam_id || '');
    if (!examId) return json({ ok: false, error: 'exam_id_required' }, 400);

    const exam = await svc.entities.Exam.get(examId).catch((e) =>
      e.status === 404 ? null : Promise.reject(e)
    );
    if (!exam) return json({ ok: false, error: 'exam_not_found' }, 404);

    const isAdmin = user?.role === 'admin';
    if (exam.is_level_test === true || (exam.status !== 'published' && !isAdmin)) {
      return json({ ok: false, error: 'not_public' }, 403);
    }

    const published = rows(
      await svc.entities.ExamReview.filter(
        { exam_id: examId, status: 'published' },
        { sort: '-created_date', limit: PUBLIC_REVIEW_LIMIT }
      )
    );

    let myReview = null;
    let canWrite = false;
    if (user?.id) {
      const mine = rows(
        await svc.entities.ExamReview.filter(
          { exam_id: examId, owner_user_id: user.id },
          { sort: '-created_date', limit: 1 }
        )
      )[0];
      if (mine) {
        myReview = { id: mine.id, rating: mine.rating, content: mine.content, status: mine.status };
      }
      if (exam.status === 'published' && exam.is_level_test !== true) {
        const attempts = rows(
          await svc.entities.ExamAttempt.filter(
            { exam_id: examId, owner_user_id: user.id },
            { sort: '-created_date', limit: 20 }
          )
        );
        canWrite = attempts.some(
          (a: any) =>
            (a.status === 'graded' || a.status === 'submitted') && a.is_test_attempt !== true
        );
      }
    }

    return json({
      ok: true,
      summary: summarizeRatings(published),
      reviews: published.map(toPublicExamReview),
      my_review: myReview,
      can_write: canWrite,
    });
  } catch (e) {
    return json({ ok: false, error: 'internal_error' }, 500);
  }
}