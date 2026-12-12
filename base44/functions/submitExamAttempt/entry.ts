import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { buildResultPayload, gradeAttempt } from '../../shared/examGrading.ts';

// 말문클릭 한국어 시험 — 최종 제출 및 서버 자동 채점.
// - 본인 응시 기록만 제출할 수 있고, 이미 제출된 응시는 재채점하지 않고 기존 결과를 돌려준다(중복 제출 차단).
// - 점수는 클라이언트 값이 아니라 ExamAttempt.exam_version 의 ExamQuestion 정답으로만 계산한다.
// - 미응답은 0점, 문항별 정오답/획득 점수를 ExamAnswer에 기록한다.

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const payload = await req.json().catch(() => ({}));
    const attemptId = String(payload.attempt_id || '').trim();
    if (!attemptId) return Response.json({ error: 'attempt_id is required' }, { status: 400 });

    const svc = base44.asServiceRole;
    const attempt = await svc.entities.ExamAttempt.get(attemptId).catch((e) =>
      e.status === 404 ? null : Promise.reject(e)
    );
    if (!attempt) return Response.json({ error: 'Not found' }, { status: 404 });
    if (String(attempt.owner_user_id) !== String(user.id)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    const exam = await svc.entities.Exam.get(attempt.exam_id).catch((e) =>
      e.status === 404 ? null : Promise.reject(e)
    );
    const examVersion = Number(attempt.exam_version) || 1;
    const { items: questions } = await svc.entities.ExamQuestion.filter(
      { exam_id: attempt.exam_id, exam_version: examVersion },
      { sort: 'question_number', limit: 500 }
    );
    if (!questions || questions.length === 0) {
      return Response.json(
        { error: '이 응시 버전의 문항 데이터를 찾을 수 없어 채점할 수 없습니다.' },
        { status: 409 }
      );
    }

    const { items: answers } = await svc.entities.ExamAnswer.filter(
      { attempt_id: attemptId },
      { limit: 500 }
    );

    // 이미 제출/채점된 응시: 다시 계산하지 않고 저장된 결과를 그대로 반환한다.
    if (attempt.status !== 'in_progress') {
      const reveal = exam ? exam.reveal_answers === true : attempt.reveal_answers === true;
      const existing = buildResultPayload({
        attempt,
        exam,
        questions,
        answers,
        reveal,
      });
      return Response.json({ ok: true, already_submitted: true, result: existing });
    }

    const graded = gradeAttempt(questions, answers);
    const answerByNumber = new Map<number, any>();
    for (const a of answers || []) {
      answerByNumber.set(Number(a.question_number), a);
    }

    const updates = graded.rows
      .map((row) => {
        const saved = answerByNumber.get(row.question_number);
        if (!saved) return null;
        return {
          id: saved.id,
          selected_choice: row.selected_choice,
          is_correct: row.is_correct,
          points_earned: row.points_earned,
        };
      })
      .filter(Boolean);
    if (updates.length > 0) {
      await svc.entities.ExamAnswer.bulkUpdate(updates);
    }

    const now = new Date().toISOString();
    const reveal = exam ? exam.reveal_answers === true : false;
    const updated = await svc.entities.ExamAttempt.update(attemptId, {
      status: 'graded',
      submitted_at: now,
      graded_at: now,
      question_count: graded.summary.question_count,
      answered_count: graded.summary.answered_count,
      correct_count: graded.summary.correct_count,
      wrong_count: graded.summary.wrong_count,
      unanswered_count: graded.summary.unanswered_count,
      total_score: graded.summary.total_score,
      max_score: graded.summary.max_score,
      score_percent: graded.summary.score_percent,
      reveal_answers: reveal,
    });

    const result = buildResultPayload({
      attempt: updated,
      exam,
      questions,
      answers,
      reveal,
    });

    return Response.json({ ok: true, already_submitted: false, result });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}