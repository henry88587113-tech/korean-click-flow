/**
 * certificate2027.js — 🎓 2027 코리언클릭 1년 수료증 (순수 로직 · 브라우저/노드 공용)
 *
 * 성헌님 확정 정책
 *   · 발급 대상: "2027 정식 학생 승인" 학생만. (일반/외부 학생은 잠금 + 발급 문의 안내)
 *   · 발급 조건 (모두 + 승인 필수):
 *       ① 12개월 학습 — 시작일 기준 12개월 도달(D+365 이상) 또는 관리자 예외 승인
 *       ② 종합 레벨 시험 통과 (60점 이상)
 *       ③ 주 3회 자동 코스 성실 이행 — 시작일부터 오늘까지 약속 요일 대비 코스 완주율 70% 이상 (수치·게이지 표시)
 *   · 고유 번호 KC-CERT-2027-XXXX · 가짜 직인·서명 없음(직인 자리 "(인)" 공란)
 */
import { EXAM_PASS_SCORE, gradeForScore } from "./levelExam.js";
import { aggregateLog, addDays, addMonths, daysBetween, hashSeed, kstDay } from "./autoStudy.js";
import { summarizeExams } from "./studentIdCard.js";

export const CERT_COLLECTION = "kcc_2027_certificates";
export const CERT_PREFIX = "KC-CERT-2027-";
export const CERT_CONDITIONS = {
  monthsRequired: 12,
  passScore: EXAM_PASS_SCORE, // 60점
  attendanceRatePct: 70, // 약속 요일 대비 자동 코스 완주율 70% 이상
};

export function isValidCertificateNumber(code) {
  return /^KC-CERT-2027-\d{4}$/.test(String(code || "").trim().toUpperCase());
}

export function normalizeCertificateNumber(code) {
  const s = String(code || "").trim().toUpperCase();
  const m = /^KC-CERT-2027-(\d{4})$/.exec(s);
  return m ? `KC-CERT-2027-${m[1]}` : s;
}

/** 고유 번호 후보 — uid 해시 4자리(1000~9999). 충돌 시 attempt 를 올린다(서비스에서 getDoc 확인) */
export function candidateCertificateNumber(uid, attempt = 0) {
  const h = hashSeed(`kccert2027|${uid || "guest"}|${Number(attempt) || 0}`);
  return `${CERT_PREFIX}${1000 + (h % 9000)}`;
}

function dowOfDateKey(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ""));
  if (!m) return -1;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
}

/**
 * 시작일 ~ 오늘(KST)까지 "약속한 학습 요일" 수와, 그 중 '오늘의 15분 코스'를 3단계 모두 마친 날 수.
 * @returns {{hasSchedule:boolean, expected:number, done:number, ratePct:number, met:boolean, requiredPct:number}}
 */
export function computeAttendance({ schedule = null, log = null, nowMs = Date.now() } = {}) {
  const requiredPct = CERT_CONDITIONS.attendanceRatePct;
  const empty = { hasSchedule: false, expected: 0, done: 0, ratePct: 0, met: false, requiredPct, studyDays: 0, courses: 0 };
  if (!schedule || !schedule.start_date || !Array.isArray(schedule.days) || !schedule.days.length) return empty;
  const days = [...new Set(schedule.days.map(Number).filter((d) => d >= 0 && d <= 6))];
  if (!days.length) return empty;
  const entries = Array.isArray(log) ? log : (Array.isArray(log?.entries) ? log.entries : []);
  const agg = log && log.days ? log : aggregateLog(entries, schedule.start_date);
  const start = schedule.start_date;
  const today = kstDay(nowMs);
  if (start > today) return empty;
  let expected = 0;
  let done = 0;
  let cursor = start;
  let guard = 0;
  while (cursor <= today && guard < 3000) {
    guard += 1;
    if (days.includes(dowOfDateKey(cursor))) {
      expected += 1;
      if (agg.days && agg.days[cursor] && agg.days[cursor].courseCompleted) done += 1;
    }
    cursor = addDays(cursor, 1);
  }
  const ratePct = expected > 0 ? Math.round((done / expected) * 100) : 0;
  return {
    hasSchedule: true,
    expected,
    done,
    ratePct,
    met: expected >= 1 && ratePct >= requiredPct,
    requiredPct,
    studyDays: Number(agg?.totals?.studyDays) || 0,
    courses: Number(agg?.totals?.courses) || 0,
  };
}

