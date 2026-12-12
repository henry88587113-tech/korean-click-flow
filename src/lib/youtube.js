// 말문클릭 TV Frontend YouTube 유틸.
// DB에는 youtube_url + youtube_video_id만 저장되며(raw iframe/HTML 저장 금지),
// 임베드/썸네일은 이 모듈이 영상 ID 기준으로 안전한 URL을 생성한다.

const ALLOWED_YOUTUBE_HOSTS = [
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
];

const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{6,20}$/;

/**
 * 관리자가 붙여넣은 YouTube URL에서 영상 ID를 추출한다.
 * 허용 형식:
 *  - https://www.youtube.com/watch?v=VIDEO_ID
 *  - https://youtu.be/VIDEO_ID
 *  - https://www.youtube.com/shorts/VIDEO_ID
 *  - https://www.youtube.com/embed/VIDEO_ID
 * 허용 도메인 외(youtube.com / www.youtube.com / m.youtube.com / youtu.be)는 null 반환.
 */
export function parseYouTubeUrl(rawUrl) {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  if (!/^https?:\/\//i.test(trimmed)) return null;

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  const host = (parsed.hostname || "").toLowerCase();
  if (!ALLOWED_YOUTUBE_HOSTS.includes(host)) return null;

  let id = null;
  if (host === "youtu.be") {
    id = parsed.pathname.split("/").filter(Boolean)[0] || null;
  } else if ((parsed.pathname || "").replace(/\/$/, "") === "/watch") {
    id = parsed.searchParams.get("v");
  } else {
    const parts = (parsed.pathname || "").split("/").filter(Boolean);
    if ((parts[0] === "shorts" || parts[0] === "embed") && parts[1]) {
      id = parts[1];
    }
  }

  if (!id || !VIDEO_ID_PATTERN.test(id)) return null;
  return id;
}

/**
 * 영상 ID 기준 자동 썸네일 기본값 (hqdefault).
 * hqdefault는 모든 공개 영상에 항상 존재하므로 회색 placeholder가 나올 수 없다.
 * (maxresdefault는 썸네일이 없는 영상에 HTTP 200 + 회색 placeholder로 응답할 수 있어
 *  onError fallback이 작동하지 않는다.)
 */
export function getYouTubeThumbnailUrl(videoId) {
  if (!videoId || !VIDEO_ID_PATTERN.test(videoId)) return "";
  return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
}

/** maxres 후보 URL. 직접 표시용이 아니라 probeYouTubeMaxresThumbnail 전용. */
export function getYouTubeMaxresThumbnailUrl(videoId) {
  if (!videoId || !VIDEO_ID_PATTERN.test(videoId)) return "";
  return `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`;
}

/** maxres가 없는 영상용 안전 fallback 썸네일 (hqdefault). */
export function getYouTubeThumbnailFallbackUrl(videoId) {
  if (!videoId || !VIDEO_ID_PATTERN.test(videoId)) return "";
  return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
}

/**
 * maxresdefault가 실제 고해상도 이미지일 때만 URL을 반환한다.
 * 회색 placeholder는 120x90이므로 naturalWidth >= 320으로 판별한다.
 * 로드 실패 또는 placeholder면 null을 반환한다.
 */
export function probeYouTubeMaxresThumbnail(videoId) {
  const url = getYouTubeMaxresThumbnailUrl(videoId);
  if (!url || typeof Image === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.naturalWidth >= 320 ? url : null);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/** 영상 ID 기준 안전 embed URL (youtube-nocookie, 광고 추적 쿠키 없는 도메인). */
export function getYouTubeEmbedUrl(videoId) {
  if (!videoId || !VIDEO_ID_PATTERN.test(videoId)) return "";
  return `https://www.youtube-nocookie.com/embed/${videoId}`;
}