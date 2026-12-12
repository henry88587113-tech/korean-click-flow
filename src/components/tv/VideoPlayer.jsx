import React from "react";
import { getYouTubeEmbedUrl } from "@/lib/youtube";

const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{6,20}$/;

/**
 * 말문클릭 TV 안전 YouTube 임베드 플레이어.
 * - DB에는 iframe/HTML이 저장되지 않고 영상 ID만 저장되며,
 *   이 컴포넌트가 영상 ID 기준으로 youtube-nocookie embed URL을 생성한다.
 * - 사용자 입력 HTML은 절대 렌더링하지 않는다.
 * - responsive 16:9, 모바일 가로 overflow 없음.
 */
export default function VideoPlayer({ videoId, title }) {
  if (!videoId || !VIDEO_ID_PATTERN.test(videoId)) return null;
  const src = getYouTubeEmbedUrl(videoId);
  if (!src) return null;

  return (
    <div className="aspect-video w-full overflow-hidden rounded-2xl bg-black shadow-sm">
      <iframe
        src={src}
        title={title || "YouTube video player"}
        className="h-full w-full"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  );
}