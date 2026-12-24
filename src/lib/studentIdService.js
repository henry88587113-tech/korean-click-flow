/**
 * studentIdService.js — 🪪 2027 학생증 자동 발급 저장소 (Firestore + 기존 보안 규칙 그대로 · 0원)
 *
 * 컬렉션: student_id_cards/{KC-ID-2027-XXXX}
 *   { owner_user_id, card_no, holder_name, grade, grade_label, score100, level,
 *     issued_at, expires_at, status:'active'|'revoked', auto, manual, exam_result_id,
 *     revoked_at?, revocation_reason?, created_at }
 *   · 문서 id = 고유 번호(KC-ID-2027-XXXX). 읽기 공개(검증 페이지용), 만들기=로그인 사용자,
 *     수정=관리자 또는 소유자(mine()) → 기존 규칙(allow read:true / create:로그인 / update:mine||admin) 통과. 규칙 배포 불필요.
 *   · 자동 발급: 조건 ① 시험 60점 이상 + ② 최근 7일 코스 완주 3일 → 둘 다 되면 1번만 만든다.
 *   · 회수(revoked)된 카드는 자동으로 다시 만들지 않는다(관리자만 복구/재발급).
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
import { gradeForScore } from "./levelExam";
import { adminLoadExamResults, loadMyExamResults } from "./levelExamService";
import { adminLoadStudyProgress, loadMyLearningLog, loadMyStudySchedule } from "./autoStudyService";
import { loadMyApproval2027 } from "./approval2027Service";
import {
  STUDENT_ID_COLLECTION,
  analyzeEligibility,
  candidateCardNumber,
  expiresAtOf,
  holderNameOf,
  normalizeCard,
  normalizeCardNumber,
  summarizeExams,
} from "./studentIdCard";

export const STUDENT_ID_CARDS = STUDENT_ID_COLLECTION;

function nowIso() {
  return new Date().toISOString();
}

function normalizeList(snap) {
  return (snap?.docs || [])
    .map((d) => normalizeCard(d.data(), d.id))
    .filter(Boolean)
    .sort((a, b) => String(b.issued_at || b.created_at).localeCompare(String(a.issued_at || a.created_at)));
}

/** 내 학생증 (활성 우선, 없으면 회수 카드라도 반환) */
export async function getMyCard(uid) {
  if (!uid) return null;
  try {
    const snap = await getDocs(query(collection(db, STUDENT_ID_CARDS), where("owner_user_id", "==", String(uid))));
    const list = normalizeList(snap);
    if (!list.length) return null;
    return list.find((c) => c.status === "active") || list[0];
  } catch (e) {
    return null;
  }
}

/** 검증 페이지용 — 고유 번호로 카드 한 장 읽기 */
export async function getCardByNumber(code) {
  const cardNo = normalizeCardNumber(code);
  if (!cardNo) return null;
  try {
    const snap = await getDoc(doc(db, STUDENT_ID_CARDS, cardNo));
    if (!snap.exists()) return null;
    return normalizeCard(snap.data(), snap.id);
  } catch (e) {
    return null;
  }
}

/** 내 발급 조건 + 시험 기록 + 2027 정식 승인 여부 */
export async function loadMyEligibility(uid, { nowMs = Date.now(), email = "" } = {}) {
  const [schedule, examResults, approval] = await Promise.all([
    loadMyStudySchedule(uid),
    loadMyExamResults(uid),
    loadMyApproval2027(uid, email),
  ]);
  const log = await loadMyLearningLog(uid, { startDate: (schedule && schedule.start_date) || "" });
  const eligibility = analyzeEligibility({ examResults, log, schedule, nowMs, approved: approval.approved === true });
  return { eligibility, examResults, schedule, log, approval };
}

async function pickFreeCardNumber(uid) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const num = candidateCardNumber(uid, attempt);
    try {
      const snap = await getDoc(doc(db, STUDENT_ID_CARDS, num));
      if (!snap.exists()) return { cardNo: num, existing: null };
      const owner = String((snap.data() || {}).owner_user_id || "");
      if (owner === String(uid)) return { cardNo: num, existing: normalizeCard(snap.data(), num) };
    } catch (e) {
      return { cardNo: num, existing: null };
    }
  }
  return { cardNo: null, existing: null };
}

/**
 * 조건을 채운 학생이면 학생증을 자동 발급한다(이미 있으면 그대로).
 * @returns {{ card, eligibility, issued:boolean, already?:boolean, locked?:boolean, revoked?:boolean, error?:string }}
 */
