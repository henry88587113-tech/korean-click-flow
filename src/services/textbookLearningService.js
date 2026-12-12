import { base44 } from "@/api/base44Client";

/**
 * 교재 학습관리 service layer (LAYER 4).
 * 담아두기 / 학습 세션 / 학습 완료 / 내 교재 / 관리자 통계를
 * 신규 Backend Function으로만 처리한다. 기존 textbookService는 수정하지 않는다.
 */

function unwrap(resp) {
  if (resp && typeof resp === "object" && "data" in resp) return resp.data;
  return resp;
}

/** 담아두기 toggle. 게스트는 {ok:false, error:"unauthorized"} 반환. */
export async function toggleTextbookBookmark(textbookId) {
  const resp = await base44.functions.invoke("toggleTextbookBookmark", {
    textbook_id: textbookId,
  });
  return unwrap(resp);
}

/**
 * 내 학습 상태 조회(로그인 전용).
 * - batch: fetchMyTextbookLearningState({ textbookIds })
 * - 단건(Reader): fetchMyTextbookLearningState({ slug })
 * 게스트는 {ok:true, authenticated:false} 반환.
 */
export async function fetchMyTextbookLearningState(params = {}) {
  const payload = {};
  if (params.slug) payload.slug = params.slug;
  if (Array.isArray(params.textbookIds)) payload.textbook_ids = params.textbookIds;
  const resp = await base44.functions.invoke("getMyTextbookLearningState", payload);
  return unwrap(resp);
}

/** 학습 세션 시작(slug 또는 textbook_id + session_key). 새 session_key일 때 open_count +1. */
export async function startTextbookStudySession({ slug, textbookId, sessionKey }) {
  const resp = await base44.functions.invoke("startTextbookStudySession", {
    slug: slug || "",
    textbook_id: textbookId || "",
    session_key: sessionKey,
  });
  return unwrap(resp);
}

/**
 * 활성 학습시간 heartbeat. 클라이언트 초는 전송하지 않는다(서버 계산).
 * opts.resume=true면 시간 미가산 서버 학습시각 리셋만 수행한다(숨김 구간 소급 가산 방지).
 */
export async function heartbeatTextbookStudySession(sessionKey, { resume = false } = {}) {
  const resp = await base44.functions.invoke("heartbeatTextbookStudySession", {
    session_key: sessionKey,
    resume,
  });
  return unwrap(resp);
}

/** 학습 세션 종료(best effort — 실패는 호출자가 무시). */
export async function endTextbookStudySession(sessionKey) {
  const resp = await base44.functions.invoke("endTextbookStudySession", {
    session_key: sessionKey,
  });
  return unwrap(resp);
}

/** 학습 완료 처리(학생 수동). */
export async function markTextbookComplete({ slug, textbookId } = {}) {
  const resp = await base44.functions.invoke("markTextbookComplete", {
    slug: slug || "",
    textbook_id: textbookId || "",
  });
  return unwrap(resp);
}

/** 읽은 페이지 자동 기록(같은 출처 뷰어에서 확인된 페이지). */
export async function recordTextbookPage({ slug, textbookId, page, pageCount, pagesRead }) {
  const resp = await base44.functions.invoke("recordTextbookPage", {
    slug: slug || "",
    textbook_id: textbookId || "",
    page: page || 0,
    page_count: pageCount || 0,
    pages_read: Array.isArray(pagesRead) ? pagesRead : [],
    pageCount: pageCount || 0,
    pagesRead: Array.isArray(pagesRead) ? pagesRead : [],
  });
  return unwrap(resp);
}

/** 나의 교재(recent/bookmarked/liked/completed) 1회 집계 조회. */
export async function fetchMyTextbooks() {
  const resp = await base44.functions.invoke("getMyTextbooks", {});
  return unwrap(resp);
}

/** 관리자 교재 학습 이력 통계(요약 페이지네이션 또는 학생 상세). */
export async function fetchAdminTextbookLearningStats({ page = 1, pageSize = 20, studentId = "" } = {}) {
  const resp = await base44.functions.invoke("getAdminTextbookLearningStats", {
    page,
    page_size: pageSize,
    student_id: studentId || "",
  });
  return unwrap(resp);
}