/** ① 12개월 학습 — 시작일 기준 D+365(12개월) 도달 여부 (관리자 예외 지원) */
export function computeTwelveMonths({ schedule = null, log = null, nowMs = Date.now(), exception = false } = {}) {
  const entries = Array.isArray(log) ? log : (Array.isArray(log?.entries) ? log.entries : []);
  const earliest = entries.length ? entries.map((e) => String(e.date || "")).filter(Boolean).sort()[0] || "" : "";
  const start = String((schedule && schedule.start_date) || (log && log.start_date) || earliest || "");
  const today = kstDay(nowMs);
  if (!start) {
    return { hasStart: false, startDate: "", targetDate: "", today, dayIndex: 0, totalDays: 365, remainingDays: 365, progressPct: 0, reached: false, exception: exception === true, met: exception === true };
  }
  const targetDate = addMonths(start, CERT_CONDITIONS.monthsRequired);
  const totalDays = Math.max(1, daysBetween(start, targetDate));
  const dayIndex = Math.max(0, daysBetween(start, today));
  const reached = today >= targetDate || dayIndex >= 365;
  const remainingDays = reached ? 0 : Math.max(0, daysBetween(today, targetDate));
  const progressPct = Math.max(0, Math.min(100, Math.round((dayIndex / totalDays) * 100)));
  return {
    hasStart: true,
    startDate: start,
    targetDate,
    today,
    dayIndex,
    totalDays,
    remainingDays,
    progressPct,
    reached,
    exception: exception === true,
    met: exception === true || reached,
  };
}

/**
 * 1년 수료증 발급 자격 분석.
 * @param {object} args { approved, examResults, log, schedule, nowMs, exception }
 */
export function analyzeCertificateEligibility({
  approved = false,
  examResults = [],
  log = null,
  schedule = null,
  nowMs = Date.now(),
  exception = false,
} = {}) {
  const exam = summarizeExams(examResults);
  const months = computeTwelveMonths({ schedule, log, nowMs, exception });
  const attendance = computeAttendance({ schedule, log, nowMs });
  const passScore = CERT_CONDITIONS.passScore;

  const cMonths = {
    id: "months",
    met: months.met,
    current: months.dayIndex,
    required: 365,
    progressPct: months.exception ? 100 : months.progressPct,
    remainingDays: months.remainingDays,
    startDate: months.startDate,
    targetDate: months.targetDate,
    reached: months.reached,
    exception: months.exception,
  };
  const cExam = {
    id: "exam",
    met: exam.passed,
    current: exam.bestScore,
    required: passScore,
    progressPct: exam.hasAttempt ? Math.max(0, Math.min(100, Math.round((exam.bestScore / passScore) * 100))) : 0,
    remaining: exam.hasAttempt ? Math.max(0, passScore - exam.bestScore) : passScore,
    hasAttempt: exam.hasAttempt,
  };
  const cAttendance = {
    id: "attendance",
    met: attendance.met,
    current: attendance.done,
    expected: attendance.expected,
    ratePct: attendance.ratePct,
    requiredPct: attendance.requiredPct,
    progressPct: Math.max(0, Math.min(100, Math.round((attendance.ratePct / attendance.requiredPct) * 100))),
    hasSchedule: attendance.hasSchedule,
  };
  const cApproval = { id: "approval", met: approved === true };

  const conditions = [cApproval, cMonths, cExam, cAttendance];
  const eligible = approved === true && cMonths.met && cExam.met && cAttendance.met;
  const best = exam.bestResult;
  const grade = gradeForScore(exam.hasAttempt ? exam.bestScore : 0);
  return {
    approved: approved === true,
    exam,
    months,
    attendance,
    conditions,
    eligible,
    level: (schedule && schedule.level) || (best && best.level) || "beginner",
    grade,
    gradeBand: exam.hasAttempt ? grade : null,
  };
}

/** KST 날짜 라벨 */
export function certDateLabel(iso) {
  if (!iso) return "—";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "—";
  return kstDay(ms);
}

/** 카드 표시용 등급 — "K4 중급" */
export function certGradeText(cert) {
  const id = String(cert?.grade || "K1").trim();
  const label = String(cert?.grade_label || "").trim();
  return label ? `${id} ${label}` : id;
}

/** 수료증 문서 정규화 */
export function normalizeCertificate(raw, id = "") {
  if (!raw || typeof raw !== "object") return null;
  const certNo = normalizeCertificateNumber(raw.cert_no || id);
  if (!certNo) return null;
  return {
    id: id || certNo,
    cert_no: certNo,
    owner_user_id: String(raw.owner_user_id || ""),
    holder_name: String(raw.holder_name || "").trim() || "Student",
    grade: String(raw.grade || "K1"),
    grade_label: String(raw.grade_label || ""),
    score100: Number(raw.score100) || 0,
    level: raw.level === "intermediate" ? "intermediate" : "beginner",
    issued_at: String(raw.issued_at || ""),
    status: raw.status === "revoked" ? "revoked" : "active",
    auto: raw.auto !== false,
    manual: !!raw.manual,
    exception: raw.exception === true,
    attendance_rate_pct: Number(raw.attendance_rate_pct) || 0,
    completed_courses: Number(raw.completed_courses) || 0,
    study_days: Number(raw.study_days) || 0,
    exam_result_id: String(raw.exam_result_id || ""),
    revoked_at: String(raw.revoked_at || ""),
    revocation_reason: String(raw.revocation_reason || ""),
    created_at: String(raw.created_at || raw.issued_at || ""),
  };
}
