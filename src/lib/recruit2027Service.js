/**
 * recruit2027Service.js — 2027 모집 지원서·3·6·12개월 변화 기록 Firestore 저장 (korean-click-flow · 0원)
 *
 * 컬렉션
 *   · recruit_applications_2027/{appId} : 지원서 1건 (owner_user_id 포함 → 본인 수정 가능)
 *   · classroom_milestones/{sid}        : 지원서 없이 저장한 3·6·12개월 변화 기록
 *
 * 현재 라이브 규칙에서는 로그인한 사용자만 만들 수 있고(비로그인 생성 차단),
 * 읽기는 공개, 수정·삭제는 관리자 또는 문서의 owner_user_id 본인만 가능하다.
 * → 지원서 제출은 로그인 후 진행(입력 내용은 초안으로 보존), 관리자만 전체 접수판을 수정·삭제한다.
 */
import {
  and,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  or,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  RECRUIT_APPLICATIONS_COLLECTION,
  RECRUIT_MILESTONES_COLLECTION,
  RECRUIT_MYANMAR_TRACK,
  RECRUIT_STATUS_REJECTED,
  buildApplicationCode,
  cleanEmail,
  normalizeGrowth,
  normalizeParticipation2026,
  normalizeVideoUrl,
} from "./recruit2027";
import { classroomSid } from "./classroom";

function nowIso() {
  return new Date().toISOString();
}

/** 내 지원서 — 로그인 uid 우선, 없으면 이메일이 같은 지원서(로그인 전 다른 계정으로 냈을 때 대비) */
export async function loadMyRecruitApplication(uid, email) {
  const mail = cleanEmail(email);
  try {
    if (uid) {
      const snap = await getDocs(
        query(collection(db, RECRUIT_APPLICATIONS_COLLECTION), where("owner_user_id", "==", uid), limit(5))
      );
      if (!snap.empty) {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        rows.sort((a, b) => String(b.created_date || "").localeCompare(String(a.created_date || "")));
        return rows[0];
      }
    }
    if (mail) {
      const snap = await getDocs(
        query(collection(db, RECRUIT_APPLICATIONS_COLLECTION), where("email", "==", mail), limit(5))
      );
      if (!snap.empty) {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        rows.sort((a, b) => String(b.created_date || "").localeCompare(String(a.created_date || "")));
        return rows[0];
      }
    }
  } catch (e) {
    return null;
  }
  return null;
}

/**
 * 지원서 제출.
 *  · 로그인한 사용자는 owner_user_id 를 넣어 본인 소유로 저장한다.
 *  · 비로그인도 시도한다(향후 규칙에 recruit_applications_2027 이 applyCols 로 열리면 그대로 저장, 아니면 권한 오류 → 화면에서 로그인 안내).
 */
