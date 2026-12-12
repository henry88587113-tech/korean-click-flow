// 🎧 듣기교재 표지(썸네일) 소스 우선순위 유틸.
// (1) 연결 교재 표지(textbook_cover_url) → (2) 책 thumbnail_url → (3) placeholder.
// 기존 교재 데이터는 읽기만 하며 수정하지 않는다.

import { base44 } from "@/api/base44Client";

export function resolveBookCoverUrl(book) {
  if (!book) return "";
  return book.textbook_cover_url || book.thumbnail_url || "";
}

// 표지가 비어 있고 Webzine이 연결된 책의 대표 이미지를 서버에서 확인해
// 캐시(thumbnail_url)로 저장받아 온다. 실패 시 항상 {} (placeholder 유지).
export async function ensureBookCoverUrls(bookIds) {
  if (!Array.isArray(bookIds) || !bookIds.length) return {};
  try {
    const res = await base44.functions.invoke("getListenRepeatBookCovers", {
      book_ids: bookIds,
    });
    return res.data?.covers || {};
  } catch {
    return {};
  }
}