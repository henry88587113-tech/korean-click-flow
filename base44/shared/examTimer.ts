// 말문클릭 한국어 시험 — 제한시간 계산/서버 마감 공용 로직.
// 응시 종료 시각은 항상 서버 시각과 ExamAttempt.deadline_at 으로만 판정한다.
// (클라이언트가 보낸 남은 시간·시계 값은 신뢰하지 않는다)

import { gradeAttempt, round2 } from './examGrading.ts';

export const MINUTE_MS = 60000;

export type TimeLimitState = {
  minutes: number;
  deadline_at: string | null;
  remaining_seconds: number | null;
  expired: boolean;
};

// 응시 기록의 제한시간 스냅샷(attempt)을 우선 사용하고, 없으면 시험 설정(exam)을 쓴다.
// 제한시간이 0이거나 없으면 시간 무제한(deadline 없음)으로 처리한다.
export function resolveTimeLimit(attempt: any, exam?: any): TimeLimitState {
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

// 제한시간이 끝난 응시는 저장된 답안만으로 서버에서 채점·마감한다.
// 이미 마감된 기록(status !== in_progress)은 다시 계산하지 않으므로
// 중복 호출/중복 자동 제출에도 점수와 기록이 달라지지 않는다.
export async function closeAttemptIfExpired(svc: any, { attempt, exam, questions }: any) {
  if (!attempt || attempt.status !== 'in_progress') return { attempt, closed: false };

  const limit = resolveTimeLimit(attempt, exam);
  if (!limit.expired) return { attempt, closed: false };

  const { items: answers } = await svc.entities.ExamAnswer.filter(
    { attempt_id: attempt.id },
    { limit: 500 }
  );
  const graded = gradeAttempt(questions || [], answers || []);

  const byNumber = new Map<number, any>();
  for (const a of answers || []) byNumber.set(Number(a.question_number), a);

  const updates = graded.rows
    .map((row: any) => {
      const saved = byNumber.get(row.question_number);
      if (!saved) return null;
      return {
        id: saved.id,
        selected_choice: row.selected_choice,
        is_correct: row.is_correct,
        points_earned: row.points_earned,
      };
    })
    .filter(Boolean);
  if (updates.length > 0) await svc.entities.ExamAnswer.bulkUpdate(updates);

  const now = new Date().toISOString();
  const reveal = exam ? exam.reveal_answers === true : false;
  const updated = await svc.entities.ExamAttempt.update(attempt.id, {
    status: 'graded',
    submitted_at: now,
    graded_at: now,
    question_count: graded.summary.question_count,
    answered_count: graded.summary.answered_count,
    correct_count: graded.summary.correct_count,
    wrong_count: graded.summary.wrong_count,
    unanswered_count: graded.summary.unanswered_count,
    total_score: round2(graded.summary.total_score),
    max_score: round2(graded.summary.max_score),
    score_percent: round2(graded.summary.score_percent),
    reveal_answers: reveal,
  });

  return { attempt: updated, closed: true };
}

// 신규 응시 기록에 저장할 제한시간 스냅샷.
export function buildTimeLimitFields(startedAt: string, durationMinutes: any) {
  const minutes = Number(durationMinutes) || 0;
  if (minutes <= 0) return { time_limit_minutes: 0, deadline_at: null };
  const startMs = Date.parse(startedAt);
  const base = Number.isFinite(startMs) ? startMs : Date.now();
  return {
    time_limit_minutes: minutes,
    deadline_at: new Date(base + minutes * MINUTE_MS).toISOString(),
  };
}