export async function ensureStudentCard(uid, { nowMs = Date.now(), user = null, profile = null } = {}) {
  if (!uid) return { card: null, eligibility: null, issued: false, error: "no_uid" };
  const { eligibility, approval } = await loadMyEligibility(uid, { nowMs, email: user?.email || "" });
  const existing = await getMyCard(uid);
  if (existing) {
    if (existing.status === "revoked") return { card: existing, eligibility, approval, issued: false, revoked: true };
    return { card: existing, eligibility, approval, issued: false, already: true };
  }
  if (!approval.approved) return { card: null, eligibility, approval, issued: false, locked: true, needsApproval: true };
  if (!eligibility.eligible) return { card: null, eligibility, approval, issued: false, locked: true };

  const { cardNo, existing: occupied } = await pickFreeCardNumber(uid);
  if (occupied) return { card: occupied, eligibility, issued: false, already: true };
  if (!cardNo) return { card: null, eligibility, issued: false, error: "no_number" };

  const best = eligibility.exam.bestResult;
  const score100 = eligibility.exam.bestScore;
  const grade = gradeForScore(score100);
  const issuedAt = nowIso();
  const payload = {
    owner_user_id: String(uid),
    card_no: cardNo,
    holder_name: holderNameOf({ profile, user }),
    grade: grade.id,
    grade_label: grade.label,
    score100,
    level: eligibility.level,
    issued_at: issuedAt,
    expires_at: expiresAtOf(issuedAt),
    status: "active",
    auto: true,
    manual: false,
    exam_result_id: String(best?.id || ""),
    created_at: issuedAt,
  };
  try {
    await setDoc(doc(db, STUDENT_ID_CARDS, cardNo), payload);
    return { card: normalizeCard(payload, cardNo), eligibility, approval, issued: true };
  } catch (e) {
    return { card: null, eligibility, approval, issued: false, error: String(e?.code || e?.message || "issue_failed") };
  }
}

/** 카드에 표시할 이름 바꾸기(본인 카드) */
export async function updateCardHolder(code, holderName) {
  const cardNo = normalizeCardNumber(code);
  const name = String(holderName || "").trim().slice(0, 24);
  if (!cardNo || !name) return { ok: false, error: "invalid" };
  try {
    await updateDoc(doc(db, STUDENT_ID_CARDS, cardNo), { holder_name: name, updated_at: nowIso() });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e?.code || e?.message || "update_failed") };
  }
}

/* ───────────── 관리자 ───────────── */

export async function adminListCards() {
  try {
    const snap = await getDocs(collection(db, STUDENT_ID_CARDS));
    return normalizeList(snap);
  } catch (e) {
    return [];
  }
}

/** 관리자 수동 발급(예외 처리) — 조건과 상관없이 발급 가능하되 manual:true 로 남긴다 */
export async function adminIssueCard({ uid, holderName, score100 = 0, level = "beginner", examResults = [] } = {}) {
  if (!uid) return { ok: false, error: "no_uid" };
  const { cardNo, existing } = await pickFreeCardNumber(uid);
  if (existing && existing.status === "active") return { ok: false, error: "already_exists", card: existing };
  if (!cardNo) return { ok: false, error: "no_number" };
  const exam = summarizeExams(examResults);
  const score = Number(score100) || exam.bestScore || 0;
  const grade = gradeForScore(score);
  const issuedAt = nowIso();
  const payload = {
    owner_user_id: String(uid),
    card_no: cardNo,
    holder_name: String(holderName || "").trim().slice(0, 24) || "Student",
    grade: grade.id,
    grade_label: grade.label,
    score100: score,
    level: level === "intermediate" ? "intermediate" : "beginner",
    issued_at: issuedAt,
    expires_at: expiresAtOf(issuedAt),
    status: "active",
    auto: false,
    manual: true,
    exam_result_id: String(exam.bestResult?.id || ""),
    created_at: issuedAt,
  };
  try {
    if (existing && existing.status === "revoked") {
      // 회수된 같은 번호 카드가 있으면 다시 살린다
      await updateDoc(doc(db, STUDENT_ID_CARDS, cardNo), {
        ...payload,
        revised_at: nowIso(),
      });
    } else {
      await setDoc(doc(db, STUDENT_ID_CARDS, cardNo), payload);
    }
    return { ok: true, card: normalizeCard(payload, cardNo) };
  } catch (e) {
    return { ok: false, error: String(e?.code || e?.message || "issue_failed") };
  }
}

export async function adminRevokeCard(code, { reason = "", by = "" } = {}) {
  const cardNo = normalizeCardNumber(code);
  if (!cardNo) return { ok: false, error: "invalid" };
  try {
    await updateDoc(doc(db, STUDENT_ID_CARDS, cardNo), {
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

export async function adminRestoreCard(code) {
  const cardNo = normalizeCardNumber(code);
  if (!cardNo) return { ok: false, error: "invalid" };
  try {
    await updateDoc(doc(db, STUDENT_ID_CARDS, cardNo), {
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

/** 관리자: 학생별 자격 계산용 데이터 한 번에 */
export async function adminLoadStudentIdOverview() {
  const [progress, examResults, cards, usersSnap] = await Promise.all([
    adminLoadStudyProgress(),
    adminLoadExamResults(),
    adminListCards(),
    getDocs(collection(db, "users")).catch(() => null),
  ]);
  const users = {};
  if (usersSnap) {
    usersSnap.docs.forEach((d) => {
      const u = d.data() || {};
      users[d.id] = { name: u.full_name || u.display_name || u.name || "", email: u.email || "" };
    });
  }
  return { students: progress.students || [], examResults, cards, users, generatedAt: nowIso() };
}
