// 말문클릭 한국어 시험 — 응시/채점 공용 로직.
// 서버(startExamAttempt, submitExamAttempt, getExamAttemptResult)에서만 사용하며,
// 점수 계산과 정답 노출 여부 판정은 항상 이 모듈을 통해서만 이루어진다.

export type ExamQuestionRow = {
  question_number: number;
  question_id?: string;
  correct_choice: number;
  points: number;
  explanation?: string;
};

export type ExamAnswerInput = {
  question_number: number;
  selected_choice: number;
};

export type GradedRow = {
  question_number: number;
  question_id: string;
  selected_choice: number;
  is_correct: boolean;
  points_earned: number;
  max_points: number;
  correct_choice?: number;
  explanation?: string;
};

export function round2(value: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

// 정답 문항 목록과 제출 답안을 비교해 문항별 정오답·점수를 계산한다.
// 미응답(선택값 0)은 0점 처리하며, 선택값은 1~4만 정답으로 인정한다.
export function gradeAttempt(questions: ExamQuestionRow[], answers: ExamAnswerInput[]) {
  const selectedByNumber = new Map<number, number>();
  for (const a of answers || []) {
    const n = Number(a.question_number);
    if (!Number.isFinite(n)) continue;
    selectedByNumber.set(n, Number(a.selected_choice) || 0);
  }

  const ordered = [...(questions || [])].sort(
    (a, b) => Number(a.question_number) - Number(b.question_number)
  );

  const rows: GradedRow[] = [];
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

// 학습자에게 내려도 안전한 시험 정보만 추린다(정답 데이터·PDF URI 제외).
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

// 결과 화면/응답용 payload. reveal=false면 정답·해설을 전혀 포함하지 않는다.
export function buildResultPayload({ attempt, exam, questions, answers, reveal }) {
  const { rows, summary } = gradeAttempt(questions, answers);
  const showAnswers = reveal === true;

  // 평가영역(선택 6열 CSV)별 정답률 — 문항별 약점 분석용. 영역 정보가 없으면 빈 배열.
  const areaByNumber = new Map<number, string>();
  for (const q of questions || []) {
    const a = String(q?.area || '').trim();
    if (a) areaByNumber.set(Number(q.question_number), a);
  }
  const areaBuckets = new Map<string, { questionCount: number; correctCount: number }>();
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
      const q = (questions || []).find(
        (item) => Number(item.question_number) === r.question_number
      );
      return {
        ...r,
        area,
        correct_choice: q ? Number(q.correct_choice) : null,
        explanation: q?.explanation || '',
      };
    }),
  };
}