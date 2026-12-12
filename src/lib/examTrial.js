// 비회원 무료 체험 — 화면용 규칙/문구.
// 체험은 그 시험의 실제 문제지(웹진/PDF)와 정식 답안 패널로 1회 응시하며, 채점은 서버에서만 한다.
// 서버 규칙(base44/shared/examTrial.ts)과 사유 코드를 동일하게 유지한다.

const PENDING_KEY = "malmoonclick_exam_trial_pending";
const ANSWERS_PREFIX = "malmoonclick_guest_answers_";
const PENDING_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const TRIAL_ERROR_MESSAGES = {
  not_eligible: "무료 체험 대상이 아닌 시험입니다.",
  trial_not_ready: "이 시험은 아직 무료 체험 준비 중입니다.",
  no_paper: "시험 문제지가 아직 등록되지 않았습니다.",
  no_questions: "시험 문항·정답 정보가 아직 등록되지 않았습니다.",
  rate_limited: "오늘은 무료 체험을 모두 사용했습니다. 내일 다시 시도해 주세요.",
  error: "체험을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
};

export function trialErrorMessage(code, fallback) {
  return TRIAL_ERROR_MESSAGES[code] || fallback || TRIAL_ERROR_MESSAGES.error;
}

export function trialPath(examId) {
  return `/korean-exams/${examId}/trial`;
}

/** 응시 중 답안 임시 보관(새로고침 복구용, 개인정보 아님). 제출하면 지운다. */
export function readGuestAnswers(sessionId) {
  if (typeof window === "undefined" || !sessionId) return [];
  try {
    const raw = window.localStorage.getItem(`${ANSWERS_PREFIX}${sessionId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return [];
    return Object.entries(parsed)
      .map(([number, choice]) => ({
        question_number: Number(number),
        selected_choice: Number(choice),
      }))
      .filter((a) => a.question_number >= 1 && a.selected_choice >= 1);
  } catch {
    return [];
  }
}

export function writeGuestAnswers(sessionId, answers) {
  if (typeof window === "undefined" || !sessionId) return;
  try {
    window.localStorage.setItem(`${ANSWERS_PREFIX}${sessionId}`, JSON.stringify(answers || {}));
  } catch {
    /* 저장소를 쓸 수 없으면 임시 보관만 생략한다. */
  }
}

export function clearGuestAnswers(sessionId) {
  if (typeof window === "undefined" || !sessionId) return;
  try {
    window.localStorage.removeItem(`${ANSWERS_PREFIX}${sessionId}`);
  } catch {
    /* 무시 */
  }
}

/** 가입/로그인으로 넘어가기 전, 나중에 전환을 집계할 수 있게 남기는 표시(개인정보 아님) */
export function markPendingTrialSignup({ examId, visitorKey }) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      PENDING_KEY,
      JSON.stringify({ examId: examId || "", visitorKey: visitorKey || "", at: Date.now() })
    );
  } catch {
    /* 저장소를 쓸 수 없으면 전환 집계만 생략한다. */
  }
}

export function readPendingTrialSignup() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.visitorKey) return null;
    if (Date.now() - Number(parsed.at || 0) > PENDING_TTL_MS) {
      window.localStorage.removeItem(PENDING_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingTrialSignup() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(PENDING_KEY);
  } catch {
    /* 무시 */
  }
}

export function trialResultComment(scorePercent) {
  if (scorePercent >= 80) return "아주 좋아요! 이 난이도를 계속 연습해 보세요.";
  if (scorePercent >= 40) return "기본기가 탄탄해요. 조금만 더 연습하면 좋아집니다.";
  return "괜찮아요. 게임으로 기초부터 차근차근 익혀 보세요.";
}