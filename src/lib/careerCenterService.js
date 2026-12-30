/**
 * careerCenterService.js — 💼 말문클릭 취업센터 저장소 (Firestore · 기존 규칙 통과 · 0원)
 *
 * 컬렉션
 *   · career_profiles/{uid} : { owner_user_id, display_name, nationality, fields, intro_video_url, public_consent,
 *                              k_grade, grade_label, topik_estimate, exam_score, attendance_rate_pct,
 *                              completed_courses, study_days, verified, updated_at }
 *       → 저장 전 sanitizeCareerProfile 로 연락처·주소 필드를 전부 제거한다(이메일·전화·주소 절대 저장 금지).
 *   · career_inquiries/{inq_...} : 기업 면접 문의 (관리자 #/admin?section=career 에서만 확인·연결)
 *   · career_jobs/{job_...} : 구인구직 공고 (관리자가 직접 등록/수정/삭제 · 외부 자동 크롤링 금지)
 */
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { cleanEmail } from "./recruit2027.js";
import { loadMyApproval2027 } from "./approval2027Service.js";
import { loadMyExamResults } from "./levelExamService.js";
import { loadMyLearningLog, loadMyStudySchedule } from "./autoStudyService.js";
import { loadMyMockResults } from "./topikMockService.js";
import {
  CAREER_INQUIRY_COLLECTION,
  CAREER_JOB_COLLECTION,
  CAREER_PROFILE_COLLECTION,
} from "./approval2027.js";
import {
  CAREER_AUTO_JOBS_PATH,
  CAREER_CENTERS_PATH,
  CAREER_SUPPORT_PATH,
  evaluateTalent,
  findContactLeaks,
  normalizeCareerProfile,
  normalizeCenter,
  normalizeInquiry,
  normalizeJob,
  normalizeSupportItem,
  sanitizeCareerProfile,
  storedProfileToCard,
  topikEstimateOf,
  validateInquiry,
} from "./careerCenter.js";

function nowIso() {
  return new Date().toISOString();
}

/** 내 인재 카드 프로필 읽기 */
export async function loadMyCareerProfile(uid) {
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, CAREER_PROFILE_COLLECTION, String(uid)));
    if (!snap.exists()) return null;
    return normalizeCareerProfile(snap.data(), uid);
  } catch (e) {
    return null;
  }
}

/** 내 자격 스냅샷 계산 — 승인·시험·학습(자동 코스)·TOPIK 모의 */
export async function computeMyCareerSnapshot(uid, { email = "", nowMs = Date.now() } = {}) {
  const approval = await loadMyApproval2027(uid, email);
  const [schedule, examResults, mockResults] = await Promise.all([
    loadMyStudySchedule(uid),
    loadMyExamResults(uid),
    loadMyMockResults(uid).catch(() => []),
  ]);
  const log = await loadMyLearningLog(uid, { startDate: (schedule && schedule.start_date) || "" });
  const talent = evaluateTalent({ approved: approval.approved, examResults, log, schedule, nowMs });
  const topik = topikEstimateOf({ examScore: talent.hasAttempt ? talent.bestScore : null, mockResults });
  const profile = await loadMyCareerProfile(uid);
  return { approval, talent, topik, schedule, examResults, log, mockResults, profile };
}

/**
 * 내 인재 카드 저장 — 동의 스위치(기본 OFF)·별명·국적·가능 분야·30초 영상 URL.
 * 연락처/주소는 sanitizeCareerProfile 단계에서 완전히 제거된 뒤에만 저장한다.
 */
export async function saveMyCareerProfile(uid, input, snapshot = null) {
  if (!uid) return { ok: false, error: "no_uid" };
  const clean = sanitizeCareerProfile(input || {});
  const snap = snapshot || (await computeMyCareerSnapshot(uid));
  const payload = {
    owner_user_id: String(uid),
    display_name: clean.display_name,
    nationality: clean.nationality,
    fields: clean.fields,
    intro_video_url: clean.intro_video_url,
    public_consent: clean.public_consent === true,
    k_grade: snap.talent.grade.id,
    grade_label: snap.talent.grade.label,
    topik_estimate: snap.topik,
    exam_score: snap.talent.hasAttempt ? snap.talent.bestScore : 0,
    attendance_rate_pct: snap.talent.attendance.ratePct,
    completed_courses: snap.talent.completedCourses,
    study_days: snap.talent.studyDays,
    verified: snap.talent.eligible === true,
    updated_at: nowIso(),
  };
  const leaks = findContactLeaks(payload);
  if (leaks.length) return { ok: false, error: "contact_leak_blocked", leaks };
  try {
    await setDoc(doc(db, CAREER_PROFILE_COLLECTION, String(uid)), payload, { merge: true });
    return { ok: true, profile: normalizeCareerProfile(payload, uid) };
  } catch (e) {
    return { ok: false, error: String(e?.code || e?.message || "save_failed") };
  }
}

/** 공개 인재 풀 — 동의 ON + 검증 완료만 (연락처 없는 카드만) */
export async function loadPublicTalentPool() {
  try {
    const snap = await getDocs(collection(db, CAREER_PROFILE_COLLECTION));
    return snap.docs
      .map((d) => storedProfileToCard(d.data(), d.id))
      .filter(Boolean)
      .sort((a, b) => String(b.grade).localeCompare(String(a.grade)) || String(a.display_name).localeCompare(String(b.display_name)));
  } catch (e) {
    return [];
  }
}

/* ───────────── 기업 면접 문의 ───────────── */

