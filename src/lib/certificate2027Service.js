/**
 * certificate2027Service.js — 🎓 2027 코리언클릭 1년 수료증 저장소 (Firestore · 기존 규칙 통과 · 0원)
 *
 * 컬렉션 kcc_2027_certificates/{KC-CERT-2027-XXXX}
 *   { owner_user_id, cert_no, holder_name, grade, grade_label, score100, level, issued_at,
 *     status:'active'|'revoked', auto, manual, exception, attendance_rate_pct, completed_courses,
 *     study_days, exam_result_id, created_at, revoked_at?, revocation_reason? }
 *   · 문서 id = 고유 번호. 읽기 공개(진위 확인 페이지) · 만들기=로그인 사용자 · 수정=관리자 또는 소유자(mine()).
 *   · 발급은 2027 정식 승인 학생 + 조건 3가지(12개월·시험 60점+·성실 이행 70%)를 모두 채운 경우에만 자동.
 *   · 회수(revoked)된 수료증은 자동으로 다시 만들지 않는다(관리자만 복구/재발급).
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { holderNameOf, normalizeCardNumber, normalizeCard } from "./studentIdCard.js";
import { gradeForScore } from "./levelExam.js";
import { adminLoadExamResults, loadMyExamResults } from "./levelExamService.js";
import { adminLoadStudyProgress, loadMyLearningLog, loadMyStudySchedule } from "./autoStudyService.js";
import { loadMyApproval2027, loadMyApprovalDoc } from "./approval2027Service.js";
import {
  CERT_COLLECTION,
  analyzeCertificateEligibility,
  candidateCertificateNumber,
  normalizeCertificate,
  normalizeCertificateNumber,
} from "./certificate2027.js";

export const CERT_2027_CERTIFICATES = CERT_COLLECTION;

function nowIso() {
  return new Date().toISOString();
}

function normalizeList(snap) {
  return (snap?.docs || [])
    .map((d) => normalizeCertificate(d.data(), d.id))
    .filter(Boolean)
    .sort((a, b) => String(b.issued_at || b.created_at).localeCompare(String(a.issued_at || a.created_at)));
}

/** 내 1년 수료증 (활성 우선, 없으면 회수 문서라도) */
export async function getMyCertificate2027(uid) {
  if (!uid) return null;
  try {
    const snap = await getDocs(query(collection(db, CERT_COLLECTION), where("owner_user_id", "==", String(uid))));
    const list = normalizeList(snap);
    if (!list.length) return null;
    return list.find((c) => c.status === "active") || list[0];
  } catch (e) {
    return null;
  }
}

/** 진위 확인용 — 고유 번호로 한 장 읽기(공개) */
export async function getCertificate2027ByCode(code) {
  const certNo = normalizeCertificateNumber(code);
  if (!certNo) return null;
  try {
    const snap = await getDoc(doc(db, CERT_COLLECTION, certNo));
    if (!snap.exists()) return null;
    return normalizeCertificate(snap.data(), snap.id);
  } catch (e) {
    return null;
  }
}

/** 내 수료증 자격(승인 + 3조건) + 카드 */
export async function loadMyCertificateEligibility2027(uid, { email = "", nowMs = Date.now() } = {}) {
  const approval = await loadMyApproval2027(uid, email);
  const [schedule, examResults] = await Promise.all([
    loadMyStudySchedule(uid),
    loadMyExamResults(uid),
  ]);
  const log = await loadMyLearningLog(uid, { startDate: (schedule && schedule.start_date) || "" });
  const eligibility = analyzeCertificateEligibility({
    approved: approval.approved,
    examResults,
    log,
    schedule,
    nowMs,
    exception: approval.cert_exception === true,
  });
  return { approval, eligibility, examResults, schedule, log };
}

async function pickFreeCertNumber(uid) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const num = candidateCertificateNumber(uid, attempt);
    try {
      const snap = await getDoc(doc(db, CERT_COLLECTION, num));
      if (!snap.exists()) return { certNo: num, existing: null };
      const owner = String((snap.data() || {}).owner_user_id || "");
      if (owner === String(uid)) return { certNo: num, existing: normalizeCertificate(snap.data(), num) };
    } catch (e) {
      return { certNo: num, existing: null };
    }
  }
  return { certNo: null, existing: null };
}

/**
 * 조건을 채운 2027 정식 승인 학생이면 1년 수료증을 자동 발급한다(이미 있으면 그대로).
 * @returns {{ cert, eligibility, approval, issued:boolean, already?:boolean, locked?:boolean, needsApproval?:boolean, revoked?:boolean, error?:string }}
 */
