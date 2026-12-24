/**
 * approval2027Service.js — 🎓 2027 정식 학생 승인 저장소 (Firestore · 기존 규칙 통과 · 0원)
 *
 * 컬렉션 kcc_2027_approvals/{uid}
 *   { owner_user_id, approved, approved_at, approved_by, class_id?, cert_exception, cert_exception_at, note?, updated_at }
 *   · 읽기 공개 / 만들기=로그인 사용자 / 수정=관리자(admin()) → 기존 규칙 그대로 통과(규칙 배포 불필요).
 *   · 개인정보(이메일·이름)는 저장하지 않는다. 관리자 화면은 users·recruit_applications_2027 에서 이름/이메일을 합쳐 보여 준다.
 *   · 승인 판정은 approval2027.js 의 resolveApproval 이 담당:
 *       관리자 토글 → 2027 모집 반 배정 완료(assigned) → 그 밖은 미승인.
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { cleanEmail } from "./recruit2027.js";
import {
  APPROVAL_COLLECTION,
  buildApprovalPayload,
  normalizeApproval,
  pickRecruitApplication,
  resolveApproval,
} from "./approval2027.js";

export const RECRUIT_APPLICATIONS_COLLECTION = "recruit_applications_2027";

function nowIso() {
  return new Date().toISOString();
}

function rowsOf(snap) {
  return (snap?.docs || []).map((d) => ({ id: d.id, ...(d.data() || {}) }));
}

/** 내 2027 지원서 후보(uid 또는 이메일 일치) */
export async function loadMyRecruitApplications(uid, email) {
  const mail = cleanEmail(email);
  const out = [];
  try {
    if (uid) {
      const snap = await getDocs(query(collection(db, RECRUIT_APPLICATIONS_COLLECTION), where("owner_user_id", "==", String(uid)), limit(10)));
      out.push(...rowsOf(snap));
    }
  } catch (e) { /* noop */ }
  try {
    if (mail) {
      const snap = await getDocs(query(collection(db, RECRUIT_APPLICATIONS_COLLECTION), where("email", "==", mail), limit(10)));
      out.push(...rowsOf(snap));
    }
  } catch (e) { /* noop */ }
  const seen = new Set();
  return out.filter((r) => {
    const k = String(r.id || "");
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** 내 승인 문서 읽기(없으면 null) */
export async function loadMyApprovalDoc(uid) {
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, APPROVAL_COLLECTION, String(uid)));
    if (!snap.exists()) return null;
    return normalizeApproval(snap.data(), uid);
  } catch (e) {
    return null;
  }
}

/**
 * 내 2027 정식 학생 승인 여부.
 * @returns {{approved:boolean, source:string, class_id:string, cert_exception:boolean, approval:object|null, application:object|null}}
 */
export async function loadMyApproval2027(uid, email = "") {
  if (!uid && !email) return resolveApproval({});
  const [approval, apps] = await Promise.all([
    loadMyApprovalDoc(uid),
    loadMyRecruitApplications(uid, email).catch(() => []),
  ]);
  const application = pickRecruitApplication(apps, { uid, email });
  return resolveApproval({ approval, application });
}

/* ───────────── 관리자 ───────────── */

export async function adminLoadApprovalDocs() {
  try {
    const snap = await getDocs(collection(db, APPROVAL_COLLECTION));
    return snap.docs.map((d) => normalizeApproval(d.data(), d.id)).filter(Boolean);
  } catch (e) {
    return [];
  }
}

export async function adminLoadRecruitApplicationsAll() {
  try {
    const snap = await getDocs(collection(db, RECRUIT_APPLICATIONS_COLLECTION));
    return rowsOf(snap);
  } catch (e) {
    return [];
  }
}

/** 관리자: 2027 정식 학생 승인/해제 (토글) */
export async function adminSetApproval2027(uid, approved, { by = "", classId = "", note = "" } = {}) {
  if (!uid) return { ok: false, error: "no_uid" };
  const payload = buildApprovalPayload(uid, approved === true, { by, classId, note });
  try {
    await setDoc(doc(db, APPROVAL_COLLECTION, String(uid)), payload, { merge: true });
    return { ok: true, payload };
  } catch (e) {
    return { ok: false, error: String(e?.code || e?.message || "save_failed") };
  }
}

/** 관리자: 수료증 12개월 조건 예외 승인(관리자 판단) */
export async function adminSetCertException(uid, on, { by = "" } = {}) {
  if (!uid) return { ok: false, error: "no_uid" };
  const at = nowIso();
  try {
    await setDoc(
      doc(db, APPROVAL_COLLECTION, String(uid)),
      {
        owner_user_id: String(uid),
        cert_exception: on === true,
        cert_exception_at: on === true ? at : "",
        cert_exception_by: on === true ? String(by || "").slice(0, 80) : "",
        updated_at: at,
      },
      { merge: true }
    );
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e?.code || e?.message || "save_failed") };
  }
}
