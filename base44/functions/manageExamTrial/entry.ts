import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  isTrialEligibleExam,
  trialSetActive,
  examHasPaper,
  totalPoints,
} from '../../shared/examTrial.ts';

// 말문클릭 한국어 시험 — 관리자: 비회원 체험 공개 허용과 전환 통계.
// - 관리자 전용(auth.me().role === 'admin').
// - 체험은 별도 5문항이 아니라 '그 시험의 실제 문제지 + 실제 문항(정답 CSV)'으로 진행하므로
//   관리자는 공개 허용 여부와 안내 문구만 관리한다(정답 CSV는 기존 시험 관리에서 그대로 사용).
// - 기존 5문항 체험 문항(questions)은 과거 운영 기록이므로 읽기만 하고 삭제·덮어쓰지 않는다.
// - 저장 시 레벨테스트는 거부한다(공개 일반 시험만 체험 대상).
// actions: get / save / stats

async function loadTrialSet(svc: any, examId: string) {
  const { items } = await svc.entities.ExamTrialSet.filter(
    { exam_id: examId },
    { sort: '-updated_date', limit: 5 }
  );
  return (items || [])[0] || null;
}

async function countQuestions(svc: any, exam: any, version: number) {
  const { items } = await svc.entities.ExamQuestion.filter(
    { exam_id: exam.id, exam_version: Number(version) || 1 },
    { sort: 'question_number', limit: 200 }
  );
  return items || [];
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e: any) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const svc = base44.asServiceRole;
    const payload = await req.json().catch(() => ({}));
    const action = String(payload.action || 'get');

    if (action === 'get') {
      const examId = String(payload.exam_id || '').trim();
      if (!examId) return Response.json({ error: 'exam_id is required' }, { status: 400 });
      const exam = await svc.entities.Exam.get(examId).catch((e: any) =>
        e.status === 404 ? null : Promise.reject(e)
      );
      if (!exam) return Response.json({ error: 'Not found' }, { status: 404 });
      const [set, questions] = await Promise.all([
        loadTrialSet(svc, examId),
        countQuestions(svc, exam, exam.current_version),
      ]);
      const eligible = isTrialEligibleExam(exam);
      const hasPaper = examHasPaper(exam);
      const active = trialSetActive(set);
      return Response.json({
        ok: true,
        exam: {
          id: exam.id,
          title: exam.title,
          round_label: exam.round_label || '',
          status: exam.status,
          is_level_test: exam.is_level_test === true,
        },
        trial: {
          active,
          intro_text: set?.intro_text || '',
          question_count: questions.length,
          total_score: totalPoints(questions),
          has_paper: hasPaper,
          has_webzine: Boolean(exam.webzine_url),
          has_pdf: Boolean(exam.pdf_file_uri),
          eligible,
          ready: active && eligible && hasPaper && questions.length > 0,
        },
      });
    }

    if (action === 'save') {
      const examId = String(payload.exam_id || '').trim();
      if (!examId) return Response.json({ error: 'exam_id is required' }, { status: 400 });
      const exam = await svc.entities.Exam.get(examId).catch((e: any) =>
        e.status === 404 ? null : Promise.reject(e)
      );
      if (!exam) return Response.json({ error: 'Not found' }, { status: 404 });
      if (exam.is_level_test === true) {
        return Response.json(
          { ok: false, errors: [{ index: null, message: '레벨테스트는 무료 체험 대상이 아닙니다.' }] },
          { status: 422 }
        );
      }

      const active = payload.active === true;
      const introText =
        typeof payload.intro_text === 'string' ? payload.intro_text.trim().slice(0, 300) : '';

      // 기존 레코드의 과거 체험 문항(questions)은 그대로 보존한다.
      const existing = await loadTrialSet(svc, examId);
      const patch: Record<string, any> = {
        exam_id: examId,
        active,
        intro_text: introText,
        updated_by: user.id,
      };
      if (!existing) {
        patch.question_count = 0;
        patch.questions = [];
        patch.schema_version = 1;
      }

      const saved = existing
        ? await svc.entities.ExamTrialSet.update(existing.id, patch)
        : await svc.entities.ExamTrialSet.create(patch);

      const questions = await countQuestions(svc, exam, exam.current_version);
      return Response.json({
        ok: true,
        trial: {
          id: saved.id,
          active: saved.active === true,
          intro_text: saved.intro_text || '',
          question_count: questions.length,
          total_score: totalPoints(questions),
          has_paper: examHasPaper(exam),
          eligible: isTrialEligibleExam(exam),
          ready:
            saved.active === true &&
            isTrialEligibleExam(exam) &&
            examHasPaper(exam) &&
            questions.length > 0,
        },
      });
    }

    if (action === 'stats') {
      const examsResp = await svc.entities.Exam.list({ sort: 'sort_order', limit: 200 });
      const exams = (Array.isArray(examsResp) ? examsResp : examsResp.items || []).filter(
        (e: any) => e.is_level_test !== true
      );
      const setsResp = await svc.entities.ExamTrialSet.list({ limit: 200 });
      const sets = Array.isArray(setsResp) ? setsResp : setsResp.items || [];
      const setByExam: Record<string, any> = {};
      for (const s of sets) setByExam[s.exam_id] = s;

      const counted = { is_admin_test: { $ne: true } };
      const toRows = async (query: Record<string, any>) => {
        try {
          const res = await svc.entities.ExamTrialSession.aggregate({
            query,
            groupBy: 'exam_id',
          });
          return res?.rows || [];
        } catch {
          return [];
        }
      };

      const [startRows, completeRows, convertRows] = await Promise.all([
        toRows(counted),
        toRows({ ...counted, status: 'completed' }),
        toRows({ ...counted, signup_converted: true }),
      ]);

      const map = (rows: any[]) => {
        const out: Record<string, number> = {};
        for (const r of rows) {
          const id = String(r.exam_id || '');
          if (id) out[id] = Number(r.count) || 0;
        }
        return out;
      };
      const starts = map(startRows);
      const completes = map(completeRows);
      const conversions = map(convertRows);

      const rows = exams.map((e: any) => {
        const start = starts[e.id] || 0;
        const complete = completes[e.id] || 0;
        const converted = conversions[e.id] || 0;
        return {
          exam_id: e.id,
          title: e.title,
          round_label: e.round_label || '',
          status: e.status,
          trial_active: trialSetActive(setByExam[e.id]) && isTrialEligibleExam(e),
          starts: start,
          completes: complete,
          conversions: converted,
          conversion_rate: start ? Math.round((converted / start) * 1000) / 10 : 0,
        };
      });

      const totals = rows.reduce(
        (acc: any, r: any) => {
          acc.starts += r.starts;
          acc.completes += r.completes;
          acc.conversions += r.conversions;
          return acc;
        },
        { starts: 0, completes: 0, conversions: 0 }
      );

      return Response.json({ ok: true, rows, totals });
    }

    return Response.json({ error: 'unknown action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}