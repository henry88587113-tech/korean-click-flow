import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  GUEST_DAILY_SESSION_LIMIT,
  isTrialEligibleExam,
  trialSetActive,
  examHasPaper,
  trialAvailability,
  normalizeGuestSelections,
  normalizeVisitorKey,
  kstDayKey,
  deadlineFrom,
  remainingSeconds,
  totalPoints,
  buildGuestResult,
} from '../../shared/examTrial.ts';

// 말문클릭 한국어 시험 — 비회원 무료 체험(실제 문제지 + 실제 답안 패널, 1회 응시).
// - 로그인 없이 호출 가능한 공개 엔드포인트이며, 관리자가 체험을 허용한 공개 일반 시험만 대상이다.
// - 문제지(웹진/PDF)와 문항 수만 내려주고, 정답 번호·해설·정답 CSV 원문은 절대 포함하지 않는다.
// - 채점은 서버에서 해당 응시 시점 버전의 ExamQuestion(정답 CSV)으로만 수행한다.
// - 정식 응시 기록(ExamAttempt·ExamAnswer)에는 아무것도 쓰지 않는다(체험 전용 세션만).
// - 같은 방문자는 같은 시험을 1회만: 완료된 세션이 있으면 새 응시를 만들지 않고 결과만 돌려준다.
//   제출은 세션당 1회만 허용해 반복 채점으로 정답을 추정하는 요청을 차단한다.
// - 관리자 체험(is_admin_test)은 운영 통계에서 제외한다.
// actions: status / start / paper / submit / mark_signup

async function loadExam(svc: any, examId: string) {
  return svc.entities.Exam.get(examId).catch((e: any) =>
    e.status === 404 ? null : Promise.reject(e)
  );
}

async function loadTrialSet(svc: any, examId: string) {
  const { items } = await svc.entities.ExamTrialSet.filter(
    { exam_id: examId },
    { sort: '-updated_date', limit: 5 }
  );
  return (items || [])[0] || null;
}

async function loadQuestions(svc: any, examId: string, examVersion: number) {
  const { items } = await svc.entities.ExamQuestion.filter(
    { exam_id: examId, exam_version: Number(examVersion) || 1 },
    { sort: 'question_number', limit: 200 }
  );
  return items || [];
}

async function resolvePaper(svc: any, exam: any) {
  let pdfUrl = '';
  if (exam?.pdf_file_uri) {
    const signed = await svc.integrations.Core.CreateFileSignedUrl({
      file_uri: exam.pdf_file_uri,
      expires_in: 3600,
    }).catch(() => null);
    pdfUrl = signed?.signed_url || '';
  }
  return { pdf_url: pdfUrl, webzine_url: exam?.webzine_url || '' };
}

