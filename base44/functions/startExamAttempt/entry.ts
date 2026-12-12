import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { toSafeExam } from '../../shared/examGrading.ts';
import {
  buildTimeLimitFields,
  closeAttemptIfExpired,
  resolveTimeLimit,
} from '../../shared/examTimer.ts';

// 말문클릭 한국어 시험 — 응시 시작/이어서 응시.
// - 로그인 회원만 응시할 수 있고, 응시 기록(ExamAttempt)은 이 함수에서만 생성된다.
// - 진행 중인 응시가 있으면 새로 만들지 않고 그 기록과 저장된 답안을 돌려준다(새로고침 복구).
// - 진행 중인 응시는 그 응시의 exam_version 문항으로 이어서 푼다(관리자가 중간에 정답을 바꿔도 안전).
// - 신규 응시는 status=published 인 시험에서만 허용하고, 재응시 금지 시험은 차단한다.
// - 관리자 테스트 응시 모드(test_mode=true, 관리자 전용): 비공개 시험도 동일한 응시 화면으로
//   연습 응시할 수 있다. 이 기록은 is_test_attempt=true로 저장되어 운영 지표 집계에서 제외된다.
// - 정답(ExamQuestion.correct_choice)·배점은 응답에 포함하지 않는다.

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const payload = await req.json().catch(() => ({}));
    const examId = String(payload.exam_id || '').trim();
    const testMode = payload.test_mode === true;
    if (!examId) return Response.json({ error: 'exam_id is required' }, { status: 400 });
    if (testMode && user.role !== 'admin') {
      return Response.json({ error: '테스트 응시는 관리자만 사용할 수 있습니다.' }, { status: 403 });
    }

    const svc = base44.asServiceRole;
    const exam = await svc.entities.Exam.get(examId).catch((e) =>
      e.status === 404 ? null : Promise.reject(e)
    );
    if (!exam) return Response.json({ error: 'Not found' }, { status: 404 });

    // 진행 중인 응시가 있으면 그 응시의 버전으로 이어서 푼다.
    // 테스트 응시 모드에서는 테스트 응시 기록만 이어서 푼다.
    const progressQuery = { owner_user_id: user.id, exam_id: examId, status: 'in_progress' };
    if (testMode) progressQuery.is_test_attempt = true;
    const { items: inProgress } = await svc.entities.ExamAttempt.filter(progressQuery, {
      sort: '-created_date',
      limit: 5,
    });
    const resumed = Boolean((inProgress || [])[0]);
    let attempt = (inProgress || [])[0] || null;

    const version = attempt ? Number(attempt.exam_version) || 1 : Number(exam.current_version) || 1;
    const { items: questions } = await svc.entities.ExamQuestion.filter(
      { exam_id: examId, exam_version: version },
      { sort: 'question_number', limit: 500 }
    );
    if (!questions || questions.length === 0) {
      return Response.json(
        { error: '이 시험에는 아직 응시할 수 있는 문항 데이터가 없습니다.' },
        { status: 409 }
      );
    }

    if (!attempt) {
      if (!testMode && exam.status !== 'published') {
        return Response.json({ error: '현재 응시할 수 없는 시험입니다.' }, { status: 403 });
      }
      if (!testMode && exam.allow_retake === false) {
        const done = await svc.entities.ExamAttempt.count({
          owner_user_id: user.id,
          exam_id: examId,
          status: { $in: ['submitted', 'graded'] },
        });
        if (done > 0) {
          return Response.json({ error: '이 시험은 재응시가 허용되지 않습니다.' }, { status: 403 });
        }
      }

      const maxScore = questions.reduce((sum, q) => sum + (Number(q.points) || 0), 0);
      const startedAt = new Date().toISOString();
      // 레벨테스트 분류 스냅샷: 같은 응시 엔진을 쓰되 결과 비교에서 일반 시험과 섞이지 않도록 기록한다.
      const levelSnapshot: Record<string, any> = { is_level_test: exam.is_level_test === true };
      if (exam.is_level_test === true) {
        if (exam.level_code) levelSnapshot.level_code = exam.level_code;
        if (exam.set_label) levelSnapshot.set_label = exam.set_label;
      }
      attempt = await svc.entities.ExamAttempt.create({
        exam_id: examId,
        exam_version: version,
        exam_title: exam.title,
        ...levelSnapshot,
        owner_user_id: user.id,
        status: 'in_progress',
        is_test_attempt: testMode,
        started_at: startedAt,
        ...buildTimeLimitFields(startedAt, exam.duration_minutes),
        question_count: questions.length,
        answered_count: 0,
        correct_count: 0,
        wrong_count: 0,
        unanswered_count: questions.length,
        total_score: 0,
        max_score: Math.round(maxScore * 100) / 100,
        score_percent: 0,
        reveal_answers: false,
        client_attempt_id: crypto.randomUUID(),
        schema_version: 3,
      });
    }

    // 제한시간 스냅샷이 없는 기존 진행 기록은 시험 설정 기준으로 한 번만 보정해 저장한다.
    const missingLimit = resolveTimeLimit(attempt, exam);
    if (
      attempt.status === 'in_progress' &&
      missingLimit.minutes > 0 &&
      missingLimit.deadline_at &&
      (!attempt.deadline_at || !Number(attempt.time_limit_minutes))
    ) {
      attempt = await svc.entities.ExamAttempt.update(attempt.id, {
        time_limit_minutes: missingLimit.minutes,
        deadline_at: missingLimit.deadline_at,
      });
    }

    // 제한시간이 이미 끝난 응시는 서버가 저장된 답안으로 채점해 마감한다.
    const closed = await closeAttemptIfExpired(svc, { attempt, exam, questions });
    attempt = closed.attempt;
    if (attempt.status !== 'in_progress') {
      return Response.json({
        ok: true,
        expired: true,
        resumed,
        attempt,
        exam: toSafeExam(exam),
        time_limit: resolveTimeLimit(attempt, exam),
        server_now: new Date().toISOString(),
      });
    }

    const { items: savedAnswers } = await svc.entities.ExamAnswer.filter(
      { attempt_id: attempt.id },
      { limit: 500 }
    );

    const paper = { pdf_url: '', webzine_url: exam.webzine_url || '' };
    if (exam.pdf_file_uri) {
      const signed = await svc.integrations.Core.CreateFileSignedUrl({
        file_uri: exam.pdf_file_uri,
        expires_in: 3600,
      }).catch(() => null);
      paper.pdf_url = signed?.signed_url || '';
    }

    return Response.json({
      ok: true,
      resumed,
      attempt,
      exam: toSafeExam(exam),
      time_limit: resolveTimeLimit(attempt, exam),
      server_now: new Date().toISOString(),
      questions: (questions || []).map((q) => ({ question_number: Number(q.question_number) })),
      answers: (savedAnswers || []).map((a) => ({
        question_number: Number(a.question_number),
        selected_choice: Number(a.selected_choice) || 0,
      })),
      paper,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}