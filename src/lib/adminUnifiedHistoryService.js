/**
 * adminUnifiedHistoryService.js — 📊 관리자 「전체 학생 통합 이력 (5대 앱 합산)」 읽기 전용 로더
 *
 * 전부 읽기(GET / getDocs)만 한다 — 어떤 쓰기도 하지 않는다. 보안 규칙도 바꾸지 않는다(이미 read: true).
 *   ① playon-academy `student_history` — REST GET(페이지네이션) · 공개 읽기 · 5대 앱 공용 문서 전체
 *        (Firestore SDK 의 db 는 korean-click-flow 프로젝트라서 다른 프로젝트인 student_history 는 REST 로 읽는다)
 *   ② korean-click-flow `recruit_applications_2027` — 접수판(이름·이메일·반·연구 동의·레벨테스트 미러)
 *   ③ korean-click-flow `users` — 이름 매칭 보조 (uid ↔ 이메일)
 *   ④ korean-click-flow `kcc_2027_approvals` — 2027 정식 승인(있으면)
 *   ⑤ korean-click-flow `kct_penalties` — 경고 단계(없거나 못 읽으면 null → 화면에서 생략)
 *   · 실패한 보조 컬렉션은 빈 배열/ null 로 넘어가고, student_history 자체가 실패하면 error 를 돌려준다.
 */
import { collection, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";

const PLAYON = {
  projectId: "playon-academy",
  apiKey: "AIzaSyC9HzfiqS21HlJfK31lkr7YpIV4HLUTMqQ",
};
const HISTORY_COLLECTION = "student_history";
const MAX_PAGES = 60;

function fromFs(v) {
  if (!v || typeof v !== "object") return null;
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return Number(v.doubleValue);
  if ("booleanValue" in v) return !!v.booleanValue;
  if ("nullValue" in v) return null;
  if ("timestampValue" in v) return v.timestampValue;
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(fromFs);
  if ("mapValue" in v) {
    const out = {};
    for (const [k, x] of Object.entries(v.mapValue.fields || {})) out[k] = fromFs(x);
    return out;
  }
  return null;
}

function docToObj(doc) {
  if (!doc) return null;
  const out = {};
  for (const [k, x] of Object.entries((doc && doc.fields) || {})) out[k] = fromFs(x);
  out.__updateTime = (doc && doc.updateTime) || "";
  out.__id = String((doc && doc.name) || "").split("/").pop() || "";
  return out;
}

/** playon-academy student_history 전체 — 읽기 전용 REST 목록 (nextPageToken 페이지네이션) */
export async function fetchStudentHistoryDocs() {
  const out = [];
  let token = "";
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const qs = new URLSearchParams({ pageSize: "300", key: PLAYON.apiKey });
    if (token) qs.set("pageToken", token);
    const url = `https://firestore.googleapis.com/v1/projects/${PLAYON.projectId}/databases/(default)/documents/${HISTORY_COLLECTION}?${qs.toString()}`;
    // eslint-disable-next-line no-await-in-loop
    const res = await fetch(url);
    if (!res.ok) throw new Error(`student_history ${res.status}`);
    // eslint-disable-next-line no-await-in-loop
    const j = await res.json().catch(() => ({}));
    for (const d of j.documents || []) out.push(docToObj(d));
    token = j.nextPageToken || "";
    if (!token) break;
  }
  return out;
}

/** korean-click-flow 컬렉션 읽기 — 실패하면 null (화면은 그 소스만 비운다) */
async function listKcfCollection(name) {
  try {
    const snap = await getDocs(collection(db, name));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (e) {
    return null;
  }
}

/** 관리자 탭 1회 조회 — 새로고침 버튼을 누를 때만 실행 */
export async function loadAdminUnifiedHistory() {
  const [histRes, applications, users, approvals, penalties, sessionReviews] = await Promise.all([
    fetchStudentHistoryDocs()
      .then((docs) => ({ ok: true, docs, error: "" }))
      .catch((e) => ({ ok: false, docs: [], error: String((e && e.message) || e || "load_failed") })),
    listKcfCollection("recruit_applications_2027"),
    listKcfCollection("users"),
    listKcfCollection("kcc_2027_approvals"),
    listKcfCollection("kct_penalties"),
    // 🎬 60분 수업 후기 · 영상 숙제 링크 (kc2027_session_reviews — 읽기 공개 · 읽기 전용)
    listKcfCollection("kc2027_session_reviews"),
  ]);
  return {
    historyDocs: histRes.docs,
    historyError: histRes.ok ? "" : histRes.error,
    applications: applications || [],
    users: users || [],
    approvals: approvals || [],
    penalties: penalties || null,
    sessionReviews: sessionReviews || null,
    fetchedAt: Date.now(),
  };
}

export const __adminUnifiedHistoryServiceInternals = { fromFs, docToObj, PLAYON, HISTORY_COLLECTION };
