/**
 * studentIdCard.js — 🪪 2027 코리언클릭 자동 학습 학생증 (순수 로직 · 브라우저/노드 공용)
 *
 * 성헌님 확정 원칙: "시험에 통과 + 부지런히 공부한 학생만 학생증 자동 발급!"
 *   조건 ① 레벨 종합 시험 통과 — 종합 60점 이상 (K3 초중급 이상)
 *   조건 ② 최근 7일 동안 오늘의 15분 자동 코스 완주 3일 이상
 *   → 둘 다 채우면 #/my-student-id 또는 시험 결과 화면에서 자동 발급(고유 번호 KC-ID-2027-XXXX).
 *   → 미달 학생은 잠금 + 남은 조건 게이지를 보여 준다.
 *
 * 카드에는 가짜 직인·서명을 넣지 않는다: 직인 자리는 "(인)" 으로 비워 두거나
 * 깔끔한 인증 마크("✔ VERIFIED 2027")만 표기한다.
 */
import { GRADE_BANDS, EXAM_PASS_SCORE, gradeForScore } from "./levelExam.js";
import { aggregateLog, addDays, hashSeed, kstDay } from "./autoStudy.js";

export const STUDENT_ID_COLLECTION = "student_id_cards";
export const STUDENT_ID_PREFIX = "KC-ID-2027-";
export const ID_CONDITIONS = {
  passScore: EXAM_PASS_SCORE, // 60점
  recentWindowDays: 7,
  recentCoursesRequired: 3, // 최근 7일 안에 '오늘의 15분 코스' 완주 3일
};

/** 학생증 번호 모양 검증 — KC-ID-2027-0000 형식 */
export function isValidCardNumber(code) {
  return /^KC-ID-2027-\d{4}$/.test(String(code || "").trim().toUpperCase());
}

export function normalizeCardNumber(code) {
  const s = String(code || "").trim().toUpperCase();
  const m = /^KC-ID-2027-(\d{4})$/.exec(s);
  return m ? `KC-ID-2027-${m[1]}` : s;
}

/**
 * 고유 번호 후보 만들기 — uid 해시로 4자리 숫자(1000~9999).
 * 같은 번호가 이미 쓰이면 attempt 를 올려 다음 번호를 고른다(서비스에서 getDoc 로 확인).
 */
export function candidateCardNumber(uid, attempt = 0) {
  const h = hashSeed(`kcid2027|${uid || "guest"}|${Number(attempt) || 0}`);
  const n = 1000 + (h % 9000);
  return `${STUDENT_ID_PREFIX}${n}`;
}

/* ───────────── 발급 조건 계산 ───────────── */

/** 최근 N일(오늘 포함, KST) 동안 '오늘의 15분 코스'를 3단계 모두 마친 날 수 */
export function countRecentCourses(logEntries, { nowMs = Date.now(), days = ID_CONDITIONS.recentWindowDays } = {}) {
  const today = kstDay(nowMs);
  const start = addDays(today, -(days - 1));
  const agg = aggregateLog(Array.isArray(logEntries) ? logEntries : [], "");
  const keys = agg.dateKeys.filter((k) => k >= start && k <= today && agg.days[k] && agg.days[k].courseCompleted);
  return { count: keys.length, dates: keys, windowStart: start, windowEnd: today };
}

/**
 * 시험 결과 배열 → 최고 점수·최근 점수·통과 여부
 * examResults: [{ score100, grade, grade_label, passed, finished_at }] (최신순이 아니어도 됨)
 */
export function summarizeExams(examResults) {
  const list = (Array.isArray(examResults) ? examResults : []).filter(Boolean);
  if (!list.length) {
    return { hasAttempt: false, count: 0, bestScore: null, latestScore: null, latestGrade: null, passed: false, bestResult: null, latestResult: null };
  }
  const sorted = [...list].sort((a, b) => String(b.finished_at || b.created_at || "").localeCompare(String(a.finished_at || a.created_at || "")));
  const latest = sorted[0];
  const best = [...sorted].sort((a, b) => (Number(b.score100) || 0) - (Number(a.score100) || 0))[0];
  const bestScore = Math.max(0, Math.min(100, Number(best.score100) || 0));
  const latestScore = Math.max(0, Math.min(100, Number(latest.score100) || 0));
  const g = gradeForScore(bestScore);
  return {
    hasAttempt: true,
    count: list.length,
    bestScore,
    latestScore,
    latestGrade: { id: latest.grade || g.id, label: latest.grade_label || gradeForScore(latestScore).label },
    bestGrade: { id: best.grade || g.id, label: best.grade_label || g.label },
    passed: bestScore >= ID_CONDITIONS.passScore,
    bestResult: best,
    latestResult: latest,
  };
}

/**
 * 학생증 발급 자격 분석 — 잠금 사유와 남은 조건 게이지까지 돌려준다.
 * @param {object} args { examResults, log:{entries}, schedule, nowMs }
 */