export async function ensureCertificate2027(uid, { nowMs = Date.now(), user = null, profile = null } = {}) {
  if (!uid) return { cert: null, eligibility: null, approval: null, issued: false, error: "no_uid" };
  const { approval, eligibility } = await loadMyCertificateEligibility2027(uid, { email: user?.email || "", nowMs });
  const existing = await getMyCertificate2027(uid);
  if (existing) {
    if (existing.status === "revoked") return { cert: existing, eligibility, approval, issued: false, revoked: true };
    return { cert: existing, eligibility, approval, issued: false, already: true };
  }
  if (!approval.approved) return { cert: null, eligibility, approval, issued: false, locked: true, needsApproval: true };
  if (!eligibility.eligible) return { cert: null, eligibility, approval, issued: false, locked: true };

  const { certNo, existing: occupied } = await pickFreeCertNumber(uid);
  if (occupied) return { cert: occupied, eligibility, approval, issued: false, already: true };
  if (!certNo) return { cert: null, eligibility, approval, issued: false, error: "no_number" };

  const best = eligibility.exam.bestResult;
  const score100 = eligibility.exam.bestScore;
  const grade = gradeForScore(score100);
  const issuedAt = nowIso();
  const payload = {
    owner_user_id: String(uid),
    cert_no: certNo,
    holder_name: holderNameOf({ profile, user }),
    grade: grade.id,
    grade_label: grade.label,
    score100,
    level: eligibility.level,
    issued_at: issuedAt,
    status: "active",
    auto: true,
    manual: false,
    exception: eligibility.months.exception === true,
    attendance_rate_pct: eligibility.attendance.ratePct,
    completed_courses: eligibility.attendance.courses,
    study_days: eligibility.attendance.studyDays,
    exam_result_id: String(best?.id || ""),
    created_at: issuedAt,
  };
  try {
    await setDoc(doc(db, CERT_COLLECTION, certNo), payload);
    return { cert: normalizeCertificate(payload, certNo), eligibility, approval, issued: true };
  } catch (e) {
    return { cert: null, eligibility, approval, issued: false, error: String(e?.code || e?.message || "issue_failed") };
  }
}

/** 카드에 표시할 이름 바꾸기(본인 수료증) */
export async function updateCertificateHolder(code, holderName) {
  const certNo = normalizeCertificateNumber(code);
  const name = String(holderName || "").trim().slice(0, 24);
  if (!certNo || !name) return { ok: false, error: "invalid" };
  try {
    await updateDoc(doc(db, CERT_COLLECTION, certNo), { holder_name: name, updated_at: nowIso() });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e?.code || e?.message || "update_failed") };
  }
}

/* ───────────── 관리자 ───────────── */

export async function adminListCertificates2027() {
  try {
    const snap = await getDocs(collection(db, CERT_COLLECTION));
    return normalizeList(snap);
  } catch (e) {
    return [];
  }
}

/** 관리자 예외 발급(조건과 무관하게 발급하되 manual:true · exception:true 로 남긴다) */
export async function adminIssueCertificate2027({ uid, holderName, score100 = 0, level = "beginner", exception = true } = {}) {
  if (!uid) return { ok: false, error: "no_uid" };
  const { certNo, existing } = await pickFreeCertNumber(uid);
  if (existing && existing.status === "active") return { ok: false, error: "already_exists", cert: existing };
  if (!certNo) return { ok: false, error: "no_number" };
  const score = Math.max(0, Math.min(100, Number(score100) || 0));
  const grade = gradeForScore(score);
  const issuedAt = nowIso();
  const payload = {
    owner_user_id: String(uid),
    cert_no: certNo,
    holder_name: String(holderName || "").trim().slice(0, 24) || "Student",
    grade: grade.id,
    grade_label: grade.label,
    score100: score,
    level: level === "intermediate" ? "intermediate" : "beginner",
    issued_at: issuedAt,
    status: "active",
    auto: false,
    manual: true,
    exception: exception === true,
    attendance_rate_pct: 0,
    completed_courses: 0,
    study_days: 0,
    exam_result_id: "",
    created_at: issuedAt,
  };
  try {
    if (existing && existing.status === "revoked") {
      await updateDoc(doc(db, CERT_COLLECTION, certNo), { ...payload, revised_at: nowIso() });
    } else {
      await setDoc(doc(db, CERT_COLLECTION, certNo), payload);
    }
    return { ok: true, cert: normalizeCertificate(payload, certNo) };
  } catch (e) {
    return { ok: false, error: String(e?.code || e?.message || "issue_failed") };
  }
}

export async function adminRevokeCertificate2027(code, { reason = "", by = "" } = {}) {
  const certNo = normalizeCertificateNumber(code);
  if (!certNo) return { ok: false, error: "invalid" };
  try {
    await updateDoc(doc(db, CERT_COLLECTION, certNo), {
      status: "revoked",
      revoked_at: nowIso(),
      revoked_by: String(by || ""),
      revocation_reason: String(reason || "").slice(0, 200),
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e?.code || e?.message || "revoke_failed") };
  }
}

export async function adminRestoreCertificate2027(code) {
  const certNo = normalizeCertificateNumber(code);
  if (!certNo) return { ok: false, error: "invalid" };
  try {
    await updateDoc(doc(db, CERT_COLLECTION, certNo), {
      status: "active",
      restored_at: nowIso(),
      revoked_at: "",
      revocation_reason: "",
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e?.code || e?.message || "restore_failed") };
  }
}

/** 관리자: 학생별 수료증 자격 한 번에 (승인 문서·시험·학습 기록·수료증) */
export async function adminLoadCertificateOverview() {
  const [progress, examResults, certs, approvalDocs] = await Promise.all([
    adminLoadStudyProgress(),
    adminLoadExamResults(),
    adminListCertificates2027(),
    (async () => {
      try {
        const snap = await getDocs(collection(db, "kcc_2027_approvals"));
        return snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) }));
      } catch (e) { return []; }
    })(),
  ]);
  const approvals = {};
  approvalDocs.forEach((a) => { approvals[a.id] = a; });
  return { students: progress.students || [], examResults, certs, approvals, generatedAt: nowIso() };
}

export { normalizeCardNumber, normalizeCard };
