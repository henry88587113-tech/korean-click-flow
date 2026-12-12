import { base44 } from "@/api/base44Client";

/**
 * 교재 라이브러리 service layer (LAYER 4).
 * UI는 이 모듈을 통해서만 Backend Function을 호출한다.
 */

function unwrap(resp) {
  if (resp && typeof resp === "object" && "data" in resp) return resp.data;
  return resp;
}

/**
 * 공개 교재 카탈로그 조회 (published만, 외부 뷰어 URL 미포함 DTO).
 * 간헐적 network/function invoke 실패에만 카탈로그 전용 안전 retry를 적용한다.
 * - 최대 2회 재시도(총 3회 시도), 무한 retry 없음
 * - 재시도 대상: invoke 자체 실패(네트워크/timeout/5xx) 또는 backend internal_error만
 * - 그 외 응답은 재시도하지 않고 그대로 반환한다
 * @param {{subject?:string, level?:string, book_type?:string, search?:string, sort?:string}} params
 */
const CATALOG_RETRY_MAX = 2;
const CATALOG_RETRY_DELAYS_MS = [300, 600];

export async function fetchTextbookCatalog(params = {}) {
  const payload = {
    subject: params.subject || "",
    level: params.level || "",
    book_type: params.book_type || "",
    search: params.search || "",
    sort: params.sort || "latest",
  };

  let attempt = 0;
  for (;;) {
    let threw = null;
    let result = null;
    try {
      const resp = await base44.functions.invoke("getTextbookCatalog", payload);
      result = unwrap(resp);
    } catch (err) {
      threw = err;
    }

    if (threw === null && result && result.ok) return result;

    const retryable = threw !== null || (result && result.ok === false && result.error === "internal_error");
    if (!retryable || attempt >= CATALOG_RETRY_MAX) {
      if (threw) throw threw;
      return result;
    }
    await new Promise((resolve) => setTimeout(resolve, CATALOG_RETRY_DELAYS_MS[attempt]));
    attempt += 1;
  }
}

/**
 * 교재 Reader 접근 확인 + 실제 열람 기록.
 * 권한 통과 시에만 reader_url(외부 뷰어 URL)을 반환한다.
 */
export async function fetchTextbookReaderAccess(slug, viewerSessionKey = "") {
  const resp = await base44.functions.invoke("getTextbookReaderAccess", {
    slug,
    viewer_session_key: viewerSessionKey || "",
  });
  return unwrap(resp);
}

// ── Reader Engagement(좋아요/댓글/관련 교재) ─────────────────

/** Engagement 조회(게스트 포함). 이 호출은 조회수를 증가시키지 않는다. */
export async function fetchTextbookEngagement(slug) {
  const resp = await base44.functions.invoke("getTextbookEngagement", { slug });
  return unwrap(resp);
}

export async function toggleTextbookLike(textbookId) {
  const resp = await base44.functions.invoke("toggleTextbookLike", { textbook_id: textbookId });
  return unwrap(resp);
}

export async function fetchTextbookComments(textbookId, cursor = "") {
  const resp = await base44.functions.invoke("getTextbookComments", {
    textbook_id: textbookId,
    cursor: cursor || "",
  });
  return unwrap(resp);
}

export async function createTextbookComment(textbookId, content) {
  const resp = await base44.functions.invoke("createTextbookComment", {
    textbook_id: textbookId,
    content,
  });
  return unwrap(resp);
}

export async function updateTextbookComment(commentId, content) {
  const resp = await base44.functions.invoke("updateTextbookComment", {
    comment_id: commentId,
    content,
  });
  return unwrap(resp);
}

export async function deleteTextbookComment(commentId) {
  const resp = await base44.functions.invoke("deleteTextbookComment", {
    comment_id: commentId,
  });
  return unwrap(resp);
}

// ── 관리자 (서버에서 role=admin 재검증) ─────────────────────

export async function fetchAdminTextbooks() {
  const resp = await base44.functions.invoke("manageTextbook", { action: "list" });
  return unwrap(resp);
}

export async function adminCreateTextbook(data) {
  const resp = await base44.functions.invoke("manageTextbook", { action: "create", data });
  return unwrap(resp);
}

export async function adminUpdateTextbook(textbookId, data) {
  const resp = await base44.functions.invoke("manageTextbook", {
    action: "update",
    textbook_id: textbookId,
    data,
  });
  return unwrap(resp);
}

export async function adminSetTextbookPublished(textbookId, isPublished) {
  const resp = await base44.functions.invoke("manageTextbook", {
    action: "set_published",
    textbook_id: textbookId,
    is_published: !!isPublished,
  });
  return unwrap(resp);
}

export async function adminRefreshTextbookCover(textbookId) {
  const resp = await base44.functions.invoke("manageTextbook", {
    action: "refresh_cover",
    textbook_id: textbookId,
  });
  return unwrap(resp);
}

export async function adminDeleteTextbook(textbookId) {
  const resp = await base44.functions.invoke("manageTextbook", {
    action: "delete",
    textbook_id: textbookId,
  });
  return unwrap(resp);
}