/**
 * approval2027.js — 🎓 2027 정식 학생 승인 (순수 로직 · 브라우저/노드 공용)
 *
 * 성헌님 확정 정책
 *   · 시험(#/level-exam · #/topik-mock)은 누구나 무료.
 *   · 학생증(#/my-student-id) · 1년 수료증(#/my-certificate)은 "2027 정식 모집·승인 학생"만 무료 자동 발급.
 *   · 승인 판별:
 *       ① 관리자 승인 문서 kcc_2027_approvals/{uid}.approved (true/false) — 최우선
 *       ② 없으면 기존 2027 모집 지원서(recruit_applications_2027) 중 owner_user_id/이메일이 같고
 *          status === 'assigned'(반 배정 완료) 인 지원서 → 승인
 *       ③ 그 밖에는 미승인(잠금)
 *   · 승인 문서에는 이메일·이름을 저장하지 않는다(읽기 공개 컬렉션이므로 개인정보 최소화).
 */
import { cleanEmail } from "./recruit2027.js";

export const APPROVAL_COLLECTION = "kcc_2027_approvals";
export const CERT_2027_COLLECTION = "kcc_2027_certificates";
export const CAREER_PROFILE_COLLECTION = "career_profiles";
export const CAREER_INQUIRY_COLLECTION = "career_inquiries";
export const CAREER_JOB_COLLECTION = "career_jobs";
export const BUDDY_SESSION_COLLECTION = "buddy_sessions";

/** 지원서 상태 중 "승인"으로 보는 값 (반 배정 완료) */
export const RECRUIT_APPROVED_STATUS = "assigned";

/** 발급 문의용 공식 이메일(코리언클릭 국제교육원 운영 계정) */
export const INQUIRY_EMAIL = "henry88587113@gmail.com";

/** 승인 문서 정규화 — 없으면 null. 이메일·이름은 담지 않는다. */
export function normalizeApproval(raw, uid = "") {
  if (!raw || typeof raw !== "object") return null;
  const classId = raw.class_id === "intermediate" ? "intermediate" : raw.class_id === "beginner" ? "beginner" : "";
  return {
    uid: String(raw.owner_user_id || raw.uid || uid || ""),
    approved: raw.approved === true,
    approved_at: String(raw.approved_at || ""),
    approved_by: String(raw.approved_by || ""),
    class_id: classId,
    cert_exception: raw.cert_exception === true,
    cert_exception_at: String(raw.cert_exception_at || ""),
    note: String(raw.note || "").slice(0, 200),
    updated_at: String(raw.updated_at || ""),
  };
}

/** 내 2027 모집 지원서 고르기 — uid 우선, 없으면 이메일. 반려가 아닌 최신 것 우선 */
export function pickRecruitApplication(applications, { uid = "", email = "" } = {}) {
  const list = Array.isArray(applications) ? applications : [];
  const mail = cleanEmail(email);
  const mine = list.filter((a) => {
    if (!a || typeof a !== "object") return false;
    if (uid && String(a.owner_user_id || "") === String(uid)) return true;
    if (mail && cleanEmail(a.email) === mail) return true;
    return false;
  });
  if (!mine.length) return null;
  const sorted = [...mine].sort((a, b) =>
    String(b.created_date || b.updated_at || "").localeCompare(String(a.created_date || a.updated_at || ""))
  );
  return sorted.find((a) => a.status !== "rejected") || sorted[0];
}

/** 지원서 요약(관리자 화면 표시용 — 지원서 원본은 별도) */
export function summarizeApplication(app) {
  if (!app || typeof app !== "object") return null;
  return {
    id: String(app.id || ""),
    app_code: String(app.app_code || ""),
    name: String(app.name || "").trim(),
    email: cleanEmail(app.email || app.owner_email || ""),
    status: String(app.status || "received"),
    class_id: app.class_id === "intermediate" ? "intermediate" : app.class_id === "beginner" ? "beginner" : "",
    owner_user_id: String(app.owner_user_id || ""),
    created_date: String(app.created_date || ""),
  };
}

/**
 * 승인 여부 판정.
 * @param {object} args { approval, application }
 * @returns {{approved:boolean, source:'admin'|'admin_denied'|'recruit'|'none', class_id:string, cert_exception:boolean, approval:object|null, application:object|null}}
 */
export function resolveApproval({ approval = null, application = null } = {}) {
  const a = normalizeApproval(approval);
  const app = application && typeof application === "object" ? application : null;
  const appClass = app && app.class_id === "intermediate" ? "intermediate" : app && app.class_id === "beginner" ? "beginner" : "";
  // ① 관리자 토글이 있으면 그것이 최우선
  if (approval && typeof approval === "object" && typeof approval.approved === "boolean") {
    const ok = approval.approved === true;
    return {
      approved: ok,
      source: ok ? "admin" : "admin_denied",
      class_id: (a && a.class_id) || appClass,
      cert_exception: !!(a && a.cert_exception),
      approval: a,
      application: app,
    };
  }
  // ② 2027 모집에서 반 배정 완료(assigned) → 승인
  if (app && app.status === RECRUIT_APPROVED_STATUS && app.status !== "rejected") {
    return {
      approved: true,
      source: "recruit",
      class_id: appClass,
      cert_exception: !!(a && a.cert_exception),
      approval: a,
      application: app,
    };
  }
  // ③ 기본 = 미승인
  return {
    approved: false,
    source: "none",
    class_id: appClass,
    cert_exception: !!(a && a.cert_exception),
    approval: a,
    application: app,
  };
}

/** 승인 문서 저장용 페이로드(개인정보 제외) */
export function buildApprovalPayload(uid, approved, { by = "", classId = "", note = "", certException = undefined } = {}) {
  const at = new Date().toISOString();
  const payload = {
    owner_user_id: String(uid),
    approved: approved === true,
    approved_at: approved === true ? at : "",
    approved_by: String(by || "").slice(0, 80),
    updated_at: at,
  };
  const cid = classId === "intermediate" ? "intermediate" : classId === "beginner" ? "beginner" : "";
  if (cid) payload.class_id = cid;
  if (note !== undefined) payload.note = String(note || "").slice(0, 200);
  if (certException !== undefined) {
    payload.cert_exception = certException === true;
    payload.cert_exception_at = certException === true ? at : "";
  }
  return payload;
}