function buildSessionPayload(session: any, questions: any[], exam: any) {
  const deadlineAt = session?.completed_at ? null : deadlineFrom(session?.started_at, exam?.duration_minutes);
  return {
    session_id: session.id,
    completed: session.status === 'completed',
    exam_version: Number(session.exam_version) || 1,
    question_count: Number(session.question_count) || questions.length,
    started_at: session.started_at,
    deadline_at: deadlineAt,
    time_limit: {
      minutes: Number(exam?.duration_minutes) || 0,
      remaining_seconds: remainingSeconds(deadlineAt),
    },
  };
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    // 체험은 비회원도 사용하므로 로그인은 필수가 아니다(있으면 관리자 체험 표시용으로만 기록).
    const usersvc = base44;
    const user = await usersvc.auth.me().catch((e: any) => (e.status === 401 ? null : Promise.reject(e)));
    const svc = base44.asServiceRole;

    const payload = await req.json().catch(() => ({}));
    const action = String(payload.action || 'status');

    // ── status: 소개 페이지에서 '체험하기' / '체험 준비 중' 판정 ─────────────
    if (action === 'status') {
      const examId = String(payload.exam_id || '').trim();
      if (!examId) return Response.json({ error: 'exam_id is required' }, { status: 400 });

      const exam = await loadExam(svc, examId);
      if (!exam) return Response.json({ error: 'Not found' }, { status: 404 });
      if (!isTrialEligibleExam(exam)) {
        return Response.json(
          { ok: false, code: 'not_eligible', error: '무료 체험 대상이 아닌 시험입니다.' },
          { status: 403 }
        );
      }

      const [set, questions] = await Promise.all([
        loadTrialSet(svc, examId),
        loadQuestions(svc, examId, exam.current_version),
      ]);
      const availability = trialAvailability(exam, set, questions.length);

      return Response.json({
        ok: true,
        available: availability.available,
        reason: availability.reason,
        exam: {
          id: exam.id,
          title: exam.title,
          round_label: exam.round_label || '',
          exam_type: exam.exam_type || 'mock',
          duration_minutes: Number(exam.duration_minutes) || 0,
          has_webzine: Boolean(exam.webzine_url),
          has_pdf: Boolean(exam.pdf_file_uri),
        },
        trial: {
          question_count: questions.length,
          total_score: totalPoints(questions),
          intro_text: typeof set?.intro_text === 'string' ? set.intro_text : '',
        },
      });
    }

    // ── start: 기존 세션 재사용 또는 새 체험 세션 생성 + 문제지 제공 ──────────
    if (action === 'start') {
      const examId = String(payload.exam_id || '').trim();
      const visitorKey = normalizeVisitorKey(payload.visitor_key);
      if (!examId) return Response.json({ error: 'exam_id is required' }, { status: 400 });
      if (!visitorKey) return Response.json({ error: 'visitor_key is required' }, { status: 400 });

      const exam = await loadExam(svc, examId);
      if (!exam) return Response.json({ error: 'Not found' }, { status: 404 });
      if (!isTrialEligibleExam(exam)) {
        return Response.json(
          { ok: false, code: 'not_eligible', error: '무료 체험 대상이 아닌 시험입니다.' },
          { status: 403 }
        );
      }

      const [set, questions] = await Promise.all([
        loadTrialSet(svc, examId),
        loadQuestions(svc, examId, exam.current_version),
      ]);
      const availability = trialAvailability(exam, set, questions.length);
      if (!availability.available) {
        return Response.json(
          { ok: false, code: availability.reason, error: '이 시험은 아직 무료 체험 준비 중입니다.' },
          { status: 409 }
        );
      }

      // 같은 방문자의 기존 체험(시험당 1회) — 완료된 세션은 결과만 다시 보여 준다.
      const { items: mine } = await svc.entities.ExamTrialSession.filter(
        { exam_id: examId, visitor_key: visitorKey },
        { sort: '-created_date', limit: 1 }
      );
      let session = (mine || [])[0] || null;

      if (!session) {
        const day = kstDayKey();
        const todayCount = await svc.entities.ExamTrialSession.count({
          visitor_key: visitorKey,
          dedupe_day: day,
        });
        if (todayCount >= GUEST_DAILY_SESSION_LIMIT) {
          return Response.json(
            { ok: false, code: 'rate_limited', error: '오늘은 무료 체험을 모두 사용했습니다.' },
            { status: 429 }
          );
        }
        session = await svc.entities.ExamTrialSession.create({
          exam_id: examId,
          exam_version: Number(exam.current_version) || 1,
          visitor_key: visitorKey,
          owner_user_id: user?.id || '',
          status: 'in_progress',
          question_count: questions.length,
          answered_count: 0,
          selections: Array.from({ length: questions.length }, () => 0),
          correct_count: 0,
          score_percent: 0,
          total_score: 0,
          max_score: totalPoints(questions),
          submit_count: 0,
          started_at: new Date().toISOString(),
          dedupe_day: day,
          is_admin_test: user?.role === 'admin',
          signup_converted: false,
          schema_version: 2,
        });
      }

      // 세션의 스냅샷 버전으로 문항을 다시 읽어 응시 문항 수·총점을 일치시킨다.
      const sessionQuestions = await loadQuestions(svc, examId, session.exam_version);
      if (!sessionQuestions.length) {
        return Response.json(
          { ok: false, code: 'no_questions', error: '이 시험의 문항/정답 정보를 확인할 수 없습니다.' },
          { status: 409 }
        );
      }

      const paper = await resolvePaper(svc, exam);
      const completed = session.status === 'completed';

      return Response.json({
        ok: true,
        ...buildSessionPayload(session, sessionQuestions, exam),
        paper,
        result: completed
          ? buildGuestResult({ session, exam, questions: sessionQuestions })
          : null,
        exam: {
          id: exam.id,
          title: exam.title,
          round_label: exam.round_label || '',
          exam_type: exam.exam_type || 'mock',
        },
        total_score: totalPoints(sessionQuestions),
        intro_text: typeof set?.intro_text === 'string' ? set.intro_text : '',
      });
    }

    // ── paper: 문제지 서명 URL 재발급(세션 소유자만) ─────────────────────────
    if (action === 'paper') {
      const sessionId = String(payload.session_id || '').trim();
      const visitorKey = normalizeVisitorKey(payload.visitor_key);
      if (!sessionId) return Response.json({ error: 'session_id is required' }, { status: 400 });
      if (!visitorKey) return Response.json({ error: 'visitor_key is required' }, { status: 400 });

      const session = await svc.entities.ExamTrialSession.get(sessionId).catch((e: any) =>
        e.status === 404 ? null : Promise.reject(e)
      );
      if (!session) return Response.json({ error: 'Not found' }, { status: 404 });
      if (session.visitor_key !== visitorKey) {
        return Response.json({ error: 'Forbidden' }, { status: 403 });
      }

      const exam = await loadExam(svc, session.exam_id);
      if (!exam || !examHasPaper(exam)) {
        return Response.json({ error: 'Not found' }, { status: 404 });
      }
      return Response.json({ ok: true, ...(await resolvePaper(svc, exam)) });
    }

    // ── submit: 서버 채점(세션당 1회) — 정식 시험과 동일한 100점 기준 ─────────
    if (action === 'submit') {
      const sessionId = String(payload.session_id || '').trim();
      const visitorKey = normalizeVisitorKey(payload.visitor_key);
      if (!sessionId) return Response.json({ error: 'session_id is required' }, { status: 400 });
      if (!visitorKey) return Response.json({ error: 'visitor_key is required' }, { status: 400 });

      const session = await svc.entities.ExamTrialSession.get(sessionId).catch((e: any) =>
        e.status === 404 ? null : Promise.reject(e)
      );
      if (!session) return Response.json({ error: 'Not found' }, { status: 404 });
      // 남의 세션을 채점·조회할 수 없다(익명 키가 곧 본인 확인 수단).
      if (session.visitor_key !== visitorKey) {
        return Response.json({ error: 'Forbidden' }, { status: 403 });
      }

      const exam = await loadExam(svc, session.exam_id);
      if (!exam) return Response.json({ error: 'Not found' }, { status: 404 });
      const questions = await loadQuestions(svc, session.exam_id, session.exam_version);
      if (!questions.length) {
        return Response.json(
          { ok: false, code: 'no_questions', error: '이 시험의 문항/정답 정보를 확인할 수 없습니다.' },
          { status: 409 }
        );
      }

      // 이미 제출한 세션은 저장된 답안으로 계산한 결과만 돌려준다(재채점·정답 탐색 불가).
      if (session.status === 'completed') {
        return Response.json({
          ok: true,
          already_submitted: true,
          result: buildGuestResult({ session, exam, questions }),
        });
      }

      const selections = normalizeGuestSelections(payload.selections, questions.length);
      const gradedSession = { ...session, selections, completed_at: new Date().toISOString() };
      const result = buildGuestResult({ session: gradedSession, exam, questions });
      const summary = result.summary;

      await svc.entities.ExamTrialSession.update(session.id, {
        status: 'completed',
        selections,
        answered_count: summary.answered_count,
        correct_count: summary.correct_count,
        score_percent: summary.score_percent,
        total_score: summary.total_score,
        max_score: summary.max_score,
        submit_count: (Number(session.submit_count) || 0) + 1,
        completed_at: gradedSession.completed_at,
      });

      return Response.json({ ok: true, already_submitted: false, result });
    }

    // ── mark_signup: 체험 후 회원 전환(로그인 필요, 중복 없이 1회) ───────────
    if (action === 'mark_signup') {
      if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
      const visitorKey = normalizeVisitorKey(payload.visitor_key);
      if (!visitorKey) return Response.json({ ok: true, converted: 0 });
      if (user.role === 'admin') return Response.json({ ok: true, converted: 0 });

      const examId = String(payload.exam_id || '').trim();
      const query: Record<string, any> = {
        visitor_key: visitorKey,
        status: 'completed',
        signup_converted: { $ne: true },
      };
      if (examId) query.exam_id = examId;

      const { items } = await svc.entities.ExamTrialSession.filter(query, { limit: 10 });
      const targets = (items || []).filter((s: any) => s.is_admin_test !== true);
      if (!targets.length) return Response.json({ ok: true, converted: 0 });

      const nowIso = new Date().toISOString();
      await Promise.allSettled(
        targets.map((s: any) =>
          svc.entities.ExamTrialSession.update(s.id, {
            signup_converted: true,
            signup_user_id: user.id,
            signup_converted_at: nowIso,
          })
        )
      );
      return Response.json({ ok: true, converted: targets.length });
    }

    return Response.json({ error: 'unknown action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}