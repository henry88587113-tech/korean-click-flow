/**
 * 비회원 무료 체험 공용 규칙 — 서버 단일 원본.
 * 체험 방식: 실제 시험 문제지(웹진/PDF) + 정식 답안 패널로 그 시험의 전체 문항을 1회 응시.
 * - 채점은 정식 시험과 같은 gradeAttempt(정답 CSV = ExamQuestion)로만 수행한다.
 * - 정답 번호·해설은 어떤 응답에도 포함하지 않는다(reveal 항상 false).
 * - 정식 응시 기록(ExamAttempt·ExamAnswer)에는 아무것도 쓰지 않는다(체험 세션만).
 * 화면 문구는 src/lib/examTrial.js 를 사용한다.
 */
import { gradeAttempt, toSafeExam } from './examGrading.ts';

export const GUEST_OPTION_COUNT = 4;
// 같은 방문자가 하루에 새로 만들 수 있는 체험 세션 수(여러 시험 포함) — 대량 호출 방지
export const GUEST_DAILY_SESSION_LIMIT = 10;

/** 체험 대상: 공개된 일반 시험만(비공개·레벨테스트 제외) */
export function isTrialEligibleExam(exam: any): boolean {
  return Boolean(exam) && exam.status === 'published' && exam.is_level_test !== true;
}

/** 관리자가 공개 허용한 체험 설정인지 */
export function trialSetActive(set: any): boolean {
  return Boolean(set) && set.active === true;
}

/** 문제지(웹진 우선, 없으면 PDF)가 준비되었는지 */
export function examHasPaper(exam: any): boolean {
  return Boolean(exam) && Boolean(exam.webzine_url || exam.pdf_file_uri);
}

/**
 * 체험 가능 여부 판정 — 사유 코드를 함께 돌려 관리자·화면이 같은 기준을 쓴다.
 * no_questions: 정답 CSV(ExamQuestion)가 없어 채점할 수 없음
 */
export function trialAvailability(exam: any, set: any, questionCount: number) {
  if (!isTrialEligibleExam(exam)) return { available: false, reason: 'not_eligible' };
  if (!trialSetActive(set)) return { available: false, reason: 'trial_not_ready' };
  if (!examHasPaper(exam)) return { available: false, reason: 'no_paper' };
  if (!Number(questionCount)) return { available: false, reason: 'no_questions' };
  return { available: true, reason: null };
}

/** 제출 답안 정규화 — 문항 수만큼 1~4 정수만 허용(그 외 값·누락은 미응답 0) */
export function normalizeGuestSelections(input: any, questionCount: number) {
  const rows = Array.isArray(input) ? input : [];
  const total = Math.max(0, Number(questionCount) || 0);
  return Array.from({ length: total }, (_, i) => {
    const n = Number(rows[i]);
    return Number.isInteger(n) && n >= 1 && n <= GUEST_OPTION_COUNT ? n : 0;
  });
}

/** 익명 방문자 키 검증(개인정보 아님). 이상한 값으로 통계를 오염시키지 않는다. */
export function normalizeVisitorKey(value: any): string {
  const key = typeof value === 'string' ? value.trim() : '';
  if (key.length < 8 || key.length > 80) return '';
  return /^[A-Za-z0-9._-]+$/.test(key) ? key : '';
}

/** 한국 시간(KST) 기준 중복 제거 기준일 */
export function kstDayKey(date: Date = new Date()): string {
  const kst = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

/** 서버가 계산한 응시 종료 예정 시각(제한시간 0이면 null = 시간 무제한) */
export function deadlineFrom(startedAt: string, durationMinutes: number): string | null {
  const minutes = Number(durationMinutes) || 0;
  if (minutes <= 0) return null;
  const start = new Date(startedAt).getTime();
  if (!Number.isFinite(start)) return null;
  return new Date(start + minutes * 60 * 1000).toISOString();
}

/** 남은 시간(초). 제한시간이 없으면 null */
export function remainingSeconds(deadlineAt: string | null, now: number = Date.now()): number | null {
  if (!deadlineAt) return null;
  const end = new Date(deadlineAt).getTime();
  if (!Number.isFinite(end)) return null;
  return Math.max(0, Math.ceil((end - now) / 1000));
}

/** 정답 CSV 문항 합계 점수(관리자 화면·상태 응답용) */
export function totalPoints(questions: any[]): number {
  return (questions || []).reduce((sum, q) => sum + (Number(q?.points) || 0), 0);
}

/**
 * 체험 채점 결과 payload — 정식 시험 결과 화면(ExamResultView)과 같은 모양.
 * correct_choice·explanation 은 절대 포함하지 않는다.
 */
export function buildGuestResult({ session, exam, questions }: any) {
  const ordered = [...(questions || [])].sort(
    (a, b) => Number(a.question_number) - Number(b.question_number)
  );
  const stored = Array.isArray(session?.selections) ? session.selections : [];
  const answers = ordered.map((q: any, i: number) => ({
    question_number: Number(q.question_number),
    selected_choice: Number(stored[i]) || 0,
  }));
  const graded = gradeAttempt(ordered, answers);
  const completedAt = session?.completed_at || new Date().toISOString();

  return {
    guest: true,
    attempt: {
      id: session.id,
      exam_id: session.exam_id,
      exam_title: exam?.title || '',
      exam_version: Number(session.exam_version) || 1,
      status: 'graded',
      is_test_attempt: false,
      is_level_test: false,
      level_code: '',
      set_label: '',
      started_at: session.started_at,
      submitted_at: completedAt,
      graded_at: completedAt,
      ...graded.summary,
    },
    exam: toSafeExam(exam),
    exam_version: Number(session.exam_version) || 1,
    reveal_answers: false,
    summary: graded.summary,
    area_stats: [],
    rows: graded.rows.map((r: any) => ({
      question_number: r.question_number,
      selected_choice: r.selected_choice,
      is_correct: r.is_correct,
      points_earned: r.points_earned,
      max_points: r.max_points,
      area: '',
    })),
  };
}