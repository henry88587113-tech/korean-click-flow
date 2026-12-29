/**
 * class60Service.js — 🎓 주 3회 × 60분 수업 「오늘 한 줄 후기 (+ 🎬 게임 영상 숙제 링크)」 저장·조회
 *
 *   · 컬렉션 kc2027_session_reviews (korean-click-flow Firestore · 기존 보안 규칙 그대로)
 *       - 읽기: 공개 · 만들기: 로그인 사용자 · 갱신/삭제: owner_user_id 본인 (또는 관리자)
 *     → 규칙 배포 필요 없음 · 유료 API 0원 · Firebase Storage 업로드 0 (영상은 외부 링크만)
 *   · 문서 id = `${uid}_${weekKey}_D${day}` — 한 학생·한 주·한 Day 에 1개(다시 저장하면 덮어쓰기).
 *   · 절대 throw 하지 않는다 — 호출부(마이페이지 카드)는 실패를 화면에 안내만 한다.
 */
import { collection, doc, getDoc, getDocs, query, setDoc, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  CLASS60_COLLECTION,
  buildClass60ReviewDocId,
  buildSessionReview,
  validateSessionReview,
  validateHomeworkVideoUrl,
  isHomeworkVideoMissing,
} from "./class60Flow";

export { CLASS60_COLLECTION };

/** 내가 남긴 60분 수업 후기 전체 (최근 저장 순 · 실패하면 빈 배열 + ok:false) */
export async function loadMyClass60Reviews(uid) {
  const id = String(uid || "");
  if (!id) return { ok: false, reviews: [] };
  try {
    const snap = await getDocs(
      query(collection(db, CLASS60_COLLECTION), where("owner_user_id", "==", id))
    );
    const reviews = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => String(b.updated_at || "").localeCompare(String(a.updated_at || "")));
    return { ok: true, reviews };
  } catch (e) {
    return { ok: false, reviews: [], error: String((e && e.code) || (e && e.message) || e) };
  }
}

/**
 * 오늘 후기 저장 (별점 2개 필수 · 🎬 실제 게임 플레이 15~30초 영상 링크 필수 · 📢 SNS 동의 기본 false)
 * @param {object} p { uid, email, displayName, level, day, dayKey, weekKey, difficulty, satisfaction,
 *                     reviewText, stepsDone, shareConsent, homeworkVideoUrl, snsConsent }
 * @returns {Promise<{ok:boolean, id?:string, review?:object, error?:string}>}
 */
export async function saveClass60Review(payload = {}) {
  const uid = String(payload.uid || "");
  if (!uid) return { ok: false, error: "not-authenticated" };
  const rated = validateSessionReview({ difficulty: payload.difficulty, satisfaction: payload.satisfaction });
  if (!rated.ok) return { ok: false, error: `missing-rating:${rated.errors.join(",")}` };
  // 🎬 영상 숙제는 필수 — 빈 링크는 저장하지 않는다(화면에서는 부드러운 안내 문구)
  if (isHomeworkVideoMissing(payload.homeworkVideoUrl)) return { ok: false, error: "missing-video" };
  const video = validateHomeworkVideoUrl(payload.homeworkVideoUrl);
  if (!video.ok) return { ok: false, error: `invalid-video-url:${video.error}` };

  const id = buildClass60ReviewDocId({ uid, weekKey: payload.weekKey, day: payload.day });
  let createdIso = "";
  try {
    const prev = await getDoc(doc(db, CLASS60_COLLECTION, id));
    if (prev.exists()) createdIso = String((prev.data() || {}).created_at || "");
  } catch (e) {
    createdIso = "";
  }
  const data = buildSessionReview({ ...payload, createdIso: createdIso || undefined });
  try {
    await setDoc(doc(db, CLASS60_COLLECTION, id), data, { merge: true });
    return { ok: true, id, review: { ...data, id } };
  } catch (e) {
    return { ok: false, error: String((e && e.code) || (e && e.message) || e) };
  }
}
