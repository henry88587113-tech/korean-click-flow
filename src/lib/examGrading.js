/**
 * examGrading.js — 모의고사 채점·결과 payload·제한시간 공용 로직.
 *
 * 구버전(Base44) 서버 공용 모듈(base44/shared/examGrading.ts · examTimer.ts)을
 * 브라우저에서 실행되는 이식본 서버 함수(src/api/functions.js)용으로 옮긴 것이다.
 * - 점수 계산은 항상 ExamQuestion(정답 CSV)만으로 한다: 미응답 0점, 1~4만 정답 인정.
 * - reveal=false 면 결과에 정답 번호·해설을 절대 넣지 않는다(비회원 체험 등).
 */

export function round2(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

/** 정답 문항 목록과 제출 답안을 비교해 문항별 정오답·점수를 계산한다. */
export function gradeExamAttempt(questions, answers) {
  const selectedByNumber = new Map();
  for (const a of answers || []) {
    const n = Number(a?.question_number ?? a?.questionNumber);
    if (!Number.isFinite(n)) continue;
    const choice = Number(a?.selected_choice ?? a?.selectedChoice ?? 0) || 0;
    selectedByNumber.set(n, choice);
  }

  const ordered = [...(questions || [])].sort(
    (a, b) => Number(a.question_number) - Number(b.question_number)
  );

  const rows = [];
  let answered = 0;
  let correct = 0;
  let earned = 0;
  let max = 0;

  for (const q of ordered) {
    const pointValue = Number(q.points) || 0;
    max += pointValue;
    const selected = selectedByNumber.get(Number(q.question_number)) || 0;
    const isCorrect = selected >= 1 && selected === Number(q.correct_choice);
    if (selected >= 1) answered += 1;
    if (isCorrect) {
      correct += 1;
      earned += pointValue;
    }
    rows.push({
      question_number: Number(q.question_number),
      question_id: String(q.question_id || ''),
      selected_choice: selected,
      is_correct: isCorrect,
      points_earned: isCorrect ? round2(pointValue) : 0,
      max_points: round2(pointValue),
    });
  }

  const questionCount = rows.length;
  const wrong = answered - correct;
  const unanswered = questionCount - answered;

  return {
    rows,
    summary: {
      question_count: questionCount,
      answered_count: answered,
      correct_count: correct,
      wrong_count: wrong > 0 ? wrong : 0,
      unanswered_count: unanswered > 0 ? unanswered : 0,
      total_score: round2(earned),
      max_score: round2(max),
      score_percent: max > 0 ? round2((earned / max) * 100) : 0,
      accuracy_percent: questionCount > 0 ? round2((correct / questionCount) * 100) : 0,
    },
  };
}

/** 학습자에게 내려도 안전한 시험 정보만 추린다(정답 데이터·문제지 원본 URI 제외). */
export function toSafeExam(exam) {
  if (!exam) return null;
  return {
    id: exam.id,
    title: exam.title,
    round_label: exam.round_label || '',
    exam_type: exam.exam_type,
    description: exam.description || '',
    question_count: Number(exam.question_count) || 0,
    total_score: Number(exam.total_score) || 0,
    duration_minutes: Number(exam.duration_minutes) || 0,
    current_version: Number(exam.current_version) || 1,
    status: exam.status,
    allow_retake: exam.allow_retake !== false,
    reveal_answers: exam.reveal_answers === true,
    has_pdf: Boolean(exam.pdf_file_uri),
    has_webzine: Boolean(exam.webzine_url),
    is_level_test: exam.is_level_test === true,
    level_code: exam.level_code || '',
    set_label: exam.set_label || '',
    difficulty_level: exam.difficulty_level || '',
    difficulty_detail: exam.difficulty_detail || '',
  };
}

export function toSafeAttempt(attempt) {
  if (!attempt) return null;
  return {
    id: attempt.id,
    exam_id: attempt.exam_id,
    exam_title: attempt.exam_title || '',
    exam_version: Number(attempt.exam_version) || 1,
    status: attempt.status,
    is_test_attempt: attempt.is_test_attempt === true,
    is_level_test: attempt.is_level_test === true,
    level_code: attempt.level_code || '',
    set_label: attempt.set_label || '',
    started_at: attempt.started_at,
    submitted_at: attempt.submitted_at || null,
    graded_at: attempt.graded_at || null,
    question_count: Number(attempt.question_count) || 0,
    answered_count: Number(attempt.answered_count) || 0,
    correct_count: Number(attempt.correct_count) || 0,
    wrong_count: Number(attempt.wrong_count) || 0,
    unanswered_count: Number(attempt.unanswered_count) || 0,
    total_score: round2(attempt.total_score),
    max_score: round2(attempt.max_score),
    score_percent: round2(attempt.score_percent),
  };
}

/**
 * 결과 화면/응답용 payload. reveal=false면 정답·해설을 전혀 포함하지 않는다.
 * rows: [{question_number, selected_choice, is_correct, points_earned, max_points, area}]
 *       + reveal 이면 correct_choice · explanation 포함.
 */
export function buildExamResultPayload({ attempt, exam, questions, answers, reveal }) {
  const { rows, summary } = gradeExamAttempt(questions, answers);
  const showAnswers = reveal === true;

  // 평가영역(정답 CSV 6번째 열)별 정답률 — 영역 정보가 없으면 빈 배열.
  const areaByNumber = new Map();
  for (const q of questions || []) {
    const a = String(q?.area || '').trim();
    if (a) areaByNumber.set(Number(q.question_number), a);
  }
  const areaBuckets = new Map();
  for (const r of rows) {
    const area = areaByNumber.get(r.question_number);
    if (!area) continue;
    const bucket = areaBuckets.get(area) || { questionCount: 0, correctCount: 0 };
    bucket.questionCount += 1;
    if (r.is_correct) bucket.correctCount += 1;
    areaBuckets.set(area, bucket);
  }
  const areaStats = [...areaBuckets.entries()]
    .map(([area, b]) => ({
      area,
      question_count: b.questionCount,
      correct_count: b.correctCount,
      accuracy_percent: b.questionCount > 0 ? round2((b.correctCount / b.questionCount) * 100) : 0,
    }))
    .sort((a, b) => a.area.localeCompare(b.area, 'ko'));

  const questionByNumber = new Map(
    (questions || []).map((q) => [Number(q.question_number), q])
  );

  return {
    attempt: toSafeAttempt(attempt),
    exam: toSafeExam(exam),
    exam_version: Number(attempt?.exam_version) || 1,
    reveal_answers: showAnswers,
    summary,
    area_stats: areaStats,
    rows: rows.map((r) => {
      const area = areaByNumber.get(r.question_number) || '';
      if (!showAnswers) {
        return {
          question_number: r.question_number,
          selected_choice: r.selected_choice,
          is_correct: r.is_correct,
          points_earned: r.points_earned,
          max_points: r.max_points,
          area,
        };
      }
      const q = questionByNumber.get(r.question_number);
      return {
        ...r,
        area,
        correct_choice: q ? Number(q.correct_choice) : null,
        explanation: q?.explanation || '',
      };
    }),
  };
}

/* ─────────────── 제한시간 ─────────────── */

export const MINUTE_MS = 60000;

/** 응시 기록의 제한시간 스냅샷(attempt)을 우선 사용하고, 없으면 시험 설정(exam)을 쓴다. */
export function resolveTimeLimit(attempt, exam) {
  const minutes = Number(attempt?.time_limit_minutes) || Number(exam?.duration_minutes) || 0;
  if (minutes <= 0) {
    return { minutes: 0, deadline_at: null, remaining_seconds: null, expired: false };
  }

  let deadlineMs = attempt?.deadline_at ? Date.parse(attempt.deadline_at) : NaN;
  if (!Number.isFinite(deadlineMs)) {
    const startMs = attempt?.started_at ? Date.parse(attempt.started_at) : NaN;
    if (Number.isFinite(startMs)) deadlineMs = startMs + minutes * MINUTE_MS;
  }
  if (!Number.isFinite(deadlineMs)) {
    return { minutes, deadline_at: null, remaining_seconds: null, expired: false };
  }

  const remaining = Math.ceil((deadlineMs - Date.now()) / 1000);
  return {
    minutes,
    deadline_at: new Date(deadlineMs).toISOString(),
    remaining_seconds: remaining > 0 ? remaining : 0,
    expired: remaining <= 0,
  };
}

/** 신규 응시 기록에 저장할 제한시간 스냅샷. */
export function buildTimeLimitFields(startedAt, durationMinutes) {
  const minutes = Number(durationMinutes) || 0;
  if (minutes <= 0) return { time_limit_minutes: 0, deadline_at: null };
  const startMs = Date.parse(startedAt);
  const base = Number.isFinite(startMs) ? startMs : Date.now();
  return {
    time_limit_minutes: minutes,
    deadline_at: new Date(base + minutes * MINUTE_MS).toISOString(),
  };
}
