// 말문클릭 TV 공통 YouTube 유틸 (Backend 전용).
// - 허용 도메인만 통과: youtube.com / www.youtube.com / m.youtube.com / youtu.be
// - watch?v= / youtu.be/ / /shorts/ / /embed/ 4가지 형식에서 영상 ID 추출
// - DB에는 raw iframe/HTML을 절대 저장하지 않고 youtube_url + youtube_video_id만 저장하며,
//   임베드 URL은 Frontend가 영상 ID로 youtube-nocookie 형태로 생성한다.

export const TV_CATEGORIES = [
  "student_review",
  "game",
  "class",
  "textbook",
  "battlelingo",
  "news",
];

const ALLOWED_YOUTUBE_HOSTS = [
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
];

const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{6,20}$/;

export function isValidTvCategory(category) {
  return TV_CATEGORIES.includes(String(category || ""));
}

/** YouTube URL(4가지 허용 형식)에서 영상 ID를 추출한다. 실패 시 null. */
export function parseYouTubeVideoId(rawUrl) {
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

/** YouTube 영상 ID 기준 자동 썸네일 (maxres → 없으면 Frontend에서 hqdefault fallback). */
export function getYouTubeThumbnailUrl(videoId) {
  return `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`;
}

/** maxres가 없는 영상용 안전 fallback 썸네일. */
export function getYouTubeThumbnailFallbackUrl(videoId) {
  return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
}