export function analyzeEligibility({ examResults = [], log = null, schedule = null, nowMs = Date.now(), approved } = {}) {
  // 3단계: 학생증은 2027 정식 승인 학생 안에서만 자동 발급.
  //   approved === false → 잠금 / undefined(구 테스트·레거시 호출) → 기존 조건만으로 판정
  const approvalMet = approved !== false;
  const entries = Array.isArray(log) ? log : (Array.isArray(log?.entries) ? log.entries : []);
  const exam = summarizeExams(examResults);
  const recent = countRecentCourses(entries, { nowMs });
  const need = ID_CONDITIONS.recentCoursesRequired;
  const passScore = ID_CONDITIONS.passScore;

  const examProgressPct = exam.hasAttempt ? Math.max(0, Math.min(100, Math.round((exam.bestScore / passScore) * 100))) : 0;
  const studyProgressPct = Math.max(0, Math.min(100, Math.round((recent.count / need) * 100)));

  const c1 = {
    id: "exam",
    met: exam.passed,
    current: exam.bestScore,
    required: passScore,
    progressPct: examProgressPct,
    remaining: exam.hasAttempt ? Math.max(0, passScore - exam.bestScore) : passScore,
    hasAttempt: exam.hasAttempt,
  };
  const c2 = {
    id: "study",
    met: recent.count >= need,
    current: recent.count,
    required: need,
    progressPct: studyProgressPct,
    remaining: Math.max(0, need - recent.count),
    windowStart: recent.windowStart,
    windowEnd: recent.windowEnd,
  };

  const cApproval = { id: "approval", met: approvalMet, required: true };

  return {
    exam,
    approval: approvalMet,
    study: { recentCourses: recent.count, required: need, windowDays: ID_CONDITIONS.recentWindowDays, windowStart: recent.windowStart, windowEnd: recent.windowEnd, dates: recent.dates },
    conditions: [c1, c2, cApproval],
    eligible: approvalMet && c1.met && c2.met,
    level: schedule?.level || exam.bestResult?.level || "beginner",
    gradeBand: GRADE_BANDS.find((b) => (exam.bestResult?.grade || "") === b.id) || null,
  };
}

/* ───────────── 표시용 ───────────── */

/** 카드에 표시할 이름 — 프로필 닉네임 → 영문 이름 → 계정 이름 → 이메일 앞부분 */
export function holderNameOf({ profile = null, user = null } = {}) {
  const cand = [
    profile?.nickname,
    profile?.english_name,
    user?.full_name,
    user?.display_name,
    user?.name,
    user?.email ? String(user.email).split("@")[0] : "",
  ];
  for (const c of cand) {
    const s = String(c || "").trim();
    if (s && s !== user?.email) return s.slice(0, 24);
  }
  return "Student";
}

function pad2(n) {
  return (n < 10 ? "0" : "") + n;
}

/** KST 날짜 YYYY-MM-DD */
export function kstDateLabel(iso) {
  if (!iso) return "—";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "—";
  return kstDay(ms);
}

/** 만료일 — 발급일 + 1년 (KST 기준 연도만 더한다) */
export function expiresAtOf(issuedAt) {
  const ms = Date.parse(issuedAt || "");
  if (!Number.isFinite(ms)) return "";
  const base = kstDay(ms); // YYYY-MM-DD
  const y = Number(base.slice(0, 4)) + 1;
  const md = base.slice(5);
  return `${y}-${md}`;
}

/** 등급 표시 — "K3 초중급" */
export function gradeTextOf(card) {
  const id = String(card?.grade || "").trim();
  const band = GRADE_BANDS.find((b) => b.id === id);
  const label = card?.grade_label || (band ? band.label : "");
  return label ? `${id} ${label}`.trim() : id || "K1";
}

/** 카드 문서 정규화(없으면 null) */
export function normalizeCard(raw, id = "") {
  if (!raw || typeof raw !== "object") return null;
  const cardNo = normalizeCardNumber(raw.card_no || id);
  if (!cardNo) return null;
  return {
    id: id || cardNo,
    card_no: cardNo,
    owner_user_id: String(raw.owner_user_id || ""),
    holder_name: String(raw.holder_name || "").trim() || "Student",
    grade: String(raw.grade || "K1"),
    grade_label: String(raw.grade_label || ""),
    score100: Number(raw.score100) || 0,
    level: raw.level === "intermediate" ? "intermediate" : "beginner",
    issued_at: String(raw.issued_at || ""),
    expires_at: String(raw.expires_at || ""),
    status: raw.status === "revoked" ? "revoked" : "active",
    auto: raw.auto !== false,
    manual: !!raw.manual,
    revoked_at: String(raw.revoked_at || ""),
    revocation_reason: String(raw.revocation_reason || ""),
    exam_result_id: String(raw.exam_result_id || ""),
    created_at: String(raw.created_at || raw.issued_at || ""),
  };
}

export { pad2 };