export async function submitRecruitApplication({ uid, email, form = {}, language = "ko", track = "", src = "", lang = "" }) {
  const id = `app_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const now = nowIso();
  const docData = {
    ...(uid ? { owner_user_id: uid } : {}),
    owner_email: cleanEmail(email || form.email),
    app_code: buildApplicationCode(),
    name: String(form.name || "").trim(),
    email: cleanEmail(form.email || email),
    contact: String(form.contact || "").trim(),
    country: String(form.country || "").trim(),
    timezone: String(form.timezone || "").trim(),
    korean_level: String(form.korean_level || "").trim(),
    goal: String(form.goal || "").trim(),
    participation_2026: normalizeParticipation2026(form.participation_2026),
    intro_video_url: normalizeVideoUrl(form.intro_video_url),
    start_confirm: !!form.start_confirm,
    push_ack: !!form.push_ack,
    language: String(language || "ko"),
    // 🇲🇲 미얀마 전용 신청(#/recruit-mm)만 넘기는 태그 — 기존 /recruit-2027 문서에는 붙지 않는다.
    ...(track ? { track: String(track) } : {}),
    ...(src ? { src: String(src) } : {}),
    ...(lang ? { lang: String(lang) } : {}),
    status: "received",
    level_test_score: null,
    class_id: "",
    admin_note: "",
    growth: normalizeGrowth(null),
    created_date: now,
    updated_at: now,
  };
  await setDoc(doc(db, RECRUIT_APPLICATIONS_COLLECTION, id), docData);
  return { id, ...docData };
}

/**
 * 3·6·12개월 변화 기록 저장.
 *  · 지원서가 있으면 지원서 문서의 growth.{milestone} 을 갱신(관리자 접수판에도 바로 보임)
 *  · 지원서가 없으면 classroom_milestones/{sid} 에 저장
 */
export async function saveRecruitMilestone({ uid, appId, sid, milestone, videoUrl, note }) {
  if (!uid) throw new Error("login_required");
  if (!["m3", "m6", "m12"].includes(milestone)) throw new Error("invalid_milestone");
  const now = nowIso();
  const patch = {
    video_url: normalizeVideoUrl(videoUrl),
    note: String(note || "").trim(),
    updated_at: now,
  };
  if (appId) {
    await updateDoc(doc(db, RECRUIT_APPLICATIONS_COLLECTION, appId), {
      [`growth.${milestone}`]: patch,
      updated_at: now,
    });
    return patch;
  }
  const msSid = sid || classroomSid(uid);
  await setDoc(
    doc(db, RECRUIT_MILESTONES_COLLECTION, msSid),
    {
      sid: msSid,
      owner_user_id: uid,
      [`growth.${milestone}`]: patch,
      updated_at: now,
      created_date: now,
    },
    { merge: true }
  );
  return patch;
}

/**
 * 내 3·6·12개월 변화 기록 + 지원서(입학 영상) 불러오기.
 * 지원서 growth 와 classroom_milestones 를 합쳐서(지원서 우선, 빈 칸은 보완) 돌려준다.
 */
export async function loadMyMilestones({ uid, email, sid }) {
  const app = await loadMyRecruitApplication(uid, email);
  const appGrowth = normalizeGrowth(app && app.growth);
  let extra = null;
  if (uid) {
    const msSid = sid || classroomSid(uid);
    try {
      const snap = await getDoc(doc(db, RECRUIT_MILESTONES_COLLECTION, msSid));
      if (snap.exists()) extra = normalizeGrowth(snap.data() && snap.data().growth);
    } catch (e) {
      extra = null;
    }
  }
  const growth = normalizeGrowth(null);
  for (const m of ["m3", "m6", "m12"]) {
    const a = appGrowth[m] || {};
    const b = (extra && extra[m]) || {};
    const pick = a.video_url || a.note ? a : b;
    growth[m] = {
      video_url: pick.video_url || a.video_url || b.video_url || "",
      note: pick.note || a.note || b.note || "",
      updated_at: pick.updated_at || "",
    };
  }
  return {
    app: app || null,
    appId: (app && app.id) || "",
    introVideoUrl: normalizeVideoUrl(app && app.intro_video_url),
    growth,
  };
}

/* ───────────────────────────── 🇲🇲 미얀마 별도 집계 (공개 숫자) ───────────────────────────── */

/**
 * 미얀마로 세는 국가 표기 — isMyanmarApplication() 의 country 기준(/myan|burma|မြန်မ/i)과
 * 같은 뜻의 대표값들. 기존 신청의 오타 "Myany"(Khine Thazin)도 포함한다.
 */
const MYANMAR_COUNTRY_KEYS = ["Myanmar", "Myany", "myanmar", "MYANMAR", "မြန်မာ", "မြန်မ", "Burma", "burma"];

/** track:"myanmar_2027" 또는 country 가 미얀마 표기인 신청 (OR 필터) */
function myanmarOrFilter() {
  return or(
    where("track", "==", RECRUIT_MYANMAR_TRACK),
    ...MYANMAR_COUNTRY_KEYS.map((c) => where("country", "==", c))
  );
}

/**
 * 🇲🇲 미얀마 신청 인원 집계 — 문서를 내려받지 않고 서버 집계(count)만 읽는다.
 *   · 개인 이름·이메일은 읽지도 내보내지도 않는다 (숫자만).
 *   · total(전체) · rejected(반려) · active(반려 제외 = 현재 신청) — 실패하면 null(화면에서 조용히 숨김).
 */
export async function loadMyanmarRecruitCounts() {
  try {
    const col = collection(db, RECRUIT_APPLICATIONS_COLLECTION);
    const myanmar = myanmarOrFilter();
    const [allSnap, rejectedSnap] = await Promise.all([
      getCountFromServer(query(col, myanmar)),
      getCountFromServer(query(col, and(myanmar, where("status", "==", RECRUIT_STATUS_REJECTED)))),
    ]);
    const total = Number(allSnap.data().count) || 0;
    const rejected = Number(rejectedSnap.data().count) || 0;
    return { total, rejected, active: Math.max(0, total - rejected) };
  } catch (e) {
    return null;
  }
}

/* ───────────────────────────── 관리자 전용 ───────────────────────────── */

export async function adminLoadRecruitApplications() {
  const snap = await getDocs(collection(db, RECRUIT_APPLICATIONS_COLLECTION));
  const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  rows.sort((a, b) => String(b.created_date || "").localeCompare(String(a.created_date || "")));
  return rows;
}

export async function adminUpdateRecruitApplication(id, patch = {}) {
  if (!id) throw new Error("missing_id");
  await updateDoc(doc(db, RECRUIT_APPLICATIONS_COLLECTION, id), { ...patch, updated_at: nowIso() });
  return true;
}

export async function adminDeleteRecruitApplication(id) {
  if (!id) throw new Error("missing_id");
  await deleteDoc(doc(db, RECRUIT_APPLICATIONS_COLLECTION, id));
  return true;
}