export async function submitCareerInquiry(uid, { talentUid = "", talentName = "", form = {}, email = "" } = {}) {
  const v = validateInquiry(form);
  if (!v.ok) return { ok: false, error: "invalid", fields: v.errors };
  const id = `inq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const at = nowIso();
  const payload = {
    ...(uid ? { owner_user_id: String(uid) } : {}),
    talent_uid: String(talentUid || ""),
    talent_name: String(talentName || "").slice(0, 40),
    company_name: String(form.company_name || "").trim().slice(0, 80),
    contact_name: String(form.contact_name || "").trim().slice(0, 60),
    contact_email: cleanEmail(form.contact_email || email || ""),
    contact_phone: String(form.contact_phone || "").trim().slice(0, 30),
    message: String(form.message || "").trim().slice(0, 600),
    status: "new",
    created_at: at,
    updated_at: at,
  };
  try {
    await setDoc(doc(db, CAREER_INQUIRY_COLLECTION, id), payload);
    return { ok: true, inquiry: normalizeInquiry(payload, id) };
  } catch (e) {
    return { ok: false, error: String(e?.code || e?.message || "submit_failed") };
  }
}

export async function adminLoadCareerInquiries() {
  try {
    const snap = await getDocs(collection(db, CAREER_INQUIRY_COLLECTION));
    return snap.docs
      .map((d) => normalizeInquiry(d.data(), d.id))
      .filter(Boolean)
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  } catch (e) {
    return [];
  }
}

export async function adminUpdateCareerInquiry(id, patch = {}) {
  if (!id) return { ok: false, error: "missing_id" };
  try {
    await updateDoc(doc(db, CAREER_INQUIRY_COLLECTION, id), { ...patch, updated_at: nowIso() });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e?.code || e?.message || "update_failed") };
  }
}

export async function adminDeleteCareerInquiry(id) {
  if (!id) return { ok: false, error: "missing_id" };
  try {
    await deleteDoc(doc(db, CAREER_INQUIRY_COLLECTION, id));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e?.code || e?.message || "delete_failed") };
  }
}

/** 관리자: 등록된 인재 프로필 전체(동의 여부·검증 여부 포함) */
export async function adminLoadCareerProfiles() {
  try {
    const snap = await getDocs(collection(db, CAREER_PROFILE_COLLECTION));
    return snap.docs.map((d) => normalizeCareerProfile(d.data(), d.id)).filter(Boolean);
  } catch (e) {
    return [];
  }
}

/* ───────────── 구인구직 공고 보드 ───────────── */

export async function loadJobs() {
  try {
    const snap = await getDocs(collection(db, CAREER_JOB_COLLECTION));
    return snap.docs
      .map((d) => normalizeJob(d.data(), d.id))
      .filter(Boolean)
      .sort((a, b) => String(b.posted_at || b.updated_at).localeCompare(String(a.posted_at || a.updated_at)));
  } catch (e) {
    return [];
  }
}

/**
 * 자동 수집 공개 공고(정적 JSON · public/content/career-jobs/auto.json · ₩0) 로드.
 * GitHub Actions(수동 workflow_dispatch)가 갱신한 파일을 그대로 읽는다. 실패해도 빈 배열.
 */
export async function loadAutoJobs() {
  try {
    const base = (typeof document !== "undefined" && document.baseURI) ? document.baseURI : "https://malmoonclick.com/";
    const stamp = new Date().toISOString().slice(0, 13); // 시간 단위 캐시 버스트
    const url = new URL(`${CAREER_AUTO_JOBS_PATH}?v=${stamp}`, base).href;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return [];
    const data = await res.json();
    const rows = Array.isArray(data && data.jobs) ? data.jobs : [];
    return rows
      .map((row, i) => normalizeJob(row, (row && row.id) || `auto_${i}`))
      .filter(Boolean);
  } catch (e) {
    return [];
  }
}

/** 정적 JSON(content/career-jobs/*.json) 불러오기 — 시간 단위 캐시 버스트 · 실패 시 빈 배열 */
async function loadCareerJson(pathname, listKey) {
  try {
    const base = (typeof document !== "undefined" && document.baseURI) ? document.baseURI : "https://malmoonclick.com/";
    const stamp = new Date().toISOString().slice(0, 13);
    const url = new URL(`${pathname}?v=${stamp}`, base).href;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data && data[listKey]) ? data[listKey] : [];
  } catch (e) {
    return [];
  }
}

/** 🛂 자동 수집 지원정책·비자·교원 (support.json) */
export async function loadCareerSupport() {
  const rows = await loadCareerJson(CAREER_SUPPORT_PATH, "items");
  return rows
    .map((row, i) => normalizeSupportItem(row, (row && row.id) || `sup_${i}`))
    .filter(Boolean);
}

/** 🏠 외국인·다문화 센터 45곳 (centers.json — 기관명·시군·주소·전화만) */
export async function loadCareerCenters() {
  const rows = await loadCareerJson(CAREER_CENTERS_PATH, "centers");
  return rows
    .map((row, i) => normalizeCenter(row, (row && row.id) || `ctr_${i}`))
    .filter(Boolean);
}

export async function adminSaveJob(input, id = "") {
  const base = normalizeJob(input, id);
  if (!base) return { ok: false, error: "invalid_job" };
  const at = nowIso();
  const jobId = id || `job_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const payload = {
    ...base,
    id: undefined,
    posted_at: base.posted_at || at,
    updated_at: at,
  };
  delete payload.id;
  try {
    await setDoc(doc(db, CAREER_JOB_COLLECTION, jobId), payload, { merge: true });
    return { ok: true, job: normalizeJob(payload, jobId) };
  } catch (e) {
    return { ok: false, error: String(e?.code || e?.message || "save_failed") };
  }
}

export async function adminDeleteJob(id) {
  if (!id) return { ok: false, error: "missing_id" };
  try {
    await deleteDoc(doc(db, CAREER_JOB_COLLECTION, id));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e?.code || e?.message || "delete_failed") };
  }
}
