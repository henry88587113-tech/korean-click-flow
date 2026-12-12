import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { buildResultPayload } from '../../shared/examGrading.ts';
import { closeAttemptIfExpired, resolveTimeLimit } from '../../shared/examTimer.ts';

// 말문클릭 한국어 시험 — 응시 결과 조회.
// - 응시자 본인(또는 관리자)만 조회할 수 있다.
// - 응시중인 기록은 결과를 만들지 않고 상태만 돌려준다(진행 중 정답 노출 금지).
// - 정답·해설은 관리자가 공개(reveal_answers=true)한 경우에만 응답에 포함된다.

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const payload = await req.json().catch(() => ({}));
    const attemptId = String(payload.attempt_id || '').trim();
    if (!attemptId) return Response.json({ error: 'attempt_id is required' }, { status: 400 });

    const svc = base44.asServiceRole;
    let attempt = await svc.entities.ExamAttempt.get(attemptId).catch((e) =>
      e.status === 404 ? null : Promise.reject(e)
    );
    if (!attempt) return Response.json({ error: 'Not found' }, { status: 404 });

    const isOwner = String(attempt.owner_user_id) === String(user.id);
    if (!isOwner && user.role !== 'admin') {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    const exam = await svc.entities.Exam.get(attempt.exam_id).catch((e) =>
      e.status === 404 ? null : Promise.reject(e)
    );
    const { items: questions } = await svc.entities.ExamQuestion.filter(
      { exam_id: attempt.exam_id, exam_version: Number(attempt.exam_version) || 1 },
      { sort: 'question_number', limit: 500 }
    );

    // 제한시간이 끝났는데 아직 응시중이면 서버가 저장된 답안으로 채점·마감한다.
    const closed = await closeAttemptIfExpired(svc, { attempt, exam, questions });
    attempt = closed.attempt;

    if (attempt.status === 'in_progress') {
      return Response.json({
        ok: true,
        in_progress: true,
        time_limit: resolveTimeLimit(attempt, exam),
        server_now: new Date().toISOString(),
        attempt: {
          id: attempt.id,
          exam_id: attempt.exam_id,
          exam_title: attempt.exam_title || '',
          exam_version: Number(attempt.exam_version) || 1,
          status: attempt.status,
          started_at: attempt.started_at,
        },
      });
    }

    const { items: answers } = await svc.entities.ExamAnswer.filter(
      { attempt_id: attemptId },
      { limit: 500 }
    );

    const reveal = exam ? exam.reveal_answers === true : attempt.reveal_answers === true;
    return Response.json({
      ok: true,
      in_progress: false,
      result: buildResultPayload({ attempt, exam, questions, answers, reveal }),
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}