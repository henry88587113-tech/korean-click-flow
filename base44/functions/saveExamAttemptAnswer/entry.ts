import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { closeAttemptIfExpired, resolveTimeLimit } from '../../shared/examTimer.ts';

// 말문클릭 한국어 시험 — 답안 임시 저장.
// - 본인 응시 기록의 '응시중(in_progress)' 상태에서만 저장된다(제출 후 수정 불가).
// - 해당 응시 버전에 실제로 존재하는 문항만 저장한다.
// - ExamAnswer 쓰기는 이 함수(asServiceRole) 전용이다.

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const payload = await req.json().catch(() => ({}));
    const attemptId = String(payload.attempt_id || '').trim();
    const questionNumber = Number(payload.question_number);
    const selectedChoice = Number(payload.selected_choice);

    if (!attemptId) return Response.json({ error: 'attempt_id is required' }, { status: 400 });
    if (!Number.isInteger(questionNumber) || questionNumber < 1) {
      return Response.json({ error: 'invalid question_number' }, { status: 400 });
    }
    if (!Number.isInteger(selectedChoice) || selectedChoice < 1 || selectedChoice > 4) {
      return Response.json({ error: 'selected_choice must be 1~4' }, { status: 400 });
    }

    const svc = base44.asServiceRole;
    const attempt = await svc.entities.ExamAttempt.get(attemptId).catch((e) =>
      e.status === 404 ? null : Promise.reject(e)
    );
    if (!attempt) return Response.json({ error: 'Not found' }, { status: 404 });
    if (String(attempt.owner_user_id) !== String(user.id)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }
    if (attempt.status !== 'in_progress') {
      return Response.json({ error: '이미 제출된 응시는 답안을 변경할 수 없습니다.' }, { status: 409 });
    }

    // 제한시간이 끝난 응시는 서버가 저장된 답안으로 즉시 채점·마감하고 더 이상 저장하지 않는다.
    if (resolveTimeLimit(attempt, null).expired) {
      const exam = await svc.entities.Exam.get(attempt.exam_id).catch((e) =>
        e.status === 404 ? null : Promise.reject(e)
      );
      const { items: questions } = await svc.entities.ExamQuestion.filter(
        { exam_id: attempt.exam_id, exam_version: Number(attempt.exam_version) || 1 },
        { sort: 'question_number', limit: 500 }
      );
      await closeAttemptIfExpired(svc, { attempt, exam, questions });
      return Response.json(
        { error: '응시 시간이 종료되어 답안을 저장할 수 없습니다.', expired: true },
        { status: 409 }
      );
    }

    const { items: questionItems } = await svc.entities.ExamQuestion.filter(
      {
        exam_id: attempt.exam_id,
        exam_version: Number(attempt.exam_version) || 1,
        question_number: questionNumber,
      },
      { limit: 1 }
    );
    const question = (questionItems || [])[0];
    if (!question) {
      return Response.json({ error: '해당 응시 버전에 없는 문항입니다.' }, { status: 400 });
    }

    const now = new Date().toISOString();
    const { items: existing } = await svc.entities.ExamAnswer.filter(
      { attempt_id: attemptId, question_number: questionNumber },
      { limit: 1 }
    );

    if ((existing || [])[0]) {
      await svc.entities.ExamAnswer.update(existing[0].id, {
        selected_choice: selectedChoice,
        answered_at: now,
      });
    } else {
      await svc.entities.ExamAnswer.create({
        attempt_id: attemptId,
        exam_id: attempt.exam_id,
        exam_version: Number(attempt.exam_version) || 1,
        owner_user_id: user.id,
        question_number: questionNumber,
        question_id: String(question.question_id || ''),
        selected_choice: selectedChoice,
        is_correct: false,
        points_earned: 0,
        answered_at: now,
        schema_version: 2,
      });
    }

    return Response.json({ ok: true, question_number: questionNumber, selected_choice: selectedChoice });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}