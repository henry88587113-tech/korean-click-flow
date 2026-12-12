/**
 * 한국어 시험 채점 공통 로직 테스트(base44/shared/examGrading.ts).
 * - 서버 채점 규칙(정답/오답/미응답 0점, 배점 합산, 버전별 문항)을 고정한다.
 * - 정답·해설은 reveal=false일 때 응답에서 완전히 제거되는지 확인한다.
 */
import { describe, it, expect } from "vitest";

const { gradeAttempt, buildResultPayload } = await import(
  /* @vite-ignore */ "../../base44/shared/examGrading.ts"
);

const questions = Array.from({ length: 20 }, (_, i) => {
  const n = i + 1;
  return {
    question_number: n,
    question_id: `Q${String(n).padStart(2, "0")}`,
    correct_choice: ((n - 1) % 4) + 1,
    points: 5,
    explanation: `${n}번 해설`,
  };
});

const answersFor = (numbers) =>
  numbers.map((n) => ({ question_number: n, selected_choice: ((n - 1) % 4) + 1 }));

const wrongFor = (numbers) =>
  numbers.map((n) => {
    const c = ((n - 1) % 4) + 1;
    return { question_number: n, selected_choice: c === 4 ? 1 : c + 1 };
  });

describe("gradeAttempt", () => {
  it("20문항 전부 정답이면 100점", () => {
    const all = Array.from({ length: 20 }, (_, i) => i + 1);
    const { summary } = gradeAttempt(questions, answersFor(all));
    expect(summary.total_score).toBe(100);
    expect(summary.max_score).toBe(100);
    expect(summary.score_percent).toBe(100);
    expect(summary.correct_count).toBe(20);
    expect(summary.wrong_count).toBe(0);
    expect(summary.unanswered_count).toBe(0);
  });

  it("전부 오답이면 0점", () => {
    const all = Array.from({ length: 20 }, (_, i) => i + 1);
    const { summary } = gradeAttempt(questions, wrongFor(all));
    expect(summary.total_score).toBe(0);
    expect(summary.correct_count).toBe(0);
    expect(summary.wrong_count).toBe(20);
    expect(summary.answered_count).toBe(20);
    expect(summary.unanswered_count).toBe(0);
  });

  it("일부 오답 + 미응답이면 문항별 정오답과 점수가 정확하다", () => {
    const correct = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const wrong = [11, 12, 13, 14, 15];
    const answers = [...answersFor(correct), ...wrongFor(wrong)];
    const { summary, rows } = gradeAttempt(questions, answers);

    expect(summary.answered_count).toBe(15);
    expect(summary.correct_count).toBe(10);
    expect(summary.wrong_count).toBe(5);
    expect(summary.unanswered_count).toBe(5);
    expect(summary.total_score).toBe(50);
    expect(summary.accuracy_percent).toBe(50);

    const unanswered = rows.filter((r) => r.selected_choice === 0);
    expect(unanswered).toHaveLength(5);
    unanswered.forEach((r) => {
      expect(r.is_correct).toBe(false);
      expect(r.points_earned).toBe(0);
    });
  });

  it("문항 일부만 응답해도 최대 점수는 전체 배점 합계다", () => {
    const { summary } = gradeAttempt(questions, answersFor([1]));
    expect(summary.max_score).toBe(100);
    expect(summary.total_score).toBe(5);
    expect(summary.score_percent).toBe(5);
  });
});

describe("buildResultPayload", () => {
  const attempt = {
    id: "attempt-1",
    exam_id: "exam-1",
    exam_title: "테스트 시험",
    exam_version: 1,
    status: "graded",
    started_at: "2026-11-01T00:00:00.000Z",
    question_count: 20,
    total_score: 100,
    max_score: 100,
    score_percent: 100,
  };

  it("정답 비공개(reveal=false)면 정답·해설을 응답에 포함하지 않는다", () => {
    const all = Array.from({ length: 20 }, (_, i) => i + 1);
    const payload = buildResultPayload({
      attempt,
      exam: { id: "exam-1", title: "테스트 시험", reveal_answers: false },
      questions,
      answers: answersFor(all),
      reveal: false,
    });
    expect(payload.reveal_answers).toBe(false);
    payload.rows.forEach((row) => {
      expect("correct_choice" in row).toBe(false);
      expect("explanation" in row).toBe(false);
    });
    expect(payload.summary.total_score).toBe(100);
  });

  it("정답 공개(reveal=true)면 정답·해설을 함께 내려준다", () => {
    const payload = buildResultPayload({
      attempt,
      exam: { id: "exam-1", title: "테스트 시험", reveal_answers: true },
      questions,
      answers: answersFor([1]),
      reveal: true,
    });
    expect(payload.reveal_answers).toBe(true);
    expect(payload.rows[0].correct_choice).toBe(1);
    expect(payload.rows[0].explanation).toBe("1번 해설");
    expect(payload.rows[1].correct_choice).toBe(2);
  });
});