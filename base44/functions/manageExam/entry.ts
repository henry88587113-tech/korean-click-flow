import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  parseExamAnswerCsv,
  validateExamRows,
  summarizeRows,
  questionsEqual,
} from '../../shared/examAnswerCsv.ts';

// 말문클릭 한국어 시험 — 관리자 시험 등록/수정/상태 변경.
// - 관리자 전용(auth.me().role === 'admin'), 정답 데이터는 관리자만 다룬다.
// - 정답 CSV는 이 함수에서만 검증·저장한다(문항 중복/정답 1~4/배점>0/번호 순서/문항수·총점 일치).
// - 문항·배점이 바뀌면 Exam.current_version을 올리고 새 버전 문항을 추가한다.
//   이미 제출된 응시 기록은 자신의 exam_version으로 채점 결과가 유지된다.

const EXAM_TYPES = ['topik_i', 'topik_ii', 'mock', 'custom'];
const EXAM_STATUSES = ['draft', 'published', 'closed', 'inactive'];
// 레벨테스트 세트 분류(공통 진단 1 + 왕초보·초보·중급·고급 A/B). 새 시험 엔티티 없이 Exam을 그대로 쓴다.
const LEVEL_CODES = ['diagnostic', 'absolute_beginner', 'beginner', 'intermediate', 'advanced'];
const SET_LABELS = ['A', 'B'];
// 일반 시험 난이도 — 레벨테스트 level_code와 별개. 값 변경은 시험 버전에 영향이 없다.
const DIFFICULTY_LEVELS = ['beginner', 'intermediate', 'advanced'];
const DIFFICULTY_DETAILS: Record<string, string[]> = {
  beginner: ['low', 'middle', 'high'],
  intermediate: ['intro', 'low', 'middle', 'high'],
  advanced: ['low', 'middle', 'high'],
};

function normalizeDifficultyDetail(level: string, detail: any): string {
  const allowed = DIFFICULTY_DETAILS[level] || [];
  const value = String(detail || '');
  return allowed.includes(value) ? value : '';
}

function normalizeExamInput(input) {
  const src = input && typeof input === 'object' ? input : {};
  const num = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };
  // 문항 수·총점은 CSV에서 자동 계산된다. 미입력(빈 값)은 0점이 아니라 '미지정(null)'으로 두어
  // 0점과의 불일치(422)로 신규 등록이 막히지 않게 한다. 값을 직접 입력하면 그대로 검증한다.
  const numOrNull = (v) => {
    if (v === null || v === undefined || String(v).trim() === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  return {
    title: String(src.title || '').trim(),
    round_label: String(src.round_label || '').trim(),
    exam_type: EXAM_TYPES.includes(src.exam_type) ? src.exam_type : 'mock',
    is_level_test: src.is_level_test === true,
    level_code: LEVEL_CODES.includes(String(src.level_code || '')) ? String(src.level_code) : '',
    set_label: SET_LABELS.includes(String(src.set_label || '')) ? String(src.set_label) : '',
    difficulty_level: DIFFICULTY_LEVELS.includes(String(src.difficulty_level || ''))
      ? String(src.difficulty_level)
      : '',
    difficulty_detail: normalizeDifficultyDetail(String(src.difficulty_level || ''), src.difficulty_detail),
    description: String(src.description || '').trim(),
    question_count: numOrNull(src.question_count),
    total_score: numOrNull(src.total_score),
    duration_minutes: num(src.duration_minutes, 0),
    status: EXAM_STATUSES.includes(src.status) ? src.status : 'draft',
    pdf_file_uri: String(src.pdf_file_uri || '').trim(),
    webzine_url: String(src.webzine_url || '').trim(),
    sort_order: num(src.sort_order, 0),
  };
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const payload = await req.json().catch(() => ({}));
    const action = String(payload.action || 'save');

    if (action === 'set_status') {
      const examId = String(payload.exam_id || '').trim();
      const status = String(payload.status || '').trim();
      if (!examId) return Response.json({ error: 'exam_id is required' }, { status: 400 });
      if (!EXAM_STATUSES.includes(status)) {
        return Response.json({ error: 'invalid status' }, { status: 400 });
      }
      const exam = await base44.asServiceRole.entities.Exam.get(examId).catch((e) =>
        e.status === 404 ? null : Promise.reject(e)
      );
      if (!exam) return Response.json({ error: 'Not found' }, { status: 404 });
      const updated = await base44.asServiceRole.entities.Exam.update(examId, {
        status,
        updated_by: user.id,
      });
      return Response.json({ ok: true, exam: updated });
    }

    // 시험별 응시 건수·평균 점수 (관리자 운영 지표)
    // 관리자 테스트 응시(is_test_attempt=true)는 운영 통계에서 제외한다.
    if (action === 'stats') {
      let rows: any[] = [];
      try {
        const aggregated = await base44.asServiceRole.entities.ExamAttempt.aggregate({
          query: { status: 'graded', is_test_attempt: { $ne: true } },
          groupBy: 'exam_id',
          avg: ['score_percent'],
        });
        rows = aggregated?.rows || [];
      } catch {
        try {
          const aggregated = await base44.asServiceRole.entities.ExamAttempt.aggregate({
            query: { status: 'graded' },
            groupBy: 'exam_id',
            avg: ['score_percent'],
          });
          rows = aggregated?.rows || [];
        } catch {
          rows = [];
        }
      }
      const stats: Record<string, { attempts: number; avg_score: number }> = {};
      for (const row of rows) {
        const examId = String(row.exam_id || '');
        if (!examId) continue;
        stats[examId] = {
          attempts: Number(row.count) || 0,
          avg_score: Math.round((Number(row.avg_score_percent) || 0) * 10) / 10,
        };
      }
      return Response.json({ ok: true, stats });
    }

    // 시험별 응시 이력 (응시자 이름 포함)
    if (action === 'attempts') {
      const examId = String(payload.exam_id || '').trim();
      if (!examId) return Response.json({ error: 'exam_id is required' }, { status: 400 });

      // 관리자 테스트 응시는 응시 이력·평균 집계에서 제외한다.
      const { items } = await base44.asServiceRole.entities.ExamAttempt.filter(
        { exam_id: examId, is_test_attempt: { $ne: true } },
        { sort: '-created_date', limit: 200 }
      );
      const attempts = items || [];
      const ownerIds = [...new Set(attempts.map((a) => String(a.owner_user_id || '')).filter(Boolean))];

      let users: any[] = [];
      if (ownerIds.length > 0) {
        try {
          const res = await base44.asServiceRole.entities.User.filter(
            { id: { $in: ownerIds } },
            { limit: 200 }
          );
          users = res.items || [];
        } catch {
          const all = await base44.asServiceRole.entities.User.list();
          users = Array.isArray(all) ? all : all.items || [];
        }
      }
      const nameById: Record<string, { name: string; email: string }> = {};
      for (const u of users) {
        nameById[u.id] = { name: u.full_name || '', email: u.email || '' };
      }

      const mapped = attempts.map((a) => ({
        id: a.id,
        owner_user_id: a.owner_user_id,
        owner_name: nameById[a.owner_user_id]?.name || '',
        owner_email: nameById[a.owner_user_id]?.email || '',
        exam_version: Number(a.exam_version) || 1,
        status: a.status,
        question_count: Number(a.question_count) || 0,
        answered_count: Number(a.answered_count) || 0,
        correct_count: Number(a.correct_count) || 0,
        unanswered_count: Number(a.unanswered_count) || 0,
        total_score: Number(a.total_score) || 0,
        max_score: Number(a.max_score) || 0,
        score_percent: Number(a.score_percent) || 0,
        started_at: a.started_at || a.created_date,
        submitted_at: a.submitted_at || null,
      }));

      const graded = mapped.filter((a) => a.status === 'graded');
      const avg = graded.length
        ? Math.round(
            (graded.reduce((sum, a) => sum + a.score_percent, 0) / graded.length) * 10
          ) / 10
        : 0;

      return Response.json({
        ok: true,
        attempts: mapped,
        summary: { total: mapped.length, graded: graded.length, avg_score: avg },
      });
    }

    if (action !== 'save') {
      return Response.json({ error: 'unknown action' }, { status: 400 });
    }

    const examId = String(payload.exam?.id || '').trim();
    const input = normalizeExamInput(payload.exam);
    // 빈 문자열은 enum 필드에 저장하지 않는다(일반 시험에는 레벨 분류 값이 없어야 한다).
    if (!input.level_code) delete input.level_code;
    if (!input.set_label) delete input.set_label;
    // 난이도도 빈 값은 저장하지 않는다(기존 시험의 난이도 값을 덮어쓰지 않음).
    if (!input.difficulty_level) {
      delete input.difficulty_level;
      delete input.difficulty_detail;
    } else if (!input.difficulty_detail) {
      delete input.difficulty_detail;
    }
    const csvText = typeof payload.csv_text === 'string' ? payload.csv_text : '';
    const errors = [];

    if (!input.title) {
      errors.push({ row: null, field: 'title', message: '시험명을 입력해 주세요.' });
    }
    // 레벨테스트 세트는 단계(공통 진단/왕초보/초보/중급/고급)와 세트(A/B)가 모두 정해져야 한다.
    if (input.is_level_test) {
      if (!input.level_code) {
        errors.push({
          row: null,
          field: 'level_code',
          message: '레벨테스트는 단계(공통 진단·왕초보·초보·중급·고급)를 선택해야 합니다.',
        });
      }
      if (input.level_code && input.level_code !== 'diagnostic' && !input.set_label) {
        errors.push({
          row: null,
          field: 'set_label',
          message: '레벨테스트는 세트(A/B)를 선택해야 합니다. 공통 진단만 단일 세트입니다.',
        });
      }
    }
    if (!examId && !csvText.trim()) {
      errors.push({ row: null, field: 'csv', message: '신규 시험 등록에는 정답 CSV가 필요합니다.' });
    }

    let rows = [];
    if (csvText.trim()) {
      const parsed = parseExamAnswerCsv(csvText);
      errors.push(...parsed.errors);
      // 행 단위 규칙(번호 순서·ID 중복·정답 범위·배점)과 총점/문항 수 일치까지 함께 검사해
      // 관리자에게 오류를 한 번에 모두 보여 준다.
      errors.push(
        ...validateExamRows(parsed.rows, {
          question_count: input.question_count,
          total_score: input.total_score,
        })
      );
      rows = [...parsed.rows].sort((a, b) => a.question_number - b.question_number);
    }

    const uniqueErrors = [];
    const seenErrorKeys = new Set();
    for (const e of errors) {
      // 같은 행·같은 항목의 중복 안내는 한 번만 노출한다.
      const key = `${e.row ?? '-'}|${e.field ?? '-'}`;
      if (seenErrorKeys.has(key)) continue;
      seenErrorKeys.add(key);
      uniqueErrors.push(e);
    }

    if (uniqueErrors.length > 0) {
      return Response.json({ ok: false, errors: uniqueErrors }, { status: 422 });
    }

    const summary = rows.length > 0 ? summarizeRows(rows) : null;

    if (!examId) {
      const created = await base44.asServiceRole.entities.Exam.create({
        ...input,
        question_count: summary.questionCount,
        total_score: summary.totalPoints,
        current_version: 1,
        allow_retake: payload.exam?.allow_retake !== false,
        reveal_answers: payload.exam?.reveal_answers === true,
        answer_key_updated_at: new Date().toISOString(),
        updated_by: user.id,
        schema_version: 1,
      });
      await base44.asServiceRole.entities.ExamQuestion.bulkCreate(
        rows.map((r) => ({
          exam_id: created.id,
          exam_version: 1,
          question_number: r.question_number,
          question_id: r.question_id,
          correct_choice: r.correct_choice,
          points: r.points,
          explanation: r.explanation || '',
          area: r.area || '',
          schema_version: 1,
        }))
      );
      return Response.json({
        ok: true,
        exam_id: created.id,
        current_version: 1,
        question_count: summary.questionCount,
        total_score: summary.totalPoints,
        version_bumped: false,
      });
    }

    const existing = await base44.asServiceRole.entities.Exam.get(examId).catch((e) =>
      e.status === 404 ? null : Promise.reject(e)
    );
    if (!existing) return Response.json({ error: 'Not found' }, { status: 404 });

    const currentVersion = Number(existing.current_version) || 1;
    let nextVersion = currentVersion;
    let versionBumped = false;

    if (rows.length > 0) {
      const { items } = await base44.asServiceRole.entities.ExamQuestion.filter(
        { exam_id: examId, exam_version: currentVersion },
        { sort: 'question_number', limit: 500 }
      );
      const previous = (items || []).map((q) => ({
        question_number: Number(q.question_number),
        question_id: String(q.question_id || ''),
        correct_choice: Number(q.correct_choice),
        points: Number(q.points),
      }));
      if (!questionsEqual(previous, rows)) {
        nextVersion = currentVersion + 1;
        versionBumped = true;
        await base44.asServiceRole.entities.ExamQuestion.bulkCreate(
          rows.map((r) => ({
            exam_id: examId,
            exam_version: nextVersion,
            question_number: r.question_number,
            question_id: r.question_id,
            correct_choice: r.correct_choice,
            points: r.points,
            explanation: r.explanation || '',
            area: r.area || '',
            schema_version: 1,
          }))
        );
      }
    }

    const patch: Record<string, any> = {
      ...input,
      current_version: nextVersion,
      updated_by: user.id,
    };
    // 미입력(null)은 기존 값을 덮어쓰지 않는다(수정 시 문항 수·총점 0으로 초기화 방지).
    if (patch.question_count === null) delete patch.question_count;
    if (patch.total_score === null) delete patch.total_score;
    // 운영 설정은 명시적으로 전달된 경우에만 변경한다(기존 값 보존).
    if (typeof payload.exam?.allow_retake === 'boolean') {
      patch.allow_retake = payload.exam.allow_retake;
    }
    if (typeof payload.exam?.reveal_answers === 'boolean') {
      patch.reveal_answers = payload.exam.reveal_answers;
    }
    if (rows.length > 0) {
      patch.question_count = summary.questionCount;
      patch.total_score = summary.totalPoints;
      patch.answer_key_updated_at = new Date().toISOString();
    }

    const updated = await base44.asServiceRole.entities.Exam.update(examId, patch);

    return Response.json({
      ok: true,
      exam_id: examId,
      current_version: updated.current_version,
      question_count: updated.question_count,
      total_score: updated.total_score,
      version_bumped: versionBumped,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}