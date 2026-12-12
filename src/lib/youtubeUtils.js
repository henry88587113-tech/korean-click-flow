/**
 * YouTube URL 공통 처리 유틸리티.
 * iframe 코드/script/HTML 입력은 실행되지 않도록 하고, YouTube URL만 입력받아 안전한 embed URL로 변환한다.
 */

const ID_RE = /^[a-zA-Z0-9_-]{11}$/;

function hasDangerousContent(raw) {
  return /<\s*|javascript:|data:|file:/i.test(raw);
}

export function extractYouTubeVideoId(url) {
  if (!url || typeof url !== "string") return "";
  const raw = url.trim();
  if (!raw) return "";
  if (hasDangerousContent(raw)) return "";
  try {
    const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    const u = new URL(withProto);
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    if (host === "youtu.be") {
      return u.pathname.split("/").filter(Boolean)[0] || "";
    }
    if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
      if (u.pathname === "/watch") return u.searchParams.get("v") || "";
      const parts = u.pathname.split("/").filter(Boolean);
      if (parts[0] === "shorts" || parts[0] === "embed" || parts[0] === "v") {
        return parts[1] || "";
      }
      return "";
    }
    return "";
  } catch {
    return "";
  }
}

export function isValidYouTubeUrl(url) {
  return ID_RE.test(extractYouTubeVideoId(url));
}

export function getYouTubeEmbedUrl(url) {
  const id = extractYouTubeVideoId(url);
  if (!ID_RE.test(id)) return "";
  return `https://www.youtube-nocookie.com/embed/${id}`;
}

export function getYouTubeThumbnailUrl(url) {
  const id = extractYouTubeVideoId(url);
  if (!ID_RE.test(id)) return "";
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}