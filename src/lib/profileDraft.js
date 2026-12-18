/**
 * profileDraft.js — 프로필 등록/수정 모달의 임시저장(localStorage).
 *
 * 닉네임·영문 이름·사진(압축된 Data URL)·화면 언어·국가·모국어·시간대를
 * 입력하다가 실수로 닫거나 새로고침해도 날아가지 않도록 저장한다.
 * 프로필 생성/저장이 성공하면 임시저장 데이터를 지운다.
 */

export const PROFILE_DRAFT_KEY = "kcf_profile_draft_v1";
export const PROFILE_DRAFT_PHOTO_MAX_CHARS = 1.5 * 1024 * 1024; // 사진 Data URL 저장 상한(≈1.1MB 원본)

export function loadProfileDraft() {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(PROFILE_DRAFT_KEY);
    if (!raw) return null;
    const draft = JSON.parse(raw);
    if (!draft || typeof draft !== "object" || Array.isArray(draft)) return null;
    return draft;
  } catch {
    return null;
  }
}

export function saveProfileDraft(draft) {
  try {
    if (typeof localStorage === "undefined") return false;
    const payload = { ...draft, v: 1, savedAt: new Date().toISOString() };
    // 사진이 너무 크면 사진만 빼고 나머지 입력값을 저장한다.
    if (payload.profileImageUrl && String(payload.profileImageUrl).length > PROFILE_DRAFT_PHOTO_MAX_CHARS) {
      payload.profileImageUrl = "";
      payload.photoSkipped = true;
    }
    localStorage.setItem(PROFILE_DRAFT_KEY, JSON.stringify(payload));
    return payload;
  } catch {
    return false;
  }
}

export function clearProfileDraft() {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.removeItem(PROFILE_DRAFT_KEY);
  } catch {
    /* noop */
  }
}
