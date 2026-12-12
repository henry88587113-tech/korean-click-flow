/**
 * 교재 라이브러리 공통 순수 로직 (Backend 전용, SDK/DOM 의존 없음).
 * getTextbookCatalog / getTextbookReaderAccess / manageTextbook 이 공유한다.
 * external_embed_url은 이 모듈의 sanitize 함수를 통과해서는 절대 반환되지 않는다.
 */

export const TEXTBOOK_SUBJECTS = ["korean", "english", "myanmar_korean", "other"];
export const TEXTBOOK_LEVELS = ["intro", "beginner", "elementary", "intermediate", "advanced"];
export const TEXTBOOK_BOOK_TYPES = ["main", "appendix", "gamebook", "speaking", "topik"];
export const TEXTBOOK_ACCESS_TYPES = ["public", "member", "premium"];
export const TEXTBOOK_VIEWER_TYPES = ["heyzine", "internal"];
export const TEXTBOOK_SORTS = ["latest", "popular", "views", "name"];

/** 카탈로그 응답에 허용되는 공개 필드만. external_embed_url·관리자 내부 필드는 포함 금지. */
export const CATALOG_PUBLIC_FIELDS = [
  "id",
  "slug",
  "title",
  "subtitle",
  "subject",
  "level",
  "level_label",
  "book_type",
  "series_name",
  "cover_image_url",
  "access_type",
  "published_at",
  "view_count",
  "description",
  "page_count",
  // 🎧 듣고 따라 말하기 연결 상태(공개 판정 결과만 — 내부 URL/문장 원문은 절대 포함되지 않는다)
  "listen_repeat_available",
  "listen_repeat_book_id",
  "listen_repeat_page_count",
];

/** Entity 레코드 → 공개 카탈로그 DTO. 외부 뷰어 URL은 절대 포함되지 않는다. */
export function sanitizeTextbookForCatalog(record) {
  if (!record) return null;
  const dto = {};
  for (const field of CATALOG_PUBLIC_FIELDS) {
    if (record[field] !== undefined && record[field] !== null) dto[field] = record[field];
  }
  return dto;
}

/**
 * 공개 카탈로그 선택: published만 남기고 필터·검색·정렬을 서버에서 수행한다.
 * @param {Array} records - Textbook Entity 레코드
 * @param {{subject?:string, level?:string, book_type?:string, search?:string, sort?:string}} params
 */
export function selectCatalogTextbooks(records, params = {}) {
  const subject = TEXTBOOK_SUBJECTS.includes(params.subject) ? params.subject : null;
  const level = TEXTBOOK_LEVELS.includes(params.level) ? params.level : null;
  const bookType = TEXTBOOK_BOOK_TYPES.includes(params.book_type) ? params.book_type : null;
  const search = String(params.search || "").trim().toLowerCase();
  const sort = TEXTBOOK_SORTS.includes(params.sort) ? params.sort : "latest";

  let items = (records || []).filter((r) => r && r.is_published === true);
  if (subject) items = items.filter((r) => r.subject === subject);
  if (level) items = items.filter((r) => r.level === level);
  if (bookType) items = items.filter((r) => r.book_type === bookType);
  if (search) {
    items = items.filter((r) => {
      const title = String(r.title || "").toLowerCase();
      const series = String(r.series_name || "").toLowerCase();
      return title.includes(search) || series.includes(search);
    });
  }

  const publishedMs = (r) => {
    const ms = new Date(r.published_at || r.created_date || 0).getTime();
    return isNaN(ms) ? 0 : ms;
  };
  const sortOrder = (r) => Number(r.sort_order || 0);
  const viewCount = (r) => Number(r.view_count || 0);

  const byLatest = (a, b) => publishedMs(b) - publishedMs(a) || sortOrder(a) - sortOrder(b);
  if (sort === "popular" || sort === "views") {
    items.sort((a, b) => viewCount(b) - viewCount(a) || byLatest(a, b));
  } else if (sort === "name") {
    items.sort((a, b) => String(a.title || "").localeCompare(String(b.title || ""), "ko") || byLatest(a, b));
  } else {
    items.sort(byLatest);
  }
  return items;
}

/**
 * 교재 접근 판정 (서버 권위).
 * - public: 비로그인 포함 누구나
 * - member: 로그인 사용자(관리자 포함)
 * - premium: 관리자는 항상 허용, 그 외 UserAccountStatus.premium_status === "premium"이고
 *   premium_expires_at이 없거나 현재보다 미래일 때만 허용(기존 premiumUtils 판정과 동일 규칙).
 * 클라이언트가 보낸 premium 값은 신뢰하지 않는다.
 */
export function judgeTextbookAccess(record, ctx = {}) {
  const access = String(record?.access_type || "public");
  const user = ctx.user || null;
  if (access === "public") return { allowed: true, reason: null };
  if (!user || !user.id) return { allowed: false, reason: "LOGIN_REQUIRED" };
  if (user.role === "admin") return { allowed: true, reason: null };
  if (access === "member") return { allowed: true, reason: null };

  const status = ctx.accountStatus || null;
  if (status && status.premium_status === "premium") {
    const expiresAt = status.premium_expires_at;
    if (!expiresAt) return { allowed: true, reason: null };
    const expiresMs = new Date(expiresAt).getTime();
    const nowMs = ctx.now ? new Date(ctx.now).getTime() : Date.now();
    // 파싱 불가 만료 시각은 기존 isPremiumActive와 동일하게 활성으로 간주한다.
    if (isNaN(expiresMs) || expiresMs > nowMs) return { allowed: true, reason: null };
  }
  return { allowed: false, reason: "PREMIUM_REQUIRED" };
}

/**
 * 열람 기록 중복 방지 판정.
 * - 로그인 사용자: 동일 사용자 + 동일 교재 + windowMs(기본 30분) 내 기록이 있으면 스킵.
 * - 게스트: 동일 세션 키 + 동일 교재 + windowMs 내 기록이 있으면 스킵.
 * - 세션 키가 없는 게스트는 중복 방지 불가(항상 기록).
 */
export function shouldRecordView(recentViews, opts = {}) {
  const nowMs = opts.now ? new Date(opts.now).getTime() : Date.now();
  const windowMs = Number.isFinite(opts.windowMs) ? opts.windowMs : 30 * 60 * 1000;
  const cutoffMs = nowMs - windowMs;
  const ownerUserId = String(opts.ownerUserId || "");
  const sessionKey = String(opts.sessionKey || "");

  return !(recentViews || []).some((v) => {
    const viewedMs = new Date(v.viewed_at).getTime();
    if (isNaN(viewedMs) || viewedMs < cutoffMs) return false;
    if (ownerUserId) return String(v.owner_user_id || "") === ownerUserId;
    return !String(v.owner_user_id || "") && !!sessionKey && String(v.viewer_session_key || "") === sessionKey;
  });
}

/**
 * 같은 시리즈의 published 교재 선택(관련 교재): 현재 교재 제외, sort_order 오름차순, 최대 limit개.
 * sanitizeTextbookForCatalog를 통과하므로 external_embed_url은 절대 포함되지 않는다.
 * 실제 열 때는 getTextbookReaderAccess gate(public/member/premium)를 그대로 거친다.
 */
export function selectRelatedTextbooks(records, currentTextbookId, limit = 5) {
  return (records || [])
    .filter((r) => r && r.is_published === true && String(r.id) !== String(currentTextbookId))
    .sort(
      (a, b) =>
        Number(a.sort_order || 0) - Number(b.sort_order || 0) ||
        String(a.title || "").localeCompare(String(b.title || ""), "ko")
    )
    .slice(0, Math.max(1, Number(limit) || 5))
    .map(sanitizeTextbookForCatalog);
}

/** slug 형식 검증 (URL 경로용: 소문자 영숫자 + 하이픈). */
export function isValidTextbookSlug(slug) {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(slug || ""